# Permissions and effects

Read-only by design. This plugin adds one tool; it does not register services,
listeners, timers or background work.

## Filesystem

- **Reads** exactly one file: the `cvPath` the caller names, resolved against the
  process working directory when relative, must be a regular file, UTF-8, at most
  200,000 characters.
- **Writes** nothing: no reports, caches, logs or temporary files. The CV text
  exists only in the tool call and its result.
- Because the read uses the Host process rather than the sandboxed file tools, it
  can read any file the DSH process can read. Pass only a CV you are willing to
  expose to this session; the tool does not enumerate or browse directories.

## Network

- Uses the Harness `ctx.web` service only: `web.search` for queries and
  `web.fetch` for posting pages. It does not scrape Google, manage cookies or use
  its own HTTP client.
- Requests are read-only GETs of search providers and job posting pages. No
  posting, form, login or application is performed.
- Provider selection, credentials and rate limits stay with DSH configuration;
  the plugin stores no secrets.

## Data

- The CV and derived profile are returned in the tool result, which becomes part
  of the session log. Do not pass a CV you would not want in that transcript.
- No telemetry, no external storage, no cross-session cache.

## Failure and cancellation

- Argument errors are rejected before any network call.
- A failing query is recorded as a warning; if every query fails the call rejects
  with the provider message instead of returning an empty list.
- `exec.signal` is checked before searching and after fetching, so a cancelled
  turn stops issuing requests.
