# 004 · Search queries

All GitHub search queries are built by pure functions in `src/search/query.ts`.
User text never reaches GitHub without passing through them.

Verified GitHub search behaviour these rules rely on:

- Repeated `language:` qualifiers match any of the languages (OR).
- Repeated `topic:` qualifiers require every topic (AND).
- Comma-separated `label:` values match any of the labels (OR).
- Issue search ignores `topic:`, so topic filtering for issues is done by first finding repositories.

## Requirements

- **QRY-001** Topics are normalized to GitHub's format: lowercase, words joined by single hyphens, no leading or trailing hyphens, at most 50 characters. `"Machine Learning"` becomes `machine-learning`.
- **QRY-002** Free-text keywords lose quotes, colons, parentheses, backslashes, boolean operators (`AND`, `OR`, `NOT`) and words starting with `-`, so they cannot add qualifiers or exclusions. `'vector "db":x'` becomes `vector db x`.
- **QRY-003** Keywords are searched in name, description and topics (`in:name,description,topics`).
- **QRY-004** Each language becomes its own `language:` qualifier. Names containing spaces are quoted: `language:"Jupyter Notebook"`.
- **QRY-005** Each topic becomes its own `topic:` qualifier.
- **QRY-006** Star bounds become `stars:MIN..MAX`, `stars:>=MIN` or `stars:<=MAX`.
- **QRY-007** Every repository query ends with `archived:false is:public`. Optional date, beginner-issue, help-wanted and fork filters are added only when requested.
- **QRY-008** Issue queries always include `is:issue is:open archived:false` and one `label:` qualifier with the requested labels, quoted and comma-separated.
- **QRY-009** Issue queries add `repo:` only for well-formed `owner/name` values, plus `no:assignee` and `updated:>DATE` when requested.
- **QRY-010** `isoDateDaysAgo(days, now)` returns the UTC date `days` days before `now` as `YYYY-MM-DD`.
