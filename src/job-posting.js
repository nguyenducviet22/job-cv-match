/**
 * Job posting recognition and extraction from a fetched web page.
 *
 * Search providers return HTML for Vietnamese job boards, which are a mix of
 * server-rendered sections and JavaScript shells. Extraction therefore degrades
 * gracefully: a page that yields little text is reported as `partial` instead of
 * being silently ranked as a good match.
 */

import {
  clip,
  countSkills,
  detectCities,
  detectSeniority,
  detectYears,
  extractH1,
  extractMeta,
  extractTitleTag,
  hasVietnamese,
  hostnameOf,
  htmlToText,
  inferSeniorityFromYears,
  isTrustedJobDomain,
  normalizeSpace,
} from './text.js'

/** Path segments that usually mean "a single posting". */
const JOB_PATH = /\/(jobs?|job|detail-jobs?|viewjob|tuyen-dung|tuyendung|viec-lam|it-jobs|job-detail|j\/|careers?\/[^/]+)/i

/** Path segments that usually mean "a listing or search result page". */
const LISTING_PATH = /\/(tim-viec-lam|timviec|search|jobs\?|viec-lam\?|tuyen-dung\?|danh-sach|category|collections?|tags?\/)/i

/** Board brand names that must never be reported as the hiring company. */
const BOARD_BRANDS = [
  'topcv', 'itviec', 'vietnamworks', 'careerjet', 'jobsgo', 'timviec365', 'glints',
  'linkedin', 'jobstreet', 'indeed', 'careerbuilder', 'vieclam24h', 'remoteok', 'remotive', 'wellfound',
]

/** Site-name suffixes boards append to `<title>`. */
const TITLE_NOISE = /\s*(?:[|\-–—]\s*)(?:topcv|itviec|vietnamworks|careerjet|jobsgo|timviec365|glints|linkedin|jobstreet|indeed|careerbuilder|vieclam24h|remoteok|remotive|wellfound|tuyển dụng|việc làm)[^|]*$/i

/**
 * Decide whether a search result is likely a single job posting.
 * @param {{ url: string, title?: string, snippet?: string }} source
 * @returns {{ isJob: boolean, reason: string }}
 */
export function looksLikeJobPosting(source) {
  const url = typeof source?.url === 'string' ? source.url : ''
  const host = hostnameOf(url)
  if (host === '') return { isJob: false, reason: 'URL không hợp lệ' }

  const haystack = `${source?.title ?? ''} ${source?.snippet ?? ''}`
  const path = (() => {
    try { return new URL(url).pathname } catch { return '' }
  })()

  if (LISTING_PATH.test(path)) return { isJob: false, reason: 'trang danh sách/tìm kiếm' }

  if (JOB_PATH.test(path)) return { isJob: true, reason: 'đường dẫn tin tuyển dụng' }

  if (isTrustedJobDomain(url) && /(tuyển|việc làm|hiring|job|developer|engineer|manager|analyst|designer|tester|intern)/i.test(haystack)) {
    return { isJob: true, reason: 'job board + tiêu đề tuyển dụng' }
  }

  if (/tuyển dụng|tuyển nhân viên|việc làm|hiring|we are hiring/i.test(haystack)) {
    return { isJob: true, reason: 'tiêu đề/mô tả tuyển dụng' }
  }

  return { isJob: false, reason: 'không phải tin tuyển dụng' }
}

/** Text that boards append after the real title (search placeholders, chips). */
const TITLE_TAIL_NOISE = [
  /\s*[-–—]\s*please enter.*$/i,
  /\s+with\s+\d+\s*[-–]\s*\d+\s*years? of experience\b.*$/i,
  /\s+(?:at|tại)\s+.*$/i,
  /\s+in\s+[^,]+,\s*vietnam\s*$/i,
]

/**
 * Remove board branding and board-appended noise from a page or search-result
 * title.
 * @param {string} value
 */
export function cleanJobTitle(value) {
  const normalized = normalizeSpace(value)
  if (normalized === '') return normalized
  let title = normalized
    .replace(TITLE_NOISE, '')
    .replace(/^(?:tuyển dụng|tuyển|việc làm|job)\b\s*[:\-–]?\s*/i, '')
    .trim()
  for (const pattern of TITLE_TAIL_NOISE) title = title.replace(pattern, '')
  title = title.trim()
  return title.length > 0 ? title : normalized
}

/**
 * Trim board noise from a company name.
 * @param {string} value
 */
function cleanCompany(value) {
  let company = normalizeSpace(value)
  company = company.split(/\s+[-–—]\s+|\.\s|\s\|\s|\s#\s/)[0] ?? company
  company = company.replace(/[.\s]+$/, '')
  for (const pattern of TITLE_TAIL_NOISE) company = company.replace(pattern, '')
  company = company
    .replace(/\s+in\s+[^,]+,\s*vietnam\s*$/i, '')
    .replace(/[,\s]*vietnam\s*$/i, '')
    .replace(/[.\s]+$/, '')
    .trim()
  return company === '' ? null : clip(company, 80)
}

/**
 * Best-effort hiring-company name.
 * @param {string} rawTitle page or search-result title, before cleaning
 * @param {string} text page text
 * @param {string} html raw page HTML
 * @returns {string|null}
 */
function extractCompany(rawTitle, text, html) {
  const atCompany = rawTitle.match(/\s+(?:tại|at)\s+(.+)$/i)
  if (atCompany) {
    const cleaned = cleanCompany(atCompany[1])
    if (cleaned !== null && cleaned.length >= 2) return cleaned
  }

  const metaSite = extractMeta(html, 'og:site_name')
  if (metaSite !== null) {
    const lower = metaSite.toLowerCase()
    if (!BOARD_BRANDS.some((brand) => lower.includes(brand))) return clip(metaSite, 80)
  }

  const lines = text.split('\n').slice(0, 60)
  for (const line of lines) {
    const match = line.match(/^(?:công ty|cty|tập đoàn|company|employer)\s*[:\-–]?\s*(.{2,80})$/i)
    if (match) return cleanCompany(match[1])
  }
  return null
}

/**
 * Salary text stated by a posting, normalized but never invented.
 * @param {string} text
 * @returns {string|null}
 */
export function extractSalary(text) {
  const patterns = [
    /(\d{1,3}(?:[.,]\d{3})+)\s*(?:-|–|—|đến|to)\s*(\d{1,3}(?:[.,]\d{3})+)\s*(?:vnđ|vnd|đ)?/i,
    /(\d{1,3}(?:[.,]\d+)?)\s*(?:-|–|—|đến|to)\s*(\d{1,3}(?:[.,]\d+)?)\s*(triệu|tr|million)\b/i,
    /(\$\s?\d[\d,.]*\s?(?:k|usd)?(?:\s*(?:-|–|đến|to)\s*\$?\s?\d[\d,.]*\s?(?:k|usd)?)?)/i,
    /(thỏa thuận|thương lượng|negotiable|cạnh tranh)/i,
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match) return clip(match[0], 60)
  }
  return null
}

/**
 * Extract structured fields from a fetched job page.
 * @param {{ url: string, html?: string, text?: string, statusCode?: number }} page
 * @returns {{
 *   url: string,
 *   title: string,
 *   company: string|null,
 *   locationLabels: string[],
 *   salary: string|null,
 *   text: string,
 *   excerpt: string,
 *   skills: string[],
 *   seniority: string|null,
 *   yearsRequired: number|null,
 *   languages: string[],
 *   vietnamese: boolean,
 *   extraction: 'full'|'partial'|'empty',
 * }}
 */
export function parseJobPosting(page) {
  const url = typeof page?.url === 'string' ? page.url : ''
  const html = typeof page?.html === 'string' ? page.html : ''
  const rawText = typeof page?.text === 'string' ? page.text : ''
  const bodyText = html !== '' ? htmlToText(html) : htmlToText(rawText)

  const rawTitle = extractMeta(html, 'og:title') ?? extractH1(html) ?? extractTitleTag(html) ?? firstMeaningfulLine(bodyText) ?? 'Không rõ tiêu đề'
  const title = cleanJobTitle(rawTitle)
  const company = extractCompany(rawTitle, bodyText, html)
  const cities = detectCities(bodyText)
  const cityLabels = cities.filter((city) => city.id !== 'remote').map((city) => city.label)
  const isRemote = cities.some((city) => city.id === 'remote')
  const locationLabels = cityLabels.length > 0 ? cityLabels : isRemote ? ['Remote'] : []
  const skills = [...countSkills(bodyText).keys()]
  const seniority = detectSeniority(`${title}\n${bodyText.slice(0, 4000)}`)
  const yearsRequired = detectYears(bodyText)
  const jobLevel = seniority ?? inferSeniorityFromYears(yearsRequired)
  const languages = []
  if (skills.includes('English')) languages.push('en')
  if (skills.includes('Japanese')) languages.push('ja')
  if (skills.includes('Korean')) languages.push('ko')
  if (skills.includes('Chinese')) languages.push('zh')

  const firstSkill = skills[0]
  const excerpt = buildExcerpt(bodyText, firstSkill)

  const extraction = bodyText.length < 200 ? 'empty' : bodyText.length < 600 ? 'partial' : 'full'

  return {
    url,
    title,
    company,
    locationLabels,
    remote: isRemote,
    salary: extractSalary(bodyText),
    text: bodyText,
    excerpt,
    skills,
    seniority: jobLevel,
    yearsRequired,
    languages,
    vietnamese: hasVietnamese(bodyText),
    extraction,
  }
}

/**
 * A short window around the first required skill, so the model can see actual JD
 * language without receiving the whole page.
 * @param {string} text
 * @param {string|undefined} skill
 */
function buildExcerpt(text, skill) {
  if (text === '') return ''
  if (skill !== undefined) {
    const index = text.toLowerCase().indexOf(skill.toLowerCase())
    if (index >= 0) {
      const start = Math.max(0, index - 180)
      // Do not start mid-word: drop the partial leading token.
      const slice = start > 0 ? text.slice(start, start + 520).replace(/^\S*\s/, '') : text.slice(0, 520)
      return clip(slice, 520)
    }
  }
  return clip(text, 420)
}

/** First non-trivial line of page text, used when no title tag exists. */
function firstMeaningfulLine(text) {
  for (const line of text.split('\n')) {
    const value = normalizeSpace(line)
    if (value.length >= 8) return value
  }
  return null
}
