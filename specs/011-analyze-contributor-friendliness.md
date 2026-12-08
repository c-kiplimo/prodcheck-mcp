# 011 · `analyze_contributor_friendliness`

**Question it answers:** if I contribute here, will my work be welcomed, reviewed and merged?

**Input:** `owner`, `repo`.

## Scoring

| Dimension      | Weight | Points                                                                             |
| -------------- | ------ | ---------------------------------------------------------------------------------- |
| documentation  | 25%    | README 25, CONTRIBUTING 35, code of conduct 15, issue templates 15, PR template 10 |
| onboarding     | 20%    | unassigned beginner issues: ≥3 80, 1–2 50; any help-wanted issue 20                |
| responsiveness | 20%    | median days to merge: ≤2 100, ≤7 80, ≤30 50, more 25, no merged PRs 0              |
| acceptance     | 15%    | merged ÷ closed pull requests × 100; none closed 0                                 |
| activity       | 20%    | last commit ≤7 days 100, ≤30 80, ≤90 50, ≤365 20, older 0. Archived: 0             |

Beginner labels: `good first issue`, `good-first-issue`, `beginner`, `easy`.
Help-wanted labels: `help wanted`, `help-wanted`.

## Requirements

- **CTR-001** The report has exactly the five dimensions above with those weights, which sum to 1, plus an overall score and grade computed as in PRD-002.
- **CTR-002** Beginner and help-wanted labels match case-insensitively. The stats report beginner issues, unassigned beginner issues and help-wanted issues.
- **CTR-003** Pull requests from bots are excluded from the responsiveness and acceptance figures.
- **CTR-004** Responsiveness uses the median days from creation to merge of the 50 most recently closed pull requests, scored by the bands above.
- **CTR-005** Acceptance is the share of closed pull requests that were merged.
- **CTR-006** Activity follows the commit-recency bands above, and an archived repository scores 0.
- **CTR-007** Recommendations address maintainers about missing guides, beginner labels and templates, warn contributors about slow reviews (median over 30 days) or an archived repository, and point contributors at unassigned beginner issues.
