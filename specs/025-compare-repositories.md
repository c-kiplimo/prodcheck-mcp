# 025 · `compare_repositories`

**Question it answers:** which of these repositories should I choose?

**Input:** `repositories`: 2 to 5 `{ owner, repo }` objects.

## Requirements

- **CMP-001** Duplicate repositories (compared case-insensitively) are compared once. Fewer than two distinct repositories fails with `INVALID_INPUT`.
- **CMP-002** Each compared repository reports language, license, archived status, stars, forks, total contributors, days since last commit, latest release, production readiness and contributor friendliness (score and grade), and its high-severity risks.
- **CMP-003** If some repositories fail, the others are still compared, and each failure is listed under `failed` with its error code. If every repository fails, the call fails with the first error.
- **CMP-004** Rankings order repositories by production readiness, contributor friendliness, stars, contributors and recent activity (most recent commit first, no commits last). `leaders` names the first of each ranking.
