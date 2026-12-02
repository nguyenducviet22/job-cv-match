/**
 * DSH Host plugin: match Vietnamese IT job postings against a CV.
 *
 * Registers one read-only tool, `match_jobs`, that plans search queries from the
 * CV profile, searches through the Harness `web` service, reads the postings and
 * ranks them with an explainable score.
 */

import { createDefinition } from './src/tool.js'

export const name = 'job-cv-match'

/** `tools` registers the tool; `web` is the search/fetch capability seam. */
export const inject = ['tools', 'web']

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.tools.register(createDefinition({ web: ctx.web }))
}
