import assert from 'node:assert/strict'
import test from 'node:test'

import {
  countSkills,
  detectCities,
  detectRoles,
  detectSeniority,
  detectYears,
  foldAscii,
  hasVietnamese,
  highestSeniority,
  htmlToText,
  inferSeniorityFromYears,
  isTrustedJobDomain,
} from '../src/text.js'

test('countSkills separates Java from JavaScript and does not read js inside next.js', () => {
  const counts = countSkills('Kinh nghiệm với Java và JavaScript, Node.js, next.js.')
  assert.equal(counts.get('Java'), 1)
  assert.equal(counts.get('JavaScript'), 1)
  assert.equal(counts.get('Node.js'), 1)
  assert.equal(counts.get('Next.js'), 1)
  assert.equal(counts.has('TypeScript'), false)
})

test('countSkills matches symbol languages and .NET', () => {
  const counts = countSkills('Backend C# trên nền .NET, có C++ là lợi thế.')
  assert.ok(counts.has('C#'))
  assert.ok(counts.has('.NET'))
  assert.ok(counts.has('C++'))
})

test('countSkills treats Go as case-sensitive', () => {
  assert.ok(countSkills('We use Go and Kubernetes.').has('Go'))
  assert.equal(countSkills('go to the office daily').has('Go'), false)
})

test('detectYears reads explicit claims and date ranges', () => {
  assert.equal(detectYears('3+ years of experience'), 3)
  assert.equal(detectYears('Kinh nghiệm 5 năm'), 5)
  assert.equal(detectYears('2020 - 2023'), 3)
  assert.equal(detectYears('không có số năm'), null)
})

test('seniority helpers', () => {
  assert.equal(detectSeniority('Senior Backend Developer'), 'senior')
  assert.equal(detectSeniority('Thực tập sinh Backend'), 'intern')
  assert.equal(detectSeniority('không rõ'), null)
  assert.equal(inferSeniorityFromYears(3), 'mid')
  assert.equal(inferSeniorityFromYears(null), null)
  assert.equal(highestSeniority('intern', 'mid'), 'mid')
  assert.equal(highestSeniority(null, 'junior'), 'junior')
  assert.equal(highestSeniority(null, null), null)
})

test('detectCities finds Vietnamese cities and remote work', () => {
  const cities = detectCities('Làm việc tại Hồ Chí Minh, có thể remote')
  assert.deepEqual(cities.map((city) => city.id).sort(), ['hcm', 'remote'])
})

test('htmlToText drops script and style content and keeps paragraphs', () => {
  const html = '<div><script>var secret = 1</script><style>.a{color:red}</style><p>Xin chào</p><p>Thế giới</p></div>'
  const text = htmlToText(html)
  assert.equal(text.includes('secret'), false)
  assert.equal(text.includes('color'), false)
  assert.match(text, /Xin chào/)
  assert.match(text, /Thế giới/)
})

test('foldAscii and language helpers', () => {
  assert.equal(foldAscii('Hà Nội'), 'ha noi')
  assert.equal(foldAscii('Đà Nẵng'), 'da nang')
  assert.equal(hasVietnamese('Kỹ sư phần mềm'), true)
  assert.equal(hasVietnamese('software engineer'), false)
})

test('detectRoles and detectCities are stable across repeated calls', () => {
  const first = [...detectRoles('Senior Backend Engineer (Node.js)')].sort()
  const second = [...detectRoles('Senior Backend Engineer (Node.js)')].sort()
  assert.deepEqual(first, second)
  assert.ok(first.includes('backend'))

  const citiesFirst = detectCities('Hồ Chí Minh').map((city) => city.id)
  const citiesSecond = detectCities('Hồ Chí Minh').map((city) => city.id)
  assert.deepEqual(citiesFirst, citiesSecond)
  assert.deepEqual(citiesFirst, ['hcm'])
})

test('trusted job domains', () => {
  assert.equal(isTrustedJobDomain('https://www.topcv.vn/tuyen-dung-x/1.html'), true)
  assert.equal(isTrustedJobDomain('https://itviec.com/it-jobs/x'), true)
  assert.equal(isTrustedJobDomain('https://example.com/job'), false)
  assert.equal(isTrustedJobDomain('not a url'), false)
})
