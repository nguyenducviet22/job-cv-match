/**
 * Explainable scoring between a CV profile and a job posting.
 *
 * The score is a weighted sum of five interpretable components plus a penalty
 * when the posting needs skills the CV does not show. Every match keeps the
 * evidence (matched skills, missing skills, Vietnamese reasons) so the agent can
 * justify the ranking instead of presenting an opaque number.
 */

import { ROLE_FAMILIES, SENIORITY_LEVELS } from './skills-vocabulary.js'
import { detectRoles, foldAscii, isTrustedJobDomain } from './text.js'

/** Weights of the score components; they sum to 1. */
export const WEIGHTS = {
  skills: 0.4,
  role: 0.25,
  seniority: 0.15,
  location: 0.1,
  language: 0.05,
  source: 0.05,
}

/** Score boundaries for the human verdict. */
export const VERDICTS = [
  { min: 72, id: 'strong', label: 'Rất phù hợp' },
  { min: 58, id: 'good', label: 'Phù hợp' },
  { min: 44, id: 'stretch', label: 'Cân nhắc' },
  { min: 0, id: 'weak', label: 'Ít phù hợp' },
]

/** Human-readable verdict for a score. */
export function verdictFor(score) {
  return VERDICTS.find((verdict) => score >= verdict.min) ?? VERDICTS[VERDICTS.length - 1]
}

/** Seniority ladder position, or null when unknown. */
function ladder(level) {
  if (typeof level !== 'string') return null
  const index = SENIORITY_LEVELS.indexOf(level)
  return index < 0 ? null : index
}

/** Label of a role family id. */
function roleLabel(id) {
  return ROLE_FAMILIES.find((role) => role.id === id)?.label ?? id
}

/**
 * Overlap between the skills the CV shows and the skills the posting asks for.
 * @param {{ skills: { name: string, weight: number }[] }} profile
 * @param {string[]} jobSkills
 */
function skillComponent(profile, jobSkills) {
  const profileWeight = new Map(profile.skills.map((skill) => [skill.name, skill.weight]))
  const totalWeight = profile.skills.reduce((sum, skill) => sum + skill.weight, 0)
  if (jobSkills.length === 0) {
    return { value: 0.5, jdCoverage: null, cvCoverage: null, matched: [], missing: [] }
  }
  const matched = jobSkills.filter((skill) => profileWeight.has(skill))
  const missing = jobSkills.filter((skill) => !profileWeight.has(skill))
  const jdCoverage = matched.length / jobSkills.length
  const matchedWeight = matched.reduce((sum, skill) => sum + (profileWeight.get(skill) ?? 0), 0)
  const cvCoverage = totalWeight === 0 ? 0 : matchedWeight / totalWeight
  return {
    value: 0.6 * jdCoverage + 0.4 * cvCoverage,
    jdCoverage,
    cvCoverage,
    matched,
    missing,
  }
}

/**
 * Whether the posting's role family matches the CV's target roles.
 * @param {string[]} profileRoles
 * @param {string[]} targetRoles extra roles requested in the call
 * @param {string} jobTitle
 * @param {string} jobText
 */
function roleComponent(profileRoles, targetRoles, jobTitle, jobText) {
  const wanted = new Set([...profileRoles, ...targetRoles])
  const jobRoles = [...detectRoles(jobTitle)]
  const overlap = jobRoles.filter((role) => wanted.has(role))
  if (overlap.length > 0) {
    return { value: 1, jobRoles, overlap, note: `cùng nhóm vai trò ${overlap.map(roleLabel).join(', ')}` }
  }
  const textRoles = [...detectRoles(jobText.slice(0, 4000))]
  const textOverlap = textRoles.filter((role) => wanted.has(role))
  if (textOverlap.length > 0) {
    return { value: 0.55, jobRoles, overlap: textOverlap, note: `nhắc tới ${textOverlap.map(roleLabel).join(', ')} nhưng tiêu đề khác nhóm` }
  }
  return { value: 0.2, jobRoles, overlap: [], note: 'không cùng nhóm vai trò' }
}

/**
 * Seniority distance between CV and posting.
 * @param {string|null} profileLevel
 * @param {string|null} jobLevel
 */
function seniorityComponent(profileLevel, jobLevel) {
  const profileRank = ladder(profileLevel)
  const jobRank = ladder(jobLevel)
  if (profileRank === null || jobRank === null) return { value: 0.6, distance: null, note: 'thiếu thông tin cấp bậc' }
  const distance = Math.abs(jobRank - profileRank)
  if (distance === 0) return { value: 1, distance, note: 'cùng cấp bậc' }
  if (distance === 1) return { value: 0.7, distance, note: 'lệch 1 cấp bậc' }
  if (distance === 2) return { value: 0.35, distance, note: 'lệch 2 cấp bậc' }
  return { value: 0.1, distance, note: `lệch ${distance} cấp bậc` }
}

/**
 * City/remote fit between the posting and the candidate's preferences.
 * @param {{ cities: { id: string, label: string }[] }} profile
 * @param {{ locationLabels: string[] }} job
 * @param {{ remote?: boolean, locations?: string[] }} options
 */
function locationComponent(profile, job, options) {
  const jobLabels = job.locationLabels.map((label) => label.toLowerCase())
  const profileLabels = new Set(profile.cities.map((city) => city.label.toLowerCase()))
  const profileIds = new Set(profile.cities.map((city) => city.id))
  const requested = (options.locations ?? []).map((location) => String(location).toLowerCase())
  const wantsRemote = options.remote === true || profileIds.has('remote')
    || requested.some((location) => foldAscii(location).includes('remote') || location.includes('từ xa'))

  if (jobLabels.includes('remote')) {
    if (wantsRemote) return { value: 1, note: 'remote, đúng nguyện vọng' }
    return { value: 0.75, note: 'remote' }
  }
  if (jobLabels.length === 0) return { value: 0.5, note: 'không rõ địa điểm' }

  const requestedHit = requested.some((location) => jobLabels.some((label) =>
    foldAscii(label) === foldAscii(location) || foldAscii(label).includes(foldAscii(location)) || foldAscii(location).includes(foldAscii(label))))
  if (requestedHit) return { value: 1, note: `địa điểm đúng yêu cầu (${job.locationLabels.join(', ')})` }

  const profileHit = jobLabels.some((label) => profileLabels.has(label))
  if (profileHit) return { value: 1, note: `cùng thành phố (${job.locationLabels.join(', ')})` }
  return { value: 0.2, note: `khác địa điểm (${job.locationLabels.join(', ')})` }
}

/**
 * Language requirement fit: a Japanese/Korean-only posting is unusable without
 * that language, while an English JD is a soft signal only.
 * @param {{ languages: string[] }} profile
 * @param {{ languages: string[], vietnamese: boolean }} job
 */
function languageComponent(profile, job) {
  const has = (label) => profile.languages.includes(label)
  if (job.languages.includes('ja') && !has('Tiếng Nhật')) return { value: 0.2, note: 'yêu cầu tiếng Nhật, CV không có' }
  if (job.languages.includes('ko') && !has('Tiếng Hàn')) return { value: 0.2, note: 'yêu cầu tiếng Hàn, CV không có' }
  if (job.languages.includes('zh') && !has('Tiếng Trung')) return { value: 0.3, note: 'yêu cầu tiếng Trung, CV không có' }
  if (!job.vietnamese) return has('Tiếng Anh') ? { value: 0.9, note: 'JD tiếng Anh, CV có tiếng Anh' } : { value: 0.65, note: 'JD tiếng Anh' }
  return { value: 1, note: 'JD tiếng Việt' }
}

/**
 * Score one job posting against the profile.
 * @param {ReturnType<import('./cv-profile.js').extractProfile>} profile
 * @param {ReturnType<import('./job-posting.js').parseJobPosting>} job
 * @param {{ remote?: boolean, locations?: string[], targetRole?: string, requestedSeniority?: string|null }} [options]
 * @returns {{
 *   score: number,
 *   verdict: { id: string, label: string },
 *   components: Record<string, number>,
 *   matchedSkills: string[],
 *   missingSkills: string[],
 *   reasons: string[],
 *   penalties: string[],
 * }}
 */
export function scoreJob(profile, job, options = {}) {
  const skills = skillComponent(profile, job.skills)
  const targetRoles = typeof options.targetRole === 'string' ? [...detectRoles(options.targetRole)] : []
  const role = roleComponent(profile.roles, targetRoles, job.title, job.text)
  const seniority = seniorityComponent(options.requestedSeniority ?? profile.seniority, job.seniority)
  const location = locationComponent(profile, job, options)
  const language = languageComponent(profile, job)
  const source = isTrustedJobDomain(job.url) ? 1 : 0.6
  const sourceNote = source === 1 ? 'nguồn job board uy tín' : 'nguồn ngoài job board quen thuộc'

  const raw = WEIGHTS.skills * skills.value
    + WEIGHTS.role * role.value
    + WEIGHTS.seniority * seniority.value
    + WEIGHTS.location * location.value
    + WEIGHTS.language * language.value
    + WEIGHTS.source * source

  const penalties = []
  let multiplier = 1
  if (skills.jdCoverage !== null && skills.jdCoverage < 0.25 && job.skills.length >= 3) {
    multiplier = 0.75
    penalties.push('JD yêu cầu nhiều kỹ năng CV chưa có')
  } else if (skills.jdCoverage !== null && skills.jdCoverage < 0.4) {
    multiplier = 0.88
    penalties.push('độ phủ kỹ năng thấp')
  }
  if (job.extraction === 'snippet') {
    multiplier *= 0.92
    penalties.push('chỉ đọc được mô tả tìm kiếm, chưa có toàn văn JD')
  } else if (job.extraction === 'partial' || job.extraction === 'empty') {
    multiplier *= 0.9
    penalties.push('trang JD tải được ít nội dung')
  }

  const score = Math.max(0, Math.min(100, Math.round(raw * multiplier * 100)))

  const reasons = []
  if (skills.jdCoverage !== null) {
    reasons.push(`Khớp ${skills.matched.length}/${job.skills.length} kỹ năng JD`)
  } else {
    reasons.push('JD không nêu kỹ năng cụ thể')
  }
  reasons.push(role.note, seniority.note, location.note, language.note, sourceNote)

  return {
    score,
    verdict: verdictFor(score),
    components: {
      skills: skills.value,
      role: role.value,
      seniority: seniority.value,
      location: location.value,
      language: language.value,
      source,
    },
    matchedSkills: skills.matched,
    missingSkills: skills.missing,
    reasons,
    penalties,
  }
}

/**
 * Rank scored jobs, filter out weak ones and attach 1-based ranks.
 * @param {{ job: object, score: number, verdict: object }[]} scored
 * @param {{ limit: number, minScore: number }} options
 */
export function rankJobs(scored, options) {
  const kept = scored
    .filter((entry) => entry.score >= options.minScore)
    .sort((left, right) => right.score - left.score
      || Number(isTrustedJobDomain(right.job.url)) - Number(isTrustedJobDomain(left.job.url))
      || (right.job.salary !== null ? 1 : 0) - (left.job.salary !== null ? 1 : 0))
    .slice(0, options.limit)
  return kept.map((entry, index) => ({ ...entry, rank: index + 1 }))
}
