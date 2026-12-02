# Plugin contract: `job-cv-match`

Stored before implementation, on 2026-12-02, for DSH `0.2.2-rc.5` (Desktop profile).

## Problem and caller

A job seeker in Vietnam wants fewer irrelevant postings. The agent in the DSH
session is the caller: the user asks in chat ("tìm job backend khớp CV của tôi")
and the agent calls one tool instead of issuing ad-hoc searches and judging fit
by eye.

- Representative input: a CV file (`cv.md`) plus an optional role and city.
- Required output: a ranked shortlist of real postings, each with a fit score,
  the skills that matched, the skills still missing, and the posting URL.
- Blocked step today: `web_search` returns result links, but nothing turns a CV
  and a page of Vietnamese JD text into a comparable, explainable score. Doing it
  by hand is slow, inconsistent between runs, and usually skips the "what am I
  missing" question.

## Confirmed scope (user answers, 2026-12-02)

| Decision | Choice |
|---|---|
| Surface | Host tool for the agent; no Client UI in this version |
| CV source | Both a workspace file (`.md`/`.txt`) and pasted text |
| Market | IT/software in Vietnam (TopCV, ITviec, VietnamWorks, Careerjet, JobsGO) |
| Pipeline | The plugin searches, fetches and scores in one call |

## Behavior

- Public identity: package `@local/job-cv-match`, plugin row `job-cv-match`, tool
  `match_jobs`.
- Inputs: `cvText` xor `cvPath`; optional `targetRole`, `locations` (≤5),
  `seniority`, `remote`, `maxQueries` (1–8), `maxFetch` (0–20), `maxResults`
  (1–15), `searchOnly`, `extraQueries` (≤3). Unknown keys are rejected.
- CV validation: file must exist, be a regular file, be UTF-8 and ≤200,000
  characters.
- Output: a canonical JSON value (`profile`, `queries`, `stats`, `warnings`,
  `matches[]`) plus a Vietnamese text rendering. Each match carries score,
  verdict, matched/missing skills, reasons, penalties, location, salary, URL and a
  bounded JD excerpt.
- Errors: unknown/duplicate CV source, oversized input, provider failure (all
  searches fail → rejection with the provider message), partial failures →
  warnings in the result, cancellation → `AbortSignal` observed before search and
  after fetching.
- Effects: read-only. Reads one CV file, issues web searches and page fetches
  through `ctx.web`. No file writes, no form submission, no application, no
  credentials, no persistence of CV content.
- Non-goals: applying to postings, CV rewriting, salary negotiation, Client UI,
  non-IT domains, crawling Google directly.

## Integration

- Installed Harness: `@deepseek-ai/dsh` `0.2.2-rc.5`; `ctx.web` provides
  `search({query,maxResults},signal)` and `fetch({url},signal)` with
  `WebSearchResult`/`WebFetchResult` shapes read from
  `@deepseek-ai/dsh-web/src/types.ts`.
- Tool contract follows the Host bundle form: `name`, `inject: ['tools','web']`,
  `apply`, `ctx.tools.register({name, description, parameters, output, execute})`
  with the Harness JSON-schema subset (single `type`, `properties`, `required`,
  `items`, `enum`, `additionalProperties`, `oneOf`).
- Compatibility claim: tested only against `0.2.2-rc.5`. The schema subset and the
  `ctx.web` shape are version facts, not portable assumptions.
- Prerequisites: a working web search/fetch provider in the profile.

## Acceptance

| Case | Expectation |
|---|---|
| Representative run | A CV plus a small `maxFetch` returns ≥1 ranked posting with a URL and a score, and the score ordering is monotonic |
| Skill evidence | Top match lists matched skills and at least one missing skill when the JD names skills the CV lacks |
| Empty result | No job-like sources → explicit warning, no crash |
| Provider failure | All searches failing → rejection naming the provider; one failing query → warning plus results |
| Cancellation | Aborted signal stops before any search |
| Safety | No file is written; CV content is not persisted outside the tool result |
| Display | Plugin row shows the Vietnamese title, description and icon in **Plugins** |

Verified evidence lives in [docs/evidence.md](evidence.md); unmet or unverified
items are listed there rather than assumed.
