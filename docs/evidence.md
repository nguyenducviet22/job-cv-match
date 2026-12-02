# Evidence

Run date: 2026-12-02. Harness: `@deepseek-ai/dsh` `0.2.2-rc.5`, Desktop profile.

Published source: https://github.com/nguyenducviet22/job-cv-match (public, MIT).
The commit that carried the verified sources is the repository's first commit; the
GitHub tree and the local package were checked to contain the same 32 tracked
files.

## Automated

```sh
cd plugins/job-cv-match
node --test tests/*.test.mjs
# 47 tests, 47 pass, 0 fail
```

Covered behaviours: skill/alias boundaries (`java` vs `javascript`, `js` inside
`next.js`, case-sensitive `Go`), HTML→text, city/seniority/years detection, CV
profile extraction, job-URL recognition and listing rejection, title/company noise
stripping, salary extraction, snippet-vs-page extraction, weighted scoring and
verdicts, ranking/filtering, pipeline with a fake `web` service (dedupe, skip
listing pages, snippet fallback, partial provider failure, total provider failure,
abort before search, non-2xx pages), argument validation, `cvPath` reading,
output-schema conformance and rendering.

Structural check with the Harness Creator checker (npm invoked through `cmd.exe`
because this Windows host has no `npm.exe` for `execFileSync`):

```sh
node tools/creator-check/check-output-npm.mjs <workspace>/plugins/job-cv-match
```

Result: `structureValid: true`, `evidenceLedgerComplete: true` — package metadata,
ownership manifest hashes, `npm pack` file list, entry, patch, README, acceptance
ledger and icon/locale exports all validated. This is a structural check, not proof
of behaviour.

## Live in DSH

`plugin_manager install_bundle` → `stage: enable`, `application: applied`; the
`match_jobs` schema was injected into the running session.

Run 1 — `cvPath` fixture CV, `maxQueries: 1`, `maxFetch: 2`:

- 1 query, 5 sources, 0 readable pages. No posting passed the threshold, and the
  result explained that the pages could not be read.

Run 2 — after adding the search-description fallback, `maxQueries: 2`,
`maxFetch: 4`, `locations: ["Hồ Chí Minh"]`:

- 2 queries (one plain, one `site:topcv.vn`), 14 sources, 4 candidates, 0 pages
  readable (`monster.com.vn` HTTP 403, `vietnamworks.com` too little content),
  4 postings scored from the provider description.
- Top result: `Senior Backend Engineer (C / .NET - ERP Platform) - DC10` —
  `CodeLeap`, `64/100 · Phù hợp`, matched `SQL, REST API, Docker, Agile/Scrum,
  English`, missing `C#, .NET, ASP.NET, GraphQL, SQL Server, Azure, GitHub`,
  reasons include the role, seniority distance and city, penalty states that only
  the search description was read.
- Ordering was monotonic (64, 64, 56, 55); profile line reported `Backend · mid ·
  4 năm KN · NestJS, Node.js, REST API, SQL, PostgreSQL · Hồ Chí Minh`.
- Warnings stated exactly which boards could not be read and that 4 postings were
  scored from descriptions.

A direct `web_fetch` of a TopDev posting in the same session also failed with
`TypeError: fetch failed`, so the fetch limitation is the provider/network, not
the plugin's parsing.

## Not verified

- **Display metadata** (plugin row title/description/icon in **Plugins**): no
  browser control in this session, so the rendered row and icon were not
  inspected. Locale files, `./icon` export and packaging were checked structurally
  only.
- **Fresh-session behaviour**: the tool was exercised in the session where it was
  installed. A new session after restart was not opened.
- **Full-page JD reading**: not demonstrated, because the Vietnamese boards in the
  live run refused direct fetching. Scoring from search descriptions is verified.
- **Other markets and DSH versions**: only Vietnamese IT postings and `0.2.2-rc.5`
  were exercised.
- **Non-IT CVs**: the vocabulary is IT-focused and was not tested on other fields.
