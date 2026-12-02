import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { extractProfile } from '../src/cv-profile.js'
import { parseJobPosting } from '../src/job-posting.js'
import { rankJobs, scoreJob, verdictFor } from '../src/match-score.js'

const here = fileURLToPath(new URL('.', import.meta.url))
const cvText = readFileSync(`${here}fixtures/cv-backend.md`, 'utf8')
const strongHtml = readFileSync(`${here}fixtures/job-strong.html`, 'utf8')
const weakHtml = readFileSync(`${here}fixtures/job-weak.html`, 'utf8')

const strongJob = parseJobPosting({ url: 'https://www.topcv.vn/tuyen-dung-backend-developer/123.html', html: strongHtml })
const weakJob = parseJobPosting({ url: 'https://itviec.com/it-jobs/ruby-on-rails-developer', html: weakHtml })

test('extractProfile reads role, seniority, years, city and languages from a CV', () => {
  const profile = extractProfile(cvText)
  assert.ok(profile.roles.includes('backend'), `roles: ${profile.roles.join(',')}`)
  assert.equal(profile.seniority, 'mid')
  assert.ok((profile.years ?? 0) >= 3)
  assert.ok(profile.cities.some((city) => city.id === 'hcm'))
  assert.ok(profile.languages.includes('Tiếng Anh'))
  assert.ok(profile.coreSkills.includes('Node.js'))
  assert.ok(profile.skills.some((skill) => skill.name === 'TypeScript'))
  assert.equal(profile.warnings.length, 0)
})

test('extractProfile warns instead of throwing on a thin CV', () => {
  const profile = extractProfile('Backend developer')
  assert.equal(profile.skills.length, 0)
  assert.ok(profile.warnings.length >= 2)
})

test('parsing a strong posting keeps JD evidence', () => {
  assert.match(strongJob.title, /Backend Developer/)
  assert.equal(strongJob.company, 'Công ty TNHH Sao Mai')
  assert.equal(strongJob.salary, '25 - 35 triệu')
  assert.ok(strongJob.locationLabels.includes('Hồ Chí Minh'))
  assert.ok(strongJob.skills.includes('Node.js'))
  assert.ok(strongJob.skills.includes('PostgreSQL'))
  assert.ok(strongJob.skills.includes('Kubernetes'))
  assert.ok(['full', 'partial'].includes(strongJob.extraction))
})

test('a well-fitting posting outranks a misfitting one', () => {
  const profile = extractProfile(cvText)
  const strong = scoreJob(profile, strongJob, { locations: ['Hồ Chí Minh'] })
  const weak = scoreJob(profile, weakJob, { locations: ['Hồ Chí Minh'] })

  assert.ok(strong.score >= 60, `strong score ${strong.score}`)
  assert.ok(weak.score < 55, `weak score ${weak.score}`)
  assert.ok(strong.score > weak.score)
  assert.notEqual(strong.verdict.id, 'weak')
  assert.deepEqual(Object.keys(strong.components).sort(), ['language', 'location', 'role', 'seniority', 'skills', 'source'])
  for (const value of Object.values(strong.components)) {
    assert.ok(value >= 0 && value <= 1, `component out of range: ${value}`)
  }
})

test('a Japanese-only posting is penalised when the CV has no Japanese', () => {
  const profile = extractProfile(cvText)
  const weak = scoreJob(profile, weakJob, {})
  assert.equal(weak.components.language, 0.2)
  assert.ok(weak.reasons.some((reason) => reason.includes('tiếng Nhật')))
})

test('missing skills are reported and low coverage adds a penalty', () => {
  const profile = extractProfile(cvText)
  const strong = scoreJob(profile, strongJob, {})
  assert.ok(strong.matchedSkills.includes('Node.js'))
  assert.ok(strong.missingSkills.includes('Kubernetes'))

  const emptyProfile = extractProfile('Tôi là sinh viên mới tốt nghiệp, chưa có kinh nghiệm làm việc.')
  const penalised = scoreJob(emptyProfile, strongJob, {})
  assert.ok(penalised.score < strong.score)
})

test('verdictFor maps scores to labels', () => {
  assert.equal(verdictFor(90).id, 'strong')
  assert.equal(verdictFor(60).id, 'good')
  assert.equal(verdictFor(45).id, 'stretch')
  assert.equal(verdictFor(10).id, 'weak')
})

test('rankJobs filters, sorts and numbers results', () => {
  const profile = extractProfile(cvText)
  const entries = [
    { job: weakJob, ...scoreJob(profile, weakJob, {}) },
    { job: strongJob, ...scoreJob(profile, strongJob, {}) },
  ]
  const ranked = rankJobs(entries, { limit: 5, minScore: 10 })
  assert.equal(ranked.length, 2)
  assert.equal(ranked[0].rank, 1)
  assert.ok(ranked[0].score >= ranked[1].score)
  assert.equal(rankJobs(entries, { limit: 5, minScore: 99 }).length, 0)
  assert.equal(rankJobs(entries, { limit: 1, minScore: 10 }).length, 1)
})
