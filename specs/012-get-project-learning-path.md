# 012 · `get_project_learning_path`

**Question it answers:** is this repository good to read and learn from, and where do I start?

**Input:** `owner`, `repo`.

## Scoring

| Dimension       | Weight | Points                                                                                    |
| --------------- | ------ | ----------------------------------------------------------------------------------------- |
| documentation   | 30%    | README 50, docs 50                                                                        |
| examples        | 20%    | examples directory 100                                                                    |
| tests           | 15%    | tests detected 100                                                                        |
| approachability | 20%    | size ≤5 MB 100, ≤20 MB 75, ≤100 MB 50, larger 25                                          |
| maturity        | 15%    | age ≥1 year 40 or ≥6 months 20; stars ≥1000 30, ≥100 20, ≥10 10; commit within 90 days 30 |

## Requirements

- **LRN-001** The report has exactly the five dimensions above with those weights, which sum to 1, plus a learning score and grade.
- **LRN-002** Difficulty is estimated from complexity points: size ≥100 MB 2 points or ≥20 MB 1 point; a systems or functional language (C, C++, Rust, Assembly, Haskell, OCaml, Scala, Zig) 1 point; ≥20,000 stars 1 point. 0–1 points is beginner, 2 is intermediate, 3 or more is advanced.
- **LRN-003** `whereToStart` lists, in this order and only when found: README, docs, examples, tests, CONTRIBUTING. Each entry has the path, a reason and a GitHub link on the default branch, using `/tree/` for directories and `/blob/` for files. Evidence that is not a path is never linked.
- **LRN-004** `keyLearnings` names the language, up to five topics, and the practices the project shows (tests, CI, containers, type-checker setup).
