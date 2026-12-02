import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { createDefinition, outputSchema, parseArgs, readCvFile } from '../src/tool.js'

const here = fileURLToPath(new URL('.', import.meta.url))
const cvPath = `${here}fixtures/cv-backend.md`
const cvText = readFileSync(cvPath, 'utf8')
const strongHtml = readFileSync(`${here}fixtures/job-strong.html`, 'utf8')

/** Validate a value against the Harness JSON-schema subset the tool declares. */
function validate(schema, value, path = '$') {
  if (Array.isArray(schema.oneOf)) {
    const matches = schema.oneOf.filter((branch) => validate(branch, value, path) === null)
    return matches.length === 1 ? null : `${path}: expected exactly one oneOf branch`
  }
  if (schema.enum !== undefined && !schema.enum.includes(value)) return `${path}: value not in enum`
  switch (schema.type) {
    case 'object': {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) return `${path}: expected object`
      for (const key of schema.required ?? []) {
        if (!Object.hasOwn(value, key)) return `${path}: missing required ${key}`
      }
      const properties = schema.properties ?? {}
      for (const [key, child] of Object.entries(value)) {
        if (!Object.hasOwn(properties, key)) {
          if (schema.additionalProperties === false) return `${path}: unexpected property ${key}`
          continue
        }
        const failure = validate(properties[key], child, `${path}.${key}`)
        if (failure !== null) return failure
      }
      return null
    }
    case 'array': {
      if (!Array.isArray(value)) return `${path}: expected array`
      for (let index = 0; index < value.length; index++) {
        const failure = validate(schema.items, value[index], `${path}[${index}]`)
        if (failure !== null) return failure
      }
      return null
    }
    case 'string':
      return typeof value === 'string' ? null : `${path}: expected string`
    case 'integer':
      return Number.isInteger(value) ? null : `${path}: expected integer`
    case 'boolean':
      return typeof value === 'boolean' ? null : `${path}: expected boolean`
    default:
      return null
  }
}

const fakeWeb = {
  async search() {
    return {
      sources: [
        { url: 'https://www.topcv.vn/tuyen-dung-backend-developer/123.html', title: 'Backend Developer', snippet: 'Tuyển dụng backend' },
      ],
      truncated: false,
    }
  },
  async fetch({ url }) {
    return { url, statusCode: 200, body: { kind: 'html', content: strongHtml }, truncated: false }
  },
}

test('definition exposes the expected tool contract', () => {
  const definition = createDefinition({ web: fakeWeb })
  assert.equal(definition.name, 'match_jobs')
  assert.equal(definition.parameters.type, 'object')
  assert.equal(definition.parameters.additionalProperties, false)
  assert.ok(definition.parameters.properties.cvPath)
  assert.ok(typeof definition.execute === 'function')
  assert.ok(typeof definition.output.render === 'function')
  assert.equal(definition.output.schema, outputSchema)
})

test('parseArgs enforces exactly one CV source and known keys', () => {
  assert.throws(() => parseArgs({}), /cvText/)
  assert.throws(() => parseArgs({ cvText: 'x', cvPath: 'y' }), /đúng một/)
  assert.throws(() => parseArgs({ cvText: 'x', unknown: 1 }), /không hỗ trợ/)
  assert.throws(() => parseArgs({ cvText: '   ' }), /rỗng/)
  assert.throws(() => parseArgs({ cvText: 'x', seniority: 'principal' }), /seniority/)
  assert.throws(() => parseArgs({ cvText: 'x', maxResults: 99 }), /maxResults/)
  assert.throws(() => parseArgs({ cvText: 'x', maxFetch: -1 }), /maxFetch/)
  assert.throws(() => parseArgs({ cvText: 'x', locations: ['a', 'b', 'c', 'd', 'e', 'f'] }), /locations/)
})

test('parseArgs applies defaults', () => {
  const parsed = parseArgs({ cvText: 'Backend developer với Node.js' })
  assert.equal(parsed.options.maxResults, 8)
  assert.equal(parsed.options.maxFetch, 10)
  assert.equal(parsed.options.maxQueries, 4)
  assert.equal(parsed.options.remote, false)
  assert.equal(parsed.options.searchOnly, false)
})

test('readCvFile reads UTF-8 text and rejects missing files', async () => {
  assert.match(await readCvFile(cvPath), /Backend Developer/)
  await assert.rejects(() => readCvFile(`${here}fixtures/does-not-exist.md`), /không tồn tại/)
})

test('execute returns a value that matches the declared output schema', async () => {
  const definition = createDefinition({ web: fakeWeb })
  const signal = new AbortController().signal
  const value = await definition.execute({ cvText, maxQueries: 1 }, { signal })
  const failure = validate(outputSchema, value)
  assert.equal(failure, null, `schema mismatch: ${failure}`)
  assert.equal(value.matches.length, 1)
  assert.ok(value.matches[0].score > 0)
  assert.equal(value.preliminary, false)
})

test('execute accepts cvPath instead of cvText', async () => {
  const definition = createDefinition({ web: fakeWeb })
  const value = await definition.execute({ cvPath, maxQueries: 1 }, { signal: new AbortController().signal })
  assert.ok(value.profile.coreSkills.includes('Node.js'))
})

test('execute rejects an already-aborted call before doing work', async () => {
  const definition = createDefinition({ web: fakeWeb })
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(() => definition.execute({ cvText }, { signal: controller.signal }), /abort/i)
})

test('render produces a Vietnamese summary with evidence and links', async () => {
  const definition = createDefinition({ web: fakeWeb })
  const value = await definition.execute({ cvText, maxQueries: 1 }, { signal: new AbortController().signal })
  const blocks = definition.output.render({}, value)
  assert.equal(blocks.length, 1)
  assert.equal(blocks[0].type, 'text')
  const text = blocks[0].text
  assert.match(text, /truy vấn/)
  assert.match(text, /Hồ sơ nhận diện/)
  assert.match(text, /1\. \[\d+\/100/)
  assert.match(text, /https:\/\/www\.topcv\.vn/)
  assert.match(text, /Kỹ năng khớp/)
})

test('render explains an empty result set', () => {
  const definition = createDefinition({ web: fakeWeb })
  const blocks = definition.output.render({}, {
    profile: { roles: [], skills: [], coreSkills: [], seniority: '', years: 0, cities: [], languages: [] },
    queries: ['q'],
    preliminary: false,
    stats: { searches: 1, sources: 0, candidates: 0, fetched: 0, fetchFailed: 0, snippetFallback: 0, skipped: 0 },
    warnings: ['Không có kết quả'],
    matches: [],
  })
  assert.match(blocks[0].text, /Không có tin tuyển dụng nào/)
  assert.match(blocks[0].text, /Cảnh báo:/)
})
