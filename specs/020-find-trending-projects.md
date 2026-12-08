# 020 · `find_trending_projects`

**Question it answers:** what are people building right now, in an area I care about?

**Input:**

| Field      | Default  | Notes                                                           |
| ---------- | -------- | --------------------------------------------------------------- |
| `topics`   | none     | Up to 5; a repository must have all of them                     |
| `query`    | none     | Free-text keywords, 1–100 characters                            |
| `language` | none     | One language                                                    |
| `scope`    | `new`    | `new`: created in the period. `active`: pushed to in the period |
| `since`    | `weekly` | `daily` (1 day), `weekly` (7), `monthly` (30)                   |
| `limit`    | 10       | 1–50                                                            |

## Requirements

- **TRND-001** Scope `new` searches repositories created after the start of the period (`created:>DATE`).
- **TRND-002** Scope `active` searches repositories pushed to after the start of the period (`pushed:>DATE`), to show established projects with current work.
- **TRND-003** Topics, keywords and language narrow the search using the rules in [004-search-queries](004-search-queries.md). Every query requires at least 10 stars.
- **TRND-004** The period is 1, 7 or 30 days before now for `daily`, `weekly` and `monthly`.
- **TRND-005** With scope `new`, results are ranked by stars per day since creation. With scope `active`, they keep GitHub's order by stars.
- **TRND-006** Each project carries its stars per day and a one-line reason. The response echoes the scope, period, start date and the exact query sent to GitHub.
