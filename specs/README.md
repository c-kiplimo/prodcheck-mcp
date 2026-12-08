# Specifications

prodcheck-mcp is built spec-first. Every behaviour is written down here as a
numbered requirement before it is implemented, and every requirement is
covered by at least one test that cites its ID.

## How it works

1. **Write or change the spec.** Add a requirement with a new ID, such as
   `TRND-007`, to the spec for that area. Say what must happen in terms a user
   could check, not how the code does it.
2. **Write the test.** Put the ID in square brackets in the test name:
   `it('[TRND-007] ranks new projects by stars per day', ...)`.
3. **Implement** until the test passes.
4. **CI enforces the link.** `npm run spec:check` fails when a requirement has
   no test, or a test cites an ID that no spec defines.

IDs are permanent. When a requirement is dropped, delete it and its tests;
never reuse its ID.

## Index

| Spec                                                                            | Prefix | Covers                                        |
| ------------------------------------------------------------------------------- | ------ | --------------------------------------------- |
| [000-server](000-server.md)                                                     | `SRV`  | MCP server, tool registration, responses, CLI |
| [001-configuration](001-configuration.md)                                       | `CFG`  | Environment variables                         |
| [002-errors](002-errors.md)                                                     | `ERR`  | Error codes and messages                      |
| [003-github-gateway](003-github-gateway.md)                                     | `GH`   | GitHub API client, caching                    |
| [004-search-queries](004-search-queries.md)                                     | `QRY`  | GitHub search query building                  |
| [005-repository-signals](005-repository-signals.md)                             | `SIG`  | Detecting engineering practices from files    |
| [010-check-production-readiness](010-check-production-readiness.md)             | `PRD`  | `check_production_readiness`                  |
| [011-analyze-contributor-friendliness](011-analyze-contributor-friendliness.md) | `CTR`  | `analyze_contributor_friendliness`            |
| [012-get-project-learning-path](012-get-project-learning-path.md)               | `LRN`  | `get_project_learning_path`                   |
| [020-find-trending-projects](020-find-trending-projects.md)                     | `TRND` | `find_trending_projects`                      |
| [021-find-projects-to-contribute](021-find-projects-to-contribute.md)           | `FPC`  | `find_projects_to_contribute_to`              |
| [022-find-good-first-issues](022-find-good-first-issues.md)                     | `GFI`  | `find_good_first_issues`                      |
| [023-find-similar-projects](023-find-similar-projects.md)                       | `SIM`  | `find_similar_projects`                       |
| [024-get-contribution-insights](024-get-contribution-insights.md)               | `INS`  | `get_contribution_insights`                   |
| [025-compare-repositories](025-compare-repositories.md)                         | `CMP`  | `compare_repositories`                        |

## Requirement format

```markdown
- **ABC-001** One observable behaviour, stated so a test can check it.
```

Write each requirement on one line starting with its bold ID. Add context
below it as an indented paragraph or example when it helps.
