/**
 * The model-facing `match_jobs` tool: validation, CV resolution and rendering.
 *
 * The tool is a thin shell over `pipeline.js`. It owns the argument contract and
 * the human-readable projection; the scoring logic stays pure and testable.
 */

import { readFile, stat } from 'node:fs/promises'
import { isAbsolute, resolve } from 'node:path'

import { runJobMatch, DEFAULTS } from './pipeline.js'
import { MAX_CV_CHARS } from './cv-profile.js'
import { clip } from './text.js'

/** Seniority values accepted from the caller. */
export const SENIORITY_OPTIONS = ['intern', 'fresher', 'junior', 'mid', 'senior', 'lead']

/**
 * Validate and normalize model-supplied arguments.
 * @param {unknown} raw
 */
export function parseArgs(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Tham số không hợp lệ: cần một object.')
  }
  const args = /** @type {Record<string, unknown>} */ (raw)
  const known = new Set([
    'cvText', 'cvPath', 'targetRole', 'locations', 'seniority', 'remote',
    'maxResults', 'maxFetch', 'maxQueries', 'searchOnly', 'extraQueries',
  ])
  for (const key of Object.keys(args)) {
    if (!known.has(key)) throw new Error(`Tham số không hỗ trợ: \`${key}\`.`)
  }

  const cvText = typeof args.cvText === 'string' ? args.cvText : undefined
  const cvPath = typeof args.cvPath === 'string' ? args.cvPath.trim() : undefined
  if ((cvText === undefined) === (cvPath === undefined)) {
    throw new Error('Cần đúng một trong hai: `cvText` (nội dung CV) hoặc `cvPath` (đường dẫn file CV).')
  }
  if (cvText !== undefined && cvText.trim().length === 0) throw new Error('`cvText` rỗng.')

  const targetRole = optionalString(args.targetRole, 'targetRole', 120)
  const locations = optionalStringArray(args.locations, 'locations', 5, 60)
  const extraQueries = optionalStringArray(args.extraQueries, 'extraQueries', 3, 160)
  const seniority = args.seniority === undefined ? undefined : String(args.seniority)
  if (seniority !== undefined && !SENIORITY_OPTIONS.includes(seniority)) {
    throw new Error(`\`seniority\` phải là một trong: ${SENIORITY_OPTIONS.join(', ')}.`)
  }

  const options = {
    maxResults: boundedInt(args.maxResults, 'maxResults', 1, 15, DEFAULTS.maxResults),
    maxFetch: boundedInt(args.maxFetch, 'maxFetch', 0, 20, DEFAULTS.maxFetch),
    maxQueries: boundedInt(args.maxQueries, 'maxQueries', 1, 8, DEFAULTS.maxQueries),
    remote: args.remote === true,
    searchOnly: args.searchOnly === true,
    ...(targetRole === undefined ? {} : { targetRole }),
    ...(locations === undefined ? {} : { locations }),
    ...(extraQueries === undefined ? {} : { extraQueries }),
    ...(seniority === undefined ? {} : { requestedSeniority: seniority }),
  }
  return { cvText, cvPath, options }
}

function optionalString(value, name, max) {
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw new Error(`\`${name}\` phải là chuỗi.`)
  const trimmed = value.trim()
  if (trimmed.length === 0) return undefined
  if (trimmed.length > max) throw new Error(`\`${name}\` dài quá ${max} ký tự.`)
  return trimmed
}

function optionalStringArray(value, name, maxItems, maxLength) {
  if (value === undefined) return undefined
  if (!Array.isArray(value)) throw new Error(`\`${name}\` phải là mảng chuỗi.`)
  if (value.length > maxItems) throw new Error(`\`${name}\` tối đa ${maxItems} phần tử.`)
  const items = value.map((item) => {
    if (typeof item !== 'string') throw new Error(`\`${name}\` chỉ chấp nhận chuỗi.`)
    const trimmed = item.trim()
    if (trimmed.length === 0 || trimmed.length > maxLength) throw new Error(`Mỗi phần tử \`${name}\` phải dài 1-${maxLength} ký tự.`)
    return trimmed
  })
  return items.length === 0 ? undefined : items
}

function boundedInt(value, name, min, max, fallback) {
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isInteger(value)) throw new Error(`\`${name}\` phải là số nguyên.`)
  if (value < min || value > max) throw new Error(`\`${name}\` phải trong khoảng ${min}-${max}.`)
  return value
}

/**
 * Read the CV file the caller named.
 * @param {string} cvPath
 * @returns {Promise<string>}
 */
export async function readCvFile(cvPath) {
  const absolute = isAbsolute(cvPath) ? cvPath : resolve(process.cwd(), cvPath)
  let info
  try {
    info = await stat(absolute)
  } catch {
    throw new Error(`Không đọc được CV tại \`${absolute}\`: file không tồn tại.`)
  }
  if (!info.isFile()) throw new Error(`\`${absolute}\` không phải là file.`)
  if (info.size > MAX_CV_CHARS * 4) throw new Error(`File CV quá lớn (${Math.round(info.size / 1024)} KB).`)
  const text = await readFile(absolute, 'utf8')
  const cleaned = text.replace(/^\uFEFF/, '')
  if (cleaned.trim().length === 0) throw new Error(`File CV \`${absolute}\` rỗng.`)
  if (cleaned.length > MAX_CV_CHARS) throw new Error(`Nội dung CV dài quá ${MAX_CV_CHARS} ký tự.`)
  return cleaned
}

/** Render the ranked matches as Vietnamese text for the model to relay. */
export function render(_args, value) {
  const lines = []
  const stats = value.stats ?? {}
  lines.push(`Đã chạy ${stats.searches ?? 0} truy vấn, gom ${stats.sources ?? 0} kết quả, tải ${stats.fetched ?? 0} JD.`)

  const profile = value.profile ?? {}
  const profileBits = [
    (profile.roles ?? []).join(', '),
    profile.seniority === '' ? '' : profile.seniority,
    Number.isInteger(profile.years) && profile.years > 0 ? `${profile.years} năm KN` : '',
    (profile.coreSkills ?? []).join(', '),
    (profile.cities ?? []).join(', '),
  ].filter((part) => typeof part === 'string' && part !== '')
  if (profileBits.length > 0) lines.push(`Hồ sơ nhận diện: ${profileBits.join(' · ')}`)
  if ((value.queries ?? []).length > 0) lines.push(`Truy vấn: ${value.queries.join(' | ')}`)
  if (value.preliminary === true) {
    lines.push('Lưu ý: chế độ `searchOnly` — điểm chỉ dựa trên mô tả tìm kiếm, chưa đọc toàn văn JD.')
  }

  const matches = Array.isArray(value.matches) ? value.matches : []
  if (matches.length === 0) {
    lines.push('')
    lines.push('Không có tin tuyển dụng nào đạt ngưỡng phù hợp.')
  } else {
    lines.push('')
    for (const match of matches) {
      const where = [match.location, match.salary === '' ? '' : `lương ${match.salary}`].filter(Boolean).join(' · ')
      const company = match.company === '' ? match.source : `${match.company} (${match.source})`
      lines.push(`${match.rank}. [${match.score}/100 · ${match.verdictLabel}] ${match.title} — ${company}`)
      if (where !== '') lines.push(`   ${where}`)
      if ((match.matchedSkills ?? []).length > 0) lines.push(`   Kỹ năng khớp: ${match.matchedSkills.join(', ')}`)
      if ((match.missingSkills ?? []).length > 0) lines.push(`   Kỹ năng JD yêu cầu mà CV chưa có: ${match.missingSkills.join(', ')}`)
      if ((match.reasons ?? []).length > 0) lines.push(`   Vì sao: ${match.reasons.join(' · ')}`)
      if ((match.penalties ?? []).length > 0) lines.push(`   Điểm trừ: ${match.penalties.join(' · ')}`)
      lines.push(`   ${match.url}`)
      if (match.excerpt !== '') lines.push(`   Trích JD: "${clip(match.excerpt, 320)}"`)
      lines.push('')
    }
  }

  const warnings = Array.isArray(value.warnings) ? value.warnings : []
  if (warnings.length > 0) {
    lines.push(`Cảnh báo: ${warnings.join(' | ')}`)
  }
  return [{ type: 'text', text: lines.join('\n').trimEnd() }]
}

/** JSON Schema of the canonical result value (the Harness schema subset only). */
export const outputSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['profile', 'queries', 'preliminary', 'stats', 'warnings', 'matches'],
  properties: {
    profile: {
      type: 'object',
      additionalProperties: false,
      required: ['roles', 'skills', 'coreSkills', 'seniority', 'years', 'cities', 'languages'],
      properties: {
        roles: { type: 'array', items: { type: 'string' } },
        skills: { type: 'array', items: { type: 'string' } },
        coreSkills: { type: 'array', items: { type: 'string' } },
        seniority: { type: 'string', description: 'Empty when the CV does not state a level.' },
        years: { type: 'integer', description: '0 when no experience duration could be read.' },
        cities: { type: 'array', items: { type: 'string' } },
        languages: { type: 'array', items: { type: 'string' } },
      },
    },
    queries: { type: 'array', items: { type: 'string' } },
    preliminary: { type: 'boolean' },
    stats: {
      type: 'object',
      additionalProperties: false,
      required: ['searches', 'sources', 'candidates', 'fetched', 'fetchFailed', 'snippetFallback', 'skipped'],
      properties: {
        searches: { type: 'integer' },
        sources: { type: 'integer' },
        candidates: { type: 'integer' },
        fetched: { type: 'integer' },
        fetchFailed: { type: 'integer' },
        snippetFallback: { type: 'integer', description: 'Postings scored from the search description because the page was unreadable.' },
        skipped: { type: 'integer' },
      },
    },
    warnings: { type: 'array', items: { type: 'string' } },
    matches: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['rank', 'score', 'verdict', 'verdictLabel', 'title', 'company', 'location', 'salary', 'url', 'source', 'matchedSkills', 'missingSkills', 'reasons', 'penalties', 'excerpt'],
        properties: {
          rank: { type: 'integer' },
          score: { type: 'integer' },
          verdict: { type: 'string', enum: ['strong', 'good', 'stretch', 'weak'] },
          verdictLabel: { type: 'string' },
          title: { type: 'string' },
          company: { type: 'string', description: 'Empty when the posting does not name the employer.' },
          location: { type: 'string' },
          salary: { type: 'string', description: 'Empty when the posting states no salary.' },
          url: { type: 'string' },
          source: { type: 'string', description: 'Hostname of the posting.' },
          matchedSkills: { type: 'array', items: { type: 'string' } },
          missingSkills: { type: 'array', items: { type: 'string' } },
          reasons: { type: 'array', items: { type: 'string' } },
          penalties: { type: 'array', items: { type: 'string' } },
          excerpt: { type: 'string' },
        },
      },
    },
  },
}

/** Model-facing parameter schema (Harness JSON Schema subset). */
export const parameterSchema = {
  type: 'object',
  additionalProperties: false,
  required: [],
  properties: {
    cvText: {
      type: 'string',
      description: 'Full CV content. Provide this or `cvPath`, never both. 200,000 characters max.',
    },
    cvPath: {
      type: 'string',
      description: 'Path to a UTF-8 CV file (.md, .txt). Provide this or `cvText`, never both.',
    },
    targetRole: {
      type: 'string',
      description: 'Role to search for, e.g. "Backend Developer". Defaults to the role detected in the CV.',
    },
    locations: {
      type: 'array',
      items: { type: 'string' },
      description: 'Preferred cities, max 5. Defaults to the CV city, else Ho Chi Minh and Ha Noi.',
    },
    seniority: {
      type: 'string',
      enum: SENIORITY_OPTIONS,
      description: 'Override the seniority read from the CV when comparing with postings.',
    },
    remote: {
      type: 'boolean',
      description: 'Include remote postings as a wanted location.',
    },
    maxResults: {
      type: 'integer',
      description: 'Ranked postings returned, 1-15. Defaults to 8.',
    },
    maxFetch: {
      type: 'integer',
      description: 'Postings fetched and read in full, 0-20. Defaults to 10; 0 returns search-result previews only.',
    },
    maxQueries: {
      type: 'integer',
      description: 'Search queries issued, 1-8. Defaults to 4.',
    },
    searchOnly: {
      type: 'boolean',
      description: 'Skip fetching posting pages and rank search-result descriptions only.',
    },
    extraQueries: {
      type: 'array',
      items: { type: 'string' },
      description: 'Extra literal search queries, max 3.',
    },
  },
}

/**
 * Build the tool definition bound to one plugin context.
 * @param {{ web: { search: Function, fetch: Function } }} services
 */
export function createDefinition(services) {
  return {
    name: 'match_jobs',
    description:
      'Search the web for job postings and rank them against a CV. Parses the CV into skills, role, '
      + 'seniority, city and languages, searches Vietnamese IT job boards, reads posting pages, and returns '
      + 'an explainable score per posting with matched and missing skills. Read-only: it fetches web pages '
      + 'and never writes files or applies to jobs.',
    parameters: parameterSchema,
    output: { schema: outputSchema, render },
    async execute(args, exec) {
      const parsed = parseArgs(args)
      exec.signal.throwIfAborted()
      const cvText = parsed.cvPath === undefined ? parsed.cvText : await readCvFile(parsed.cvPath)
      exec.signal.throwIfAborted()
      return await runJobMatch({ web: services.web, cvText, options: parsed.options, signal: exec.signal })
    },
  }
}
