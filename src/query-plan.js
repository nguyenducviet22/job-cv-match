/**
 * Search-query planning for the Vietnamese software job market.
 *
 * Queries are generated from the CV profile and the caller's constraints so the
 * web search provider is asked for postings a candidate could actually take,
 * with site-scoped queries for the job boards people use in Vietnam.
 */

import { ROLE_FAMILIES } from './skills-vocabulary.js'

/** Search-friendly role names keyed by role family id. */
const ROLE_QUERY_LABEL = {
  backend: 'Backend Developer',
  frontend: 'Frontend Developer',
  fullstack: 'Fullstack Developer',
  mobile: 'Mobile Developer',
  devops: 'DevOps Engineer',
  data: 'Data Engineer',
  ai: 'AI Engineer',
  qa: 'QA Engineer',
  ba: 'Business Analyst',
  pm: 'Project Manager',
  architect: 'Solution Architect',
  security: 'Security Engineer',
  embedded: 'Embedded Engineer',
}

/** Job boards queried explicitly, in priority order. */
export const SITE_QUERIES = ['topcv.vn', 'itviec.com', 'vietnamworks.com', 'careerjet.vn', 'jobsgo.vn']

/** Default locations used when neither the caller nor the CV names one. */
export const DEFAULT_LOCATIONS = ['Hồ Chí Minh', 'Hà Nội']

/**
 * Pick the role phrase used in queries.
 * @param {{ roleLabels: string[], roles: string[] }} profile
 * @param {string|undefined} targetRole
 */
export function rolePhrase(profile, targetRole) {
  if (typeof targetRole === 'string' && targetRole.trim() !== '') return targetRole.trim()
  const firstRole = profile.roles[0]
  if (firstRole !== undefined) return ROLE_QUERY_LABEL[firstRole] ?? ROLE_FAMILIES.find((role) => role.id === firstRole)?.label ?? firstRole
  return 'Software Engineer'
}

/**
 * Build the ordered query list. Callers cap it with `maxQueries`.
 * @param {{ roles: string[], coreSkills: string[], cities: { label: string }[] }} profile
 * @param {{ targetRole?: string, locations?: string[], remote?: boolean, extraQueries?: string[], maxQueries?: number }} [options]
 * @returns {string[]}
 */
export function buildQueries(profile, options = {}) {
  const role = rolePhrase(profile, options.targetRole)
  const location = (options.locations ?? [])[0] ?? profile.cities.find((city) => city.id !== 'remote')?.label ?? DEFAULT_LOCATIONS[0]
  const topSkills = profile.coreSkills.slice(0, 2).join(' ')
  const queries = []

  queries.push(`${role} tuyển dụng ${location}`)
  for (const site of SITE_QUERIES.slice(0, 3)) {
    queries.push(`site:${site} ${role} ${location}`)
  }
  if (topSkills !== '') queries.push(`${role} ${topSkills} tuyển dụng ${location}`)
  if (options.remote === true) queries.push(`${role} remote Việt Nam`)
  for (const extra of options.extraQueries ?? []) {
    const value = String(extra).trim()
    if (value !== '') queries.push(value)
  }

  const unique = [...new Set(queries)]
  const max = Number.isInteger(options.maxQueries) ? options.maxQueries : 4
  return unique.slice(0, Math.max(1, Math.min(8, max)))
}
