import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { canonicalUrl, runJobMatch } from '../src/pipeline.js'
import { buildQueries } from '../src/query-plan.js'
import { extractProfile } from '../src/cv-profile.js'

const here = fileURLToPath(new URL('.', import.meta.url))
const cvText = readFileSync(`${here}fixtures/cv-backend.md`, 'utf8')
const strongHtml = readFileSync(`${here}fixtures/job-strong.html`, 'utf8')
const weakHtml = readFileSync(`${here}fixtures/job-weak.html`, 'utf8')

const STRONG_URL = 'https://www.topcv.vn/tuyen-dung-backend-developer/123.html'
const WEAK_URL = 'https://itviec.com/it-jobs/ruby-on-rails-developer'
const LISTING_URL = 'https://www.topcv.vn/tim-viec-lam-it'

/** Fake `ctx.web` that serves two postings and records calls. */
function fakeWeb({ failSearches = false } = {}) {
  const calls = { search: [], fetch: [] }
  const richSnippet = 'Tuyển dụng Backend Developer tại Công ty Sao Mai. Địa điểm: Hồ Chí Minh. '
    + 'Mức lương: 25 - 35 triệu. Yêu cầu 3 năm kinh nghiệm Node.js, TypeScript, PostgreSQL, Docker, AWS. '
    + 'Phát triển REST API, CI/CD, làm việc với Redis và MongoDB.'
  return {
    calls,
    async search({ query, maxResults }) {
      calls.search.push({ query, maxResults })
      if (failSearches) throw new Error('provider unavailable')
      return {
        sources: [
          { url: STRONG_URL, title: 'Backend Developer - TopCV', snippet: richSnippet },
          { url: `${WEAK_URL}?utm_source=abc`, title: 'Ruby on Rails Developer - ITviec', snippet: richSnippet },
          { url: LISTING_URL, title: 'Việc làm IT', snippet: 'Danh sách việc làm' },
          { url: STRONG_URL, title: 'Backend Developer trùng', snippet: 'trùng lặp' },
        ],
        truncated: false,
      }
    },
    async fetch({ url }) {
      calls.fetch.push(url)
      if (url.includes('itviec')) return { url, statusCode: 200, body: { kind: 'html', content: weakHtml }, truncated: false }
      return { url, statusCode: 200, body: { kind: 'html', content: strongHtml }, truncated: false }
    },
  }
}

test('canonicalUrl drops tracking parameters', () => {
  assert.equal(canonicalUrl('https://a.vn/job?utm_source=x&id=1#top'), 'https://a.vn/job?id=1')
  assert.equal(canonicalUrl('https://a.vn/job'), 'https://a.vn/job')
})

test('buildQueries scopes queries to Vietnamese job boards', () => {
  const profile = extractProfile(cvText)
  const queries = buildQueries(profile, { locations: ['Hồ Chí Minh'], maxQueries: 3 })
  assert.equal(queries.length, 3)
  assert.match(queries[0], /tuyển dụng/)
  assert.ok(queries.some((query) => query.includes('site:topcv.vn')))
})

test('a full run de-duplicates, skips listings and ranks postings', async () => {
  const web = fakeWeb()
  const result = await runJobMatch({ web, cvText, options: { maxQueries: 2, maxResults: 5, locations: ['Hồ Chí Minh'], minScore: 0 } })

  assert.equal(result.stats.fetched, 2)
  assert.equal(result.stats.skipped, 2)
  assert.equal(result.matches.length, 2)
  assert.equal(result.matches[0].rank, 1)
  assert.ok(result.matches[0].score >= result.matches[1].score)
  assert.match(result.matches[0].url, /topcv/)
  assert.equal(result.preliminary, false)
  assert.equal(web.calls.fetch.some((url) => url.includes('utm_source')), false)
  assert.ok(web.calls.search.every((call) => call.maxResults >= 1))
})

test('searchOnly returns preliminary matches without fetching pages', async () => {
  const web = fakeWeb()
  const result = await runJobMatch({ web, cvText, options: { maxQueries: 2, searchOnly: true, maxResults: 3 } })
  assert.equal(web.calls.fetch.length, 0)
  assert.equal(result.preliminary, true)
  assert.equal(result.stats.fetched, 0)
  assert.ok(result.matches.length >= 1)
  assert.ok(result.warnings.some((warning) => warning.includes('searchOnly')))
})

test('a provider failure is recorded as a warning, not a crash', async () => {
  const failing = { search: async () => { throw new Error('boom') }, fetch: async () => { throw new Error('boom') } }
  await assert.rejects(
    () => runJobMatch({ web: failing, cvText, options: { maxQueries: 1 } }),
    /Không tìm được nguồn nào/,
  )
})

test('partial provider failure still returns results with a warning', async () => {
  let call = 0
  const flaky = {
    async search(args) {
      call += 1
      if (call === 1) throw new Error('timeout')
      return { sources: [{ url: STRONG_URL, title: 'Backend Developer', snippet: 'tuyển dụng' }], truncated: false }
    },
    async fetch({ url }) {
      return { url, statusCode: 200, body: { kind: 'html', content: strongHtml }, truncated: false }
    },
  }
  const result = await runJobMatch({ web: flaky, cvText, options: { maxQueries: 2 } })
  assert.equal(result.matches.length, 1)
  assert.ok(result.warnings.some((warning) => warning.includes('thất bại')))
})

test('an aborted run stops before searching', async () => {
  const web = fakeWeb()
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(() => runJobMatch({ web, cvText, options: { maxQueries: 1 }, signal: controller.signal }), /abort/i)
  assert.equal(web.calls.search.length, 0)
})

test('non-2xx pages and empty pages are counted as fetch failures', async () => {
  const web = {
    async search() {
      return { sources: [{ url: 'https://example.dev/jobs/1', title: 'Tuyển dụng Backend', snippet: 'tuyển dụng' }], truncated: false }
    },
    async fetch({ url }) {
      return { url, statusCode: 404, body: { kind: 'text', content: 'Not found' }, truncated: false }
    },
  }
  const result = await runJobMatch({ web, cvText, options: { maxQueries: 1 } })
  assert.equal(result.stats.fetchFailed, 1)
  assert.equal(result.matches.length, 0)
  assert.ok(result.warnings.some((warning) => warning.includes('không tải được') || warning.includes('ngưỡng')))
})

test('a blocked page falls back to the provider description', async () => {
  const description = 'Backend Developer (Node.js, TypeScript) tại Công ty Sao Mai. '
    + 'Địa điểm: Hồ Chí Minh. Mức lương: 25 - 35 triệu. '
    + 'Yêu cầu: 3 năm kinh nghiệm Node.js, TypeScript, PostgreSQL, Docker, AWS. '
    + 'Phát triển REST API, CI/CD, làm việc với Redis và MongoDB.'
  const web = {
    async search() {
      return {
        sources: [{ url: 'https://www.topcv.vn/tuyen-dung-backend/9.html', title: 'Backend Developer (Node.js, TypeScript)', snippet: description }],
        truncated: false,
      }
    },
    async fetch() {
      throw new Error('fetch failed')
    },
  }
  const result = await runJobMatch({ web, cvText, options: { maxQueries: 1, locations: ['Hồ Chí Minh'] } })
  assert.equal(result.stats.fetched, 0)
  assert.equal(result.stats.snippetFallback, 1)
  assert.equal(result.matches.length, 1)
  assert.ok(result.matches[0].score >= 35)
  assert.ok(result.matches[0].penalties.some((penalty) => penalty.includes('mô tả tìm kiếm')))
  assert.ok(result.warnings.some((warning) => warning.includes('toàn văn JD')))
})

test('maxFetch 0 ranks descriptions without fetching anything', async () => {
  const web = fakeWeb()
  const result = await runJobMatch({ web, cvText, options: { maxQueries: 1, maxFetch: 0 } })
  assert.equal(web.calls.fetch.length, 0)
  assert.equal(result.preliminary, true)
  assert.equal(result.stats.snippetFallback, result.matches.length)
})
