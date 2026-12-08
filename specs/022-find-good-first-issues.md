# 022 · `find_good_first_issues`

**Question it answers:** which specific issues could I pick up today?

**Input:** `languages`, `topics`, `repositories` (up to 10 `owner/name`),
`includeHelpWanted` (default false), `unassignedOnly` (default true),
`updatedWithinDays` (default 90, 1–365), `limit` (default 20, 1–50).

## Requirements

- **GFI-001** The search matches any beginner label (`good first issue`, `good-first-issue`, `beginner`, `easy`), plus `help wanted` and `help-wanted` when `includeHelpWanted` is true.
- **GFI-002** GitHub's issue search ignores topics, so with topics the tool first finds up to 10 repositories that have the topics and at least one beginner issue, then searches issues only in those repositories. The response lists them as `searchedRepositories`.
- **GFI-003** When no repository matches the topics, the tool returns no issues and a note suggesting broader topics, without running the issue search.
- **GFI-004** Explicit `repositories` take priority over topics. When the search is limited to repositories, the language filter is left out so it cannot hide their issues.
- **GFI-005** By default only unassigned issues updated within the last 90 days are returned, most recently updated first.
- **GFI-006** Each issue reports its repository, number, title, link, labels, comment count, assignees, creation date and days since its last update.
