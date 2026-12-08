# 010 · `check_production_readiness`

**Question it answers:** how safe is it to depend on this repository in production?

**Input:** `owner`, `repo`.

## Scoring

The overall score is the weighted sum of eight dimensions, each scored 0 to 100.

| Dimension     | Weight | Points                                                                                                                       |
| ------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------- |
| testing       | 20%    | tests detected 100                                                                                                           |
| ci            | 15%    | CI detected 100                                                                                                              |
| codeQuality   | 15%    | linting 40, formatting 20, type checking 40                                                                                  |
| security      | 15%    | security policy 30, dependency updates 35, security scanning 35                                                              |
| maintenance   | 15%    | last commit ≤30 days 60, ≤90 40, ≤365 20; plus closed share of recent issues × 40 (20 when there are no issues). Archived: 0 |
| releases      | 10%    | release in the last year 60, older release 40; changelog 40                                                                  |
| documentation | 5%     | README 40, docs 30, license 30                                                                                               |
| dependencies  | 5%     | lockfile 50, dependency updates 50                                                                                           |

Grades: A ≥ 85, B ≥ 70, C ≥ 55, D ≥ 40, F below 40.

## Requirements

- **PRD-001** The report has exactly the eight dimensions above with those weights, and the weights sum to 1.
- **PRD-002** The overall score is the weighted sum of the dimension scores, rounded to an integer, and the grade follows the bands above.
- **PRD-003** Each dimension's points follow the table above, and each dimension lists findings that explain its score, including the evidence paths.
- **PRD-004** Maintenance uses the commit-recency bands and the closed share of the 100 most recently updated issues. An archived repository scores 0 for maintenance.
- **PRD-005** Releases score from the newest non-draft GitHub release (60 within 365 days, otherwise 40) plus 40 for a changelog.
- **PRD-006** Risks have severity. High: archived, no license, no tests, no commits for over a year. Medium: no commits for over 90 days, no CI. Low: no security policy, no automated dependency updates or scanning.
- **PRD-007** Each missing practice produces one concrete recommendation.
- **PRD-008** A repository with no commits, issues or releases is scored without errors and without `NaN`: rates are `null` and the related points are 0.
- **PRD-009** A full analysis uses at most 10 GitHub API calls, and checks that the repository exists before making the others.
- **PRD-010** The report includes the full signal set, activity figures (days since last commit, issue resolution rate, latest release) and the analysis time.
