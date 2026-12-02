/**
 * Text utilities shared by CV, job-posting and scoring code: HTML to text,
 * entity decoding, skill/role/city/seniority detection.
 *
 * Everything here is pure and dependency-free so it can be unit-tested without
 * the Harness runtime or a network.
 */

import {
  CITY_MARKERS,
  ROLE_FAMILIES,
  SENIORITY_LEVELS,
  SENIORITY_MARKERS,
  SKILLS,
  TRUSTED_JOB_DOMAINS,
} from './skills-vocabulary.js'

const ESCAPE = /[.*+?^${}()|[\]\\]/g

/** Escape a literal string for use inside a RegExp. */
export function escapeRegex(value) {
  return value.replace(ESCAPE, '\\$&')
}

/**
 * Build the matcher for one alias.
 *
 * Boundaries exclude letters, digits and the characters that glue technology
 * names together (`+`, `#`, `.`), so `java` never matches `javascript`, `js`
 * never matches inside `next.js`, and `.net` is not misread as a skill.
 *
 * Only `countSkills` needs the global flag for counting; role, city and
 * seniority checks use `test()`, which is stateful with a global regex.
 * @param {string} alias
 * @param {boolean} caseSensitive
 * @param {boolean} global
 */
function aliasRegex(alias, caseSensitive, global) {
  const flags = `${global ? 'g' : ''}${caseSensitive ? '' : 'i'}`
  return new RegExp(`(?<![a-z0-9.+#])${escapeRegex(alias)}(?![a-z0-9])`, flags)
}

/** Pre-compiled alias table, built once at module load. */
const COMPILED_SKILLS = SKILLS.flatMap((skill) =>
  skill.aliases.map((alias) => ({
    skill,
    alias,
    regex: aliasRegex(alias, (skill.caseSensitiveAliases ?? []).includes(alias), true),
  })))

const COMPILED_ROLES = ROLE_FAMILIES.flatMap((role) =>
  role.aliases.map((alias) => ({ role, regex: aliasRegex(alias.trim(), false, false) })))

const COMPILED_CITIES = CITY_MARKERS.flatMap((city) =>
  city.aliases.map((alias) => ({ city, regex: aliasRegex(alias, false, false) })))

/**
 * Count how often each known skill appears. Aliases of one skill overlap
 * ("Node.js" is also matched by "node"), so the count is the maximum over its
 * aliases rather than their sum.
 * @param {string} text
 * @returns {Map<string, number>} canonical skill name to occurrence count
 */
export function countSkills(text) {
  /** @type {Map<string, number>} */
  const counts = new Map()
  if (typeof text !== 'string' || text.length === 0) return counts
  for (const entry of COMPILED_SKILLS) {
    const matches = text.match(entry.regex)
    if (!matches) continue
    const previous = counts.get(entry.skill.name) ?? 0
    if (matches.length > previous) counts.set(entry.skill.name, matches.length)
  }
  return counts
}

/**
 * Map a text to role-family ids.
 * @param {string} text
 * @returns {Set<string>}
 */
export function detectRoles(text) {
  const ids = new Set()
  if (typeof text !== 'string') return ids
  for (const entry of COMPILED_ROLES) {
    if (entry.regex.test(text)) ids.add(entry.role.id)
  }
  return ids
}

/**
 * Detect which Vietnamese city or remote marker a text mentions.
 * @param {string} text
 * @returns {{ id: string, label: string }[]}
 */
export function detectCities(text) {
  /** @type {Map<string, { id: string, label: string }>} */
  const found = new Map()
  if (typeof text !== 'string') return []
  for (const entry of COMPILED_CITIES) {
    if (entry.regex.test(text)) found.set(entry.city.id, { id: entry.city.id, label: entry.city.label })
  }
  return [...found.values()]
}

/**
 * Highest seniority marker present, checked from `lead` down to `intern`.
 * @param {string} text
 * @returns {string|null}
 */
export function detectSeniority(text) {
  if (typeof text !== 'string') return null
  for (const level of [...SENIORITY_LEVELS].reverse()) {
    const markers = SENIORITY_MARKERS[level] ?? []
    for (const marker of markers) {
      if (aliasRegex(marker, false, false).test(text)) return level
    }
  }
  return null
}

/**
 * Seniority implied by years of experience, used when no title states a level.
 * The mapping is deliberately conservative.
 * @param {number|null} years
 * @returns {string|null}
 */
export function inferSeniorityFromYears(years) {
  if (years === null || years === 0) return null
  if (years >= 7) return 'lead'
  if (years >= 5) return 'senior'
  if (years >= 2) return 'mid'
  if (years >= 1) return 'junior'
  return 'fresher'
}

/**
 * The higher of two seniority levels, so a CV that lists an old internship next
 * to years of real experience is not classified as an intern.
 * @param {string|null} left
 * @param {string|null} right
 * @returns {string|null}
 */
export function highestSeniority(left, right) {
  const leftRank = left === null ? -1 : SENIORITY_LEVELS.indexOf(left)
  const rightRank = right === null ? -1 : SENIORITY_LEVELS.indexOf(right)
  if (leftRank < 0 && rightRank < 0) return null
  return rightRank > leftRank ? right : left
}

/**
 * Years of experience stated in a text: the largest explicit "N years" claim,
 * or the sum of year ranges such as `2019 - 2022` / `2021 - nay`.
 * @param {string} text
 * @returns {number|null}
 */
export function detectYears(text) {
  if (typeof text !== 'string') return null
  let best = 0
  const explicit = text.matchAll(/(\d{1,2})\s*\+?\s*(?:năm|years?|yr)/gi)
  for (const match of explicit) {
    const value = Number.parseInt(match[1], 10)
    if (Number.isFinite(value) && value > best && value <= 40) best = value
  }
  const now = new Date().getFullYear()
  const ranges = text.matchAll(/\b(19\d{2}|20\d{2})\s*(?:-|–|—|đến|to)\s*(19\d{2}|20\d{2}|nay|now|present|hiện tại)\b/gi)
  for (const match of ranges) {
    const start = Number.parseInt(match[1], 10)
    const rawEnd = match[2].toLowerCase()
    const end = /^\d{4}$/.test(rawEnd) ? Number.parseInt(rawEnd, 10) : now
    const span = end - start
    if (span >= 0 && span <= 40 && span > best) best = span
  }
  return best > 0 ? best : null
}

/** Decode the handful of HTML entities that appear in scraped job pages. */
export function decodeEntities(value) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/&#(\d+);/g, (_whole, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_whole, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
}

/**
 * Convert an HTML document to readable text with paragraph boundaries kept.
 * Script, style and comment content is dropped; every other tag becomes a space
 * and block boundaries become newlines.
 * @param {string} html
 * @returns {string}
 */
export function htmlToText(html) {
  if (typeof html !== 'string' || html.length === 0) return ''
  let value = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<template\b[\s\S]*?<\/template>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|section|article|header|footer|table|ul|ol|dl|dt|dd|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
  value = decodeEntities(value)
  return value
    .replace(/\r/g, '')
    .replace(/[ \t\f\v\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Read one meta tag's content, preferring `property` and falling back to `name`.
 * @param {string} html
 * @param {string} key e.g. `og:title`
 * @returns {string|null}
 */
export function extractMeta(html, key) {
  if (typeof html !== 'string') return null
  const pattern = new RegExp(`<meta[^>]+(?:property|name)=["']${escapeRegex(key)}["'][^>]*>`, 'i')
  const tag = html.match(pattern)?.[0]
  if (!tag) return null
  const content = tag.match(/content=["']([\s\S]*?)["']/i)?.[1]
  return content === undefined ? null : decodeEntities(content).trim()
}

/** First `<h1>` text of a document, if any. */
export function extractH1(html) {
  if (typeof html !== 'string') return null
  const match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
  if (!match) return null
  const text = htmlToText(match[1])
  return text.length > 0 ? text : null
}

/** Page `<title>` text, decoded and trimmed. */
export function extractTitleTag(html) {
  if (typeof html !== 'string') return null
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  if (!match) return null
  const text = decodeEntities(match[1]).replace(/\s+/g, ' ').trim()
  return text.length > 0 ? text : null
}

/** Collapse whitespace and trim. */
export function normalizeSpace(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

/**
 * Lowercase ASCII fold of Vietnamese text, for tolerant comparisons such as
 * matching "hanoi" to "Hà Nội".
 * @param {string} value
 */
export function foldAscii(value) {
  return typeof value === 'string'
    ? value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
    : ''
}

/** True when the text contains Vietnamese diacritics, a cheap language signal. */
export function hasVietnamese(text) {
  return typeof text === 'string' && /[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/i.test(text)
}

/** Hostname of a URL, or an empty string when it is not a parsable http(s) URL. */
export function hostnameOf(url) {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    return parsed.hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** Whether a URL belongs to a known, generally trustworthy job board. */
export function isTrustedJobDomain(url) {
  const host = hostnameOf(url)
  if (host === '') return false
  return TRUSTED_JOB_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`))
}

/**
 * Clip a text to a maximum length on a word boundary, adding an ellipsis.
 * @param {string} text
 * @param {number} max
 */
export function clip(text, max) {
  const value = normalizeSpace(text)
  if (value.length <= max) return value
  const cut = value.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`
}
