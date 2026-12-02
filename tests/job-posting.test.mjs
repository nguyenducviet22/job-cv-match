import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { cleanJobTitle, extractSalary, looksLikeJobPosting, parseJobPosting } from '../src/job-posting.js'

const here = fileURLToPath(new URL('.', import.meta.url))
const strongHtml = readFileSync(`${here}fixtures/job-strong.html`, 'utf8')

test('job postings are recognised by URL shape', () => {
  assert.equal(looksLikeJobPosting({ url: 'https://www.topcv.vn/tuyen-dung-backend-developer/123.html' }).isJob, true)
  assert.equal(looksLikeJobPosting({ url: 'https://itviec.com/it-jobs/backend-developer-abc' }).isJob, true)
  assert.equal(looksLikeJobPosting({ url: 'https://www.linkedin.com/jobs/view/123456' }).isJob, true)
})

test('listing pages and unrelated pages are rejected', () => {
  assert.equal(looksLikeJobPosting({ url: 'https://www.topcv.vn/tim-viec-lam-cong-nghe-thong-tin' }).isJob, false)
  assert.equal(looksLikeJobPosting({ url: 'https://itviec.com/search?q=backend' }).isJob, false)
  assert.equal(looksLikeJobPosting({ url: 'https://blog.example.com/cach-viet-cv' }).isJob, false)
  assert.equal(looksLikeJobPosting({ url: 'not a url' }).isJob, false)
})

test('a title with a search phrase is accepted outside known boards', () => {
  const verdict = looksLikeJobPosting({ url: 'https://careers.acme.dev/roles/42', title: 'Tuyển dụng Backend Engineer', snippet: 'Chúng tôi đang tuyển dụng' })
  assert.equal(verdict.isJob, true)
})

test('cleanJobTitle removes board branding', () => {
  assert.equal(cleanJobTitle('Backend Developer | TopCV'), 'Backend Developer')
  assert.equal(cleanJobTitle('Tuyển dụng Backend Developer tại Công ty ABC'), 'Backend Developer')
  assert.equal(cleanJobTitle('  Data Engineer  '), 'Data Engineer')
  assert.equal(cleanJobTitle('.NET Developer (Middle/Senior) with 5 - 7 Years of Experience at amaris in Ho Chi Minh,Vietnam'), '.NET Developer (Middle/Senior)')
  assert.equal(cleanJobTitle('Backend Engineer - Please enter a job title/role/skill to search'), 'Backend Engineer')
})

test('search-result noise does not leak into title or company', () => {
  const job = parseJobPosting({
    url: 'https://www.monster.com.vn/job/net-developer-1',
    text: '.NET Developer (Middle/Senior) with 5 - 7 Years of Experience at amaris consulting part of mantu in Ho Chi Minh,Vietnam. '
      + '- Design, develop and maintain backend services using C# and .NET (ASP.NET Core 8). - Work with MySQL 8 and RESTful APIs.',
  })
  assert.equal(job.title, '.NET Developer (Middle/Senior)')
  assert.equal(job.company, 'amaris consulting part of mantu')
})

test('a remote-only posting reports Remote, a city posting keeps the city', () => {
  const remoteJob = parseJobPosting({
    url: 'https://remoteok.com/remote-1',
    text: 'Backend Engineer - Tuyển dụng Backend Engineer. Địa điểm: Remote. Yêu cầu Node.js, PostgreSQL, Docker, TypeScript, REST API, AWS.',
  })
  assert.deepEqual(remoteJob.locationLabels, ['Remote'])
  assert.equal(remoteJob.remote, true)

  const cityJob = parseJobPosting({
    url: 'https://www.topcv.vn/tuyen-dung-x/1.html',
    text: 'Backend Engineer - Tuyển dụng. Địa điểm: Hồ Chí Minh, có thể làm remote 2 ngày/tuần. Yêu cầu Node.js, PostgreSQL, Docker.',
  })
  assert.deepEqual(cityJob.locationLabels, ['Hồ Chí Minh'])
  assert.equal(cityJob.remote, true)
})

test('extractSalary keeps the stated range or negotiation text', () => {
  assert.equal(extractSalary('Mức lương: 25 - 35 triệu'), '25 - 35 triệu')
  assert.equal(extractSalary('Lương: 20.000.000 - 30.000.000 VND'), '20.000.000 - 30.000.000 VND')
  assert.equal(extractSalary('Mức lương: Thỏa thuận'), 'Thỏa thuận')
  assert.equal(extractSalary('Không đề cập'), null)
})

test('parseJobPosting extracts fields and a bounded excerpt', () => {
  const job = parseJobPosting({ url: 'https://www.topcv.vn/tuyen-dung-backend-developer/123.html', html: strongHtml })
  assert.match(job.title, /Backend Developer/)
  assert.equal(job.company, 'Công ty TNHH Sao Mai')
  assert.ok(job.locationLabels.includes('Hồ Chí Minh'))
  assert.equal(job.salary, '25 - 35 triệu')
  assert.ok(job.skills.includes('TypeScript'))
  assert.ok(job.excerpt.length > 0 && job.excerpt.length <= 520)
  assert.equal(job.text.includes('window.__DATA__'), false)
  assert.equal(job.vietnamese, true)
  assert.ok(['full', 'partial'].includes(job.extraction))
})

test('plain-text pages are parsed too', () => {
  const job = parseJobPosting({
    url: 'https://example.dev/jobs/1',
    text: 'Backend Developer - Công ty ABC\nĐịa điểm: Đà Nẵng\nYêu cầu: Python, PostgreSQL, Docker.\nMức lương: 30 - 40 triệu',
  })
  assert.match(job.title, /Backend Developer/)
  assert.ok(job.locationLabels.includes('Đà Nẵng'))
  assert.ok(job.skills.includes('Python'))
})

test('an almost empty page is marked partial or empty, never full', () => {
  const job = parseJobPosting({ url: 'https://example.dev/jobs/2', html: '<html><body><h1>Job</h1></body></html>' })
  assert.ok(['partial', 'empty'].includes(job.extraction))
})
