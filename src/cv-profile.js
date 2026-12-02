/**
 * Deterministic CV profile extraction.
 *
 * The profile is what the matcher compares job postings against: which skills
 * the candidate actually has, how much weight each carries, the role families
 * they target, their seniority, years, cities and languages.
 */

import { ROLE_FAMILIES, SKILLS } from './skills-vocabulary.js'
import { countSkills, detectCities, detectRoles, detectSeniority, detectYears, highestSeniority, inferSeniorityFromYears, normalizeSpace } from './text.js'

/** Heading words that introduce a skills/tech-stack block in a CV. */
const SKILLS_SECTION = /(kỹ năng|ky nang|skills?|technolog|tech stack|công nghệ|cong nghe|tools?|chuyên môn|expertise)/i

/** How much CV text after a skills heading is treated as part of that section. */
const SKILLS_SECTION_CHARS = 900

/** Weight ceiling for one skill, so a repeated skill cannot dominate everything. */
const MAX_WEIGHT = 3

/** Largest CV the tool will profile, in characters. */
export const MAX_CV_CHARS = 200_000

/**
 * Group preference when two skills carry equal weight and frequency. Core
 * languages and backend skills describe a candidate better than soft markers.
 */
const GROUP_BOOST = {
  language: 3,
  backend: 3,
  frontend: 2,
  database: 2,
  data: 2,
  cloud: 1,
  qa: 1,
  practice: 0,
  'language-skill': 0,
}

/** Skill name to vocabulary group, built once. */
const SKILL_GROUP = new Map(SKILLS.map((skill) => [skill.name, skill.group]))

/**
 * Extract the portion of a CV that belongs to a skills/tech-stack block.
 * @param {string} text
 * @returns {string}
 */
function skillsSection(text) {
  const lines = text.split('\n')
  for (let index = 0; index < lines.length; index++) {
    if (SKILLS_SECTION.test(lines[index]) && lines[index].length < 120) {
      return lines.slice(index, index + 40).join('\n').slice(0, SKILLS_SECTION_CHARS)
    }
  }
  return ''
}

/**
 * Build the profile the matcher uses.
 * @param {string} cvText raw CV text (markdown, plain text or already-extracted PDF text)
 * @returns {{
 *   skills: { name: string, weight: number }[],
 *   coreSkills: string[],
 *   roles: string[],
 *   roleLabels: string[],
 *   seniority: string|null,
 *   years: number|null,
 *   cities: { id: string, label: string }[],
 *   languages: string[],
 *   warnings: string[],
 * }}
 */
export function extractProfile(cvText) {
  const text = typeof cvText === 'string' ? cvText : ''
  const warnings = []
  if (text.trim().length < 120) {
    warnings.push('CV rất ngắn (dưới 120 ký tự): kết quả so khớp có thể không đáng tin.')
  }

  const counts = countSkills(text)
  const section = skillsSection(text)
  const sectionCounts = section === '' ? new Map() : countSkills(section)

  /** @type {{ name: string, weight: number, count: number, boost: number }[]} */
  const ranked = []
  for (const [name, count] of counts) {
    const inSection = sectionCounts.has(name)
    const weight = Math.min(MAX_WEIGHT, 1 + (count >= 2 ? 1 : 0) + (inSection ? 1 : 0))
    ranked.push({ name, weight, count, boost: GROUP_BOOST[SKILL_GROUP.get(name) ?? 'practice'] ?? 0 })
  }
  ranked.sort((left, right) => right.weight - left.weight
    || right.count - left.count
    || right.boost - left.boost
    || left.name.localeCompare(right.name))
  const skills = ranked.map((skill) => ({ name: skill.name, weight: skill.weight }))

  const roles = [...detectRoles(text)]
  const roleLabels = roles.map((id) => ROLE_FAMILIES.find((role) => role.id === id)?.label ?? id)
  const years = detectYears(text)
  const seniority = highestSeniority(detectSeniority(text), inferSeniorityFromYears(years))
  const cities = detectCities(text)

  const languageSkills = new Set(skills.map((skill) => skill.name))
  const languages = ['Tiếng Việt']
  if (languageSkills.has('English')) languages.push('Tiếng Anh')
  if (languageSkills.has('Japanese')) languages.push('Tiếng Nhật')
  if (languageSkills.has('Korean')) languages.push('Tiếng Hàn')
  if (languageSkills.has('Chinese')) languages.push('Tiếng Trung')

  if (skills.length === 0) {
    warnings.push('Không nhận diện được kỹ năng IT nào trong CV: điểm so khớp sẽ dựa trên vai trò, địa điểm và cấp bậc.')
  }
  if (roles.length === 0) {
    warnings.push('Không nhận diện được vai trò mục tiêu trong CV: hãy truyền `targetRole` để tìm chính xác hơn.')
  }

  return {
    skills,
    coreSkills: skills.slice(0, 5).map((skill) => skill.name),
    roles,
    roleLabels,
    seniority,
    years,
    cities,
    languages,
    warnings,
  }
}

/**
 * A CV without an explicit seniority marker still implies one from years worked;
 * `extractProfile` combines both signals.
 */

/** Short Vietnamese label for a seniority level. */
export const SENIORITY_LABELS = {
  intern: 'Thực tập',
  fresher: 'Fresher',
  junior: 'Junior',
  mid: 'Middle',
  senior: 'Senior',
  lead: 'Lead/Manager',
}

/**
 * One-line human summary of a profile, used in the rendered tool output.
 * @param {ReturnType<typeof extractProfile>} profile
 */
export function describeProfile(profile) {
  const parts = []
  if (profile.roleLabels.length > 0) parts.push(profile.roleLabels.join(', '))
  if (profile.seniority !== null) parts.push(SENIORITY_LABELS[profile.seniority] ?? profile.seniority)
  if (profile.years !== null) parts.push(`${profile.years} năm KN`)
  if (profile.coreSkills.length > 0) parts.push(profile.coreSkills.join(', '))
  if (profile.cities.length > 0) parts.push(profile.cities.map((city) => city.label).join(', '))
  return normalizeSpace(parts.join(' · '))
}
