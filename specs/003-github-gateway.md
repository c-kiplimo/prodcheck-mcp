# 003 · GitHub gateway

`GitHubClient` is the only module that talks to GitHub. It implements the
`GitHubApi` interface that analyzers and tools depend on, maps GitHub payloads
to domain types and caches responses.

## Requirements

- **GH-001** Repository payloads map to the `Repository` type. A missing license becomes `null`, missing topics become `[]`, and a missing `pushed_at` falls back to `updated_at`.
- **GH-002** Identical requests within the cache lifetime reach GitHub once. With the cache disabled (TTL 0), every call reaches GitHub.
- **GH-003** Concurrent identical requests share one in-flight HTTP request.
- **GH-004** Failed requests are not cached: the next identical call tries GitHub again.
- **GH-005** `listDirectory` resolves to `null` when the path does not exist (404) or is a file, and caches that answer.
- **GH-006** `listIssues` and `searchIssues` drop pull requests, which GitHub's issue endpoints also return. Each issue carries its repository as `owner/name`.
- **GH-007** `countContributors` makes one request and reads the total from the `rel="last"` page of the `Link` header, falling back to the number of returned items when there is no `Link` header.
- **GH-008** Pull requests and contributors from bot accounts (type `Bot`, or a login ending in `[bot]`) are flagged `isBot`.
- **GH-009** `listCommits` resolves to `[]` for an empty repository (HTTP 409).
- **GH-010** `getFileText` decodes the file's base64 content, and resolves to `null` for missing files, directories and files over 1 MB.
- **GH-011** `getLatestRelease` returns the newest non-draft release, or `null` when there is none.
- **GH-012** Requests send the configured token and user agent. Expected 404s are not logged above debug level.
