/**
 * Orchestration: plan queries, search, recognise job postings, fetch and parse
 * them, score against the CV profile, and rank.
 *
 * The `web` service is injected rather than imported, so the whole pipeline runs
 * against a fake in tests and against `ctx.web` in the Harness.
 *
 * Vietnamese job boards frequently block direct page fetches or render the JD in
 * JavaScript, while search providers already return several paragraphs of the
 * posting. A failed or thin page therefore falls back to the search description
 * (marked `snippet`) instead of dropping a real posting.
 */

import { extractProfile } from './cv-profile.js'
import { cleanJobTitle, looksLikeJobPosting, parseJobPosting } from './job-posting.js'
import { rankJobs, scoreJob } from './match-score.js'
import { buildQueries } from './query-plan.js'
import { clip, hostnameOf, normalizeSpace } from './text.js'

/** Defaults for one run; every one can be overridden by the tool arguments. */
export const DEFAULTS = {
  maxQueries: 4,
  searchResultsPerQuery: 8,
  maxFetch: 10,
  maxResults: 8,
  minScore: 35,
  concurrency: 3,
}

/** Tracking parameters stripped before de-duplicating URLs. */
const TRACKING_PARAM = /^(utm_.*|ref|refid|src|source|trk|trackingid|position|page|sp|si|medium)$/i

/** Minimum length for a search description to stand in for a posting page. */
const MIN_SNIPPET_CHARS = 240

/**
 * Canonical form of a URL for de-duplication: no hash, no tracking parameters.
 * @param {string} value
 */
export function canonicalUrl(value) {
  try {
    const url = new URL(value)
    url.hash = ''
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_PARAM.test(key)) url.searchParams.delete(key)
    }
    return url.toString()
  } catch {
    return String(value)
  }
}

/**
 * Run `worker` over `items` with bounded concurrency, preserving order.
 * @template T, R
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T, index: number) => Promise<R>} worker
 * @returns {Promise<R[]>}
 */
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length)
  let cursor = 0
  const runners = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (cursor < items.length) {
      const index = cursor++
      results[index] = await worker(items[index], index)
    }
  })
  await Promise.all(runners)
  return results
}

/** Search one query, converting provider failures into a recorded warning. */
async function searchOne(web, query, limit, signal) {
  try {
    const result = await web.search({ query, maxResults: limit }, signal)
    return { query, sources: Array.isArray(result?.sources) ? result.sources : [], error: null }
  } catch (error) {
    return { query, sources: [], error: error instanceof Error ? error.message : String(error) }
  }
}

/** Fetch one posting; never throws, records the failure instead. */
async function fetchOne(web, url, signal) {
  try {
    const result = await web.fetch({ url }, signal)
    if (typeof result?.statusCode === 'number' && result.statusCode >= 400) {
      return { url, ok: false, error: `HTTP ${result.statusCode}` }
    }
    const body = result?.body
    const content = typeof body?.content === 'string' ? body.content : ''
    if (content === '') return { url, ok: false, error: 'trang rỗng' }
    return {
      url,
      ok: true,
      error: null,
      html: body?.kind === 'html' ? content : '',
      text: body?.kind === 'text' ? content : '',
      statusCode: typeof result?.statusCode === 'number' ? result.statusCode : null,
    }
  } catch (error) {
    return { url, ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

/** Concatenated search-provider text for a source. */
function sourceText(source) {
  return normalizeSpace(`${source?.title ?? ''}. ${source?.snippet ?? ''} ${source?.summary ?? ''}`)
}

/**
 * Build a posting from a search description, used when the page itself is not
 * readable. Returns null when the description is too short to judge.
 * @param {object} source
 */
function parseFromSource(source) {
  const text = sourceText(source)
  if (text.length < MIN_SNIPPET_CHARS) return null
  const job = parseJobPosting({ url: source.url, text })
  const title = cleanJobTitle(source.title ?? '')
  return { ...job, title: title === '' ? job.title : title, extraction: 'snippet' }
}

/**
 * Execute one job-matching run.
 * @param {{
 *   web: { search: Function, fetch: Function },
 *   cvText: string,
 *   options?: Partial<typeof DEFAULTS> & { targetRole?: string, locations?: string[], remote?: boolean, extraQueries?: string[], searchOnly?: boolean, requestedSeniority?: string|null },
 *   signal?: AbortSignal,
 * }} input
 */
export async function runJobMatch(input) {
  const options = { ...DEFAULTS, ...(input.options ?? {}) }
  const web = input.web
  const signal = input.signal

  signal?.throwIfAborted()

  const profile = extractProfile(input.cvText)
  const queries = buildQueries(profile, options)
  const warnings = [...profile.warnings]

  const searches = await mapLimit(queries, options.concurrency, (query) => searchOne(web, query, options.searchResultsPerQuery, signal))
  for (const search of searches) {
    if (search.error !== null) warnings.push(`Truy vấn thất bại ("${search.query}"): ${search.error}`)
  }
  if (searches.every((search) => search.sources.length === 0)) {
    const detail = searches.map((search) => search.error).filter(Boolean).slice(0, 2).join('; ')
    throw new Error(`Không tìm được nguồn nào cho ${queries.length} truy vấn${detail === '' ? '' : ` (${detail})`}. Kiểm tra nhà cung cấp tìm kiếm trong DSH.`)
  }

  /** @type {Map<string, object>} */
  const candidates = new Map()
  let skipped = 0
  for (const search of searches) {
    for (const source of search.sources) {
      const url = typeof source?.url === 'string' ? source.url : ''
      if (url === '') { skipped++; continue }
      const verdict = looksLikeJobPosting(source)
      if (!verdict.isJob) { skipped++; continue }
      const key = canonicalUrl(url)
      if (!candidates.has(key)) candidates.set(key, { ...source, url: key })
    }
  }

  const list = [...candidates.values()]
  const stats = {
    searches: searches.length,
    sources: list.length,
    candidates: list.length,
    fetched: 0,
    fetchFailed: 0,
    snippetFallback: 0,
    skipped,
  }

  if (list.length === 0) {
    return finish(profile, queries, [], stats,
      [...warnings, 'Không có kết quả nào trông giống tin tuyển dụng. Thử đổi `targetRole` hoặc thêm `extraQueries`.'], false)
  }

  const sourceByUrl = new Map(list.map((source) => [source.url, source]))
  const scored = []
  const failures = []

  /** Score one source description as a fallback posting. */
  const scoreFallback = (source) => {
    const job = parseFromSource(source)
    if (job === null) return false
    stats.snippetFallback++
    scored.push({ job, ...scoreJob(profile, job, options) })
    return true
  }

  const useSnippetsOnly = options.searchOnly === true || options.maxFetch === 0
  if (useSnippetsOnly) {
    for (const source of list.slice(0, options.maxResults)) scoreFallback(source)
    const ranked = rankJobs(scored, { limit: options.maxResults, minScore: 0 })
    return finish(profile, queries, ranked, stats, [
      ...warnings,
      'Chế độ `searchOnly`: điểm dựa trên mô tả của nhà cung cấp tìm kiếm, chưa đọc toàn văn JD.',
    ], true)
  }

  const toFetch = list.slice(0, options.maxFetch)
  const pages = await mapLimit(toFetch, options.concurrency, (source) => fetchOne(web, source.url, signal))
  signal?.throwIfAborted()

  for (const page of pages) {
    const source = sourceByUrl.get(page.url)
    if (!page.ok) {
      failures.push(`${hostnameOf(page.url) || page.url} (${page.error})`)
      if (source !== undefined && scoreFallback(source)) continue
      stats.fetchFailed++
      continue
    }
    const job = parseJobPosting({ url: page.url, html: page.html, text: page.text, statusCode: page.statusCode })
    if (job.extraction === 'empty') {
      failures.push(`${hostnameOf(page.url) || page.url} (quá ít nội dung)`)
      if (source !== undefined && scoreFallback(source)) continue
      stats.fetchFailed++
      continue
    }
    stats.fetched++
    scored.push({ job, ...scoreJob(profile, job, options) })
  }

  const ranked = rankJobs(scored, { limit: options.maxResults, minScore: options.minScore })
  if (failures.length > 0) {
    warnings.push(`Không đọc được toàn văn JD từ: ${[...new Set(failures)].slice(0, 3).join(', ')}.`)
  }
  if (stats.snippetFallback > 0) {
    warnings.push(`${stats.snippetFallback} tin được chấm điểm từ mô tả tìm kiếm vì trang gốc không tải được hoặc quá ngắn.`)
  }
  if (ranked.length === 0) {
    warnings.push(`Không tin nào đạt ngưỡng ${options.minScore} điểm (đọc ${stats.fetched} trang JD và ${stats.snippetFallback} mô tả). Thử tăng \`maxFetch\`, nới \`targetRole\` hoặc thêm \`extraQueries\`.`)
  }

  return finish(profile, queries, ranked, stats, warnings, false)
}

/**
 * Shape the canonical result shared by the tool and the tests.
 */
function finish(profile, queries, ranked, stats, warnings, preliminary) {
  return {
    profile: {
      roles: profile.roleLabels,
      skills: profile.skills.map((skill) => skill.name),
      coreSkills: profile.coreSkills,
      seniority: profile.seniority ?? '',
      years: profile.years ?? 0,
      cities: profile.cities.map((city) => city.label),
      languages: profile.languages,
    },
    queries,
    preliminary,
    stats,
    warnings: [...new Set(warnings)].slice(0, 8),
    matches: ranked.map((entry) => ({
      rank: entry.rank,
      score: entry.score,
      verdict: entry.verdict.id,
      verdictLabel: entry.verdict.label,
      title: entry.job.title,
      company: entry.job.company ?? '',
      location: entry.job.locationLabels.join(', '),
      salary: entry.job.salary ?? '',
      url: entry.job.url,
      source: hostnameOf(entry.job.url),
      matchedSkills: entry.matchedSkills.slice(0, 12),
      missingSkills: entry.missingSkills.slice(0, 12),
      reasons: entry.reasons,
      penalties: entry.penalties,
      excerpt: clip(entry.job.excerpt, 480),
    })),
  }
}
