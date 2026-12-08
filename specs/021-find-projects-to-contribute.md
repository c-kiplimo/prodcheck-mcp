# 021 · `find_projects_to_contribute_to`

**Question it answers:** which active projects would welcome my help?

**Input:** `languages`, `topics`, `keywords`, `minStars`, `maxStars`,
`requireGoodFirstIssues` (default true), `requireHelpWanted` (default false),
`requireContributingGuide` (default false), `activeWithinDays` (default 90,
1–365), `sort` (`stars`, `updated` or `help-wanted-issues`; default `stars`),
`limit` (default 10, 1–50).

## Requirements

- **FPC-001** By default the search requires at least one open "good first issue" (`good-first-issues:>=1`), a push within the last 90 days, and excludes forks.
- **FPC-002** `minStars` greater than `maxStars` fails with `INVALID_INPUT` before any GitHub request.
- **FPC-003** With `requireContributingGuide`, the tool fetches up to twice `limit` candidates (at most 50), keeps those with a CONTRIBUTING file in the root or `.github`, and returns at most `limit`.
- **FPC-004** `requireHelpWanted` adds `help-wanted-issues:>=1`, and `sort` is passed to GitHub.
- **FPC-005** The response includes the exact query and summaries with name, link, description, language, stars, forks, open issues, topics, license and dates.
