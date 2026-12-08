# prodcheck-mcp: solution design

|                  |                      |
| ---------------- | -------------------- |
| **Status**       | Implemented in 1.0.0 |
| **Owner**        | Collins Kiplimo      |
| **Last updated** | 2026-12-08           |

This document explains what prodcheck-mcp does, how it is built and why. The exact behaviour of each tool is
specified in [`specs/`](../specs); this document covers the reasoning behind those specs.

## 1. Problem

Developers regularly ask three kinds of question about GitHub:

1. **Exploration.** What are people building in an area I care about? What else solves this problem?
2. **Contribution.** Which projects would welcome my help, and which specific issue could I pick up?
3. **Evaluation.** Is this library safe to depend on? Is this codebase good to learn from?

Answering them by hand means paging through search results, opening dozens of repositories and inferring
health from files, issues and pull requests. AI assistants can do that work, but only if they have reliable,
structured access to the data and a consistent way to judge it.

## 2. Goals and non-goals

**Goals**

- Answer the three kinds of question through tools an MCP client can call.
- Make every judgement **explainable**: a score lists the evidence that produced it.
- Stay cheap on GitHub's rate limits, and work without a token.
- Be dependable enough to publish: specified, tested at every layer, released by CI.
- Be easy to contribute to.

**Non-goals**

- Deep code analysis (running tests, measuring coverage, reading source). Scores reflect what a project has
  set up, not how well it works.
- Writing to GitHub. Every tool is read-only.
- Private-repository analytics or organisation dashboards.
- Hosting. The server runs locally, launched by the user's MCP client.

## 3. Context

![prodcheck-mcp architecture](architecture.png)

prodcheck-mcp is a Node.js process started by an MCP client (Claude Desktop, Claude Code, Cursor and others)
and connected to it over stdio. It reads from the GitHub REST API with the user's token, if one is set.
Nothing else is involved: no database, no server, no telemetry.

## 4. Architecture

The code is layered so that business logic never touches I/O directly.

| Layer    | Modules                                 | Responsibility                                                                        |
| -------- | --------------------------------------- | ------------------------------------------------------------------------------------- |
| Entry    | `src/index.ts`                          | Parse CLI flags and environment, build dependencies, connect stdio, shut down cleanly |
| Protocol | `src/server.ts`, `src/errors.ts`        | Register tools, validate inputs, map results and errors to MCP responses              |
| Tools    | `src/tools/*`                           | One `defineTool()` per tool: name, title, description, Zod input schema, handler      |
| Domain   | `src/search/query.ts`, `src/analysis/*` | Query building, signal detection and scoring, all pure functions                      |
| Port     | `src/github/types.ts`                   | The `GitHubApi` interface and domain types                                            |
| Adapter  | `src/github/client.ts`, `src/cache.ts`  | Octokit implementation with retry, throttling, caching and de-duplication             |

### 4.1 Request flow: `check_production_readiness`

1. The client sends `tools/call`. The SDK validates `{ owner, repo }` against the Zod schema, so a malformed
   name such as `../etc` is rejected before any request.
2. The handler calls `analyzeProductionReadiness(github, owner, repo, now)`.
3. The analyzer fetches the repository first. If it does not exist, the call fails after one request.
4. It then fetches in parallel: the **file index** (3 to 6 calls), the last 30 commits, the 100 most recently
   updated issues and the latest release.
5. `detectSignals()` turns the file index into 19 signals, each with evidence.
6. `scoreProductionReadiness()`, a pure function, computes eight weighted dimensions, the grade, risks and
   recommendations.
7. The server returns the report as JSON text and `structuredContent`. Any error becomes an `isError` result
   with a stable code.

### 4.2 The file index

A naive approach checks each interesting file with its own request: does `jest.config.js` exist? does
`.eslintrc` exist? That costs dozens of calls per repository and exhausts the unauthenticated limit after one
analysis.

Instead, the analyzers fetch four directory listings (root, `.github`, `.github/workflows` and `docs`, the last
only if present) plus the `package.json` and `pyproject.toml` manifests if present. Detection then runs as
pattern matching over those listings. Reading manifests matters: many JavaScript and Python projects configure
their linter and test runner there rather than in a dedicated file. For example, `sindresorhus/ky` declares
`xo` and `ava` only in `package.json`.

### 4.3 API call budget

| Tool                               | GitHub API calls                                        |
| ---------------------------------- | ------------------------------------------------------- |
| `find_trending_projects`           | 1                                                       |
| `find_projects_to_contribute_to`   | 1, plus 2 per candidate with `requireContributingGuide` |
| `find_good_first_issues`           | 1, or 2 when filtering by topic                         |
| `find_similar_projects`            | 2 to 3                                                  |
| `get_project_learning_path`        | 5 to 8                                                  |
| `analyze_contributor_friendliness` | 7 to 10                                                 |
| `check_production_readiness`       | 7 to 10                                                 |
| `get_contribution_insights`        | 6                                                       |
| `compare_repositories`             | about 10 to 13 per repository                           |

Responses are cached for 15 minutes by default, and concurrent identical requests share one HTTP call, so
analysers that need the same data (for example `compare_repositories` running two scorers) do not pay twice.

## 5. Key decisions

### D1. Stdio transport, local process

_Decision:_ ship as an npm package run by the MCP client over stdio.
_Why:_ each user brings their own token and rate limit, nothing needs hosting, and no user data leaves the
machine except requests to GitHub.
_Trade-off:_ users need Node.js 22. A hosted Streamable HTTP version would need per-user GitHub auth (OAuth or
a token header), because one shared token would exhaust the search limit quickly. It stays a possible later
addition.

### D2. Ports and adapters around GitHub

_Decision:_ analyzers and tools depend on the `GitHubApi` interface, never on Octokit.
_Why:_ the domain can be tested exhaustively with an in-memory `FakeGitHub` that also records calls, which
makes API-call budgets testable (PRD-009, SIG-010). The Octokit adapter is tested separately against a fake
`fetch`.

### D3. Pure scoring with an injected clock

_Decision:_ every `score*` function takes its data and `now` and returns a report; fetching lives in thin
`analyze*` wrappers.
_Why:_ scores are deterministic and the tests never depend on the current date.

### D4. Explainable scores

_Decision:_ every signal carries evidence, and every dimension carries findings.
_Why:_ a bare number invites distrust. "Linter: package.json: xo" can be checked in seconds, and when detection
is wrong the evidence shows which pattern to fix, which makes for a good first contribution.

### D5. Zod schemas as the single source of truth

_Decision:_ each tool defines its input once as a Zod shape. The SDK derives the JSON Schema that clients see
and validates every call against it.
_Why:_ the previous version kept hand-written JSON Schemas next to Zod schemas, and they drifted.

### D6. Search behaviour verified, not assumed

GitHub's search syntax has undocumented edges. Each rule the query builders rely on was checked against the
live API:

- Repeated `language:` qualifiers are OR; repeated `topic:` qualifiers are AND.
- Comma-separated `label:` values are OR.
- `contributing:true` is not a real qualifier (it returns 0 results), so the CONTRIBUTING filter checks each
  candidate instead.
- Issue search ignores `topic:`. `find_good_first_issues` therefore resolves topics to repositories first, then
  searches issues with `repo:` qualifiers.

User text is sanitised before it reaches a query, so free text cannot add qualifiers such as `repo:` or
exclusions such as `-language:go`.

### D7. Structured errors

_Decision:_ every failure maps to one of seven codes (`NOT_FOUND`, `UNAUTHORIZED`, `RATE_LIMITED`,
`FORBIDDEN`, `INVALID_INPUT`, `UPSTREAM_ERROR`, `INTERNAL_ERROR`) with a message and a hint.
_Why:_ the assistant can tell the user what to do ("set GITHUB_TOKEN", "check the repository name") instead of
relaying a stack trace. Unexpected errors are logged in full to stderr but reach the client only as a generic
message.

### D8. Token optional

_Decision:_ start without a token, with a warning.
_Why:_ `npx prodcheck-mcp` should work on first try. The limit (60 requests per hour) is enough to try a few
tools, and the rate-limit error explains how to raise it.

### D9. Resilience to partial failure

_Decision:_ `compare_repositories` uses `Promise.allSettled`: one missing repository is reported under `failed`
while the rest are still compared.
_Why:_ a typo in one of five names should not discard four good analyses.

## 6. Scoring model

Each scorer combines weighted dimensions, each scored 0 to 100, into an overall score with a letter grade
(A ≥ 85, B ≥ 70, C ≥ 55, D ≥ 40, otherwise F).

| Scorer                   | Dimensions (weight)                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Production readiness     | testing 20%, CI 15%, code quality 15%, security 15%, maintenance 15%, releases 10%, documentation 5%, dependencies 5% |
| Contributor friendliness | documentation 25%, onboarding 20%, responsiveness 20%, acceptance 15%, activity 20%                                   |
| Learning value           | documentation 30%, examples 20%, approachability 20%, tests 15%, maturity 15%                                         |

Testing, CI, code quality and security carry the most weight for production use because they are what prevents
a dependency from breaking you. Contributor friendliness weights what a newcomer experiences: whether there is a
guide, whether there is something to pick up, and whether pull requests get merged, and how fast. Bot pull
requests are excluded, because automated dependency merges would otherwise make any repository look responsive.

The point values per signal are in the specs ([010](../specs/010-check-production-readiness.md),
[011](../specs/011-analyze-contributor-friendliness.md), [012](../specs/012-get-project-learning-path.md)).

## 7. Security

- **Read-only.** Only `GET` requests are made.
- **Credential handling.** The token is read from the environment, sent only to `api.github.com`, and never
  logged or returned. Octokit redacts it from its own error objects.
- **Input validation.** Owner and repository names must match GitHub's naming rules, so path-like input is
  rejected. Free text is sanitised before it reaches a search query.
- **Stdout discipline.** On the stdio transport, stdout carries the protocol; all logging goes to stderr.
- **Supply chain.** CodeQL runs on every change and weekly; Dependabot raises dependency updates; npm releases
  are built in CI and published with provenance.

## 8. Quality strategy

Development is spec-driven:

1. Behaviour is written as numbered requirements in `specs/` (107 in 1.0.0).
2. Each test cites the requirement it verifies in its name, for example `[GFI-002]`.
3. `scripts/check-spec-coverage.mjs` fails CI if a requirement has no test, or a test cites an unknown ID.

Tests cover every layer:

| Level    | What runs                                        | Examples                                                                             |
| -------- | ------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Unit     | Pure functions                                   | query sanitising, signal patterns, scoring bands, config parsing, error mapping      |
| Adapter  | `GitHubClient` with a fake `fetch`               | payload mapping, caching, de-duplication, 404/409/204 handling, Link-header counting |
| Tool     | Each handler with `FakeGitHub`                   | query shape, topic resolution, partial failures, API-call budgets                    |
| Protocol | SDK client ↔ server over the in-memory transport | tool listing, annotations, validation, error bodies                                  |
| Process  | The built CLI as a child process                 | `--version`, startup without a token, bad config, stdio handshake                    |

CI runs the whole suite on Linux, macOS and Windows with Node 22 and 24, enforces coverage thresholds (95%
lines, 90% branches), and smoke-tests the packed tarball by installing it and running the binary.

The design was also checked against live GitHub data during development. For example, `sindresorhus/ky`
scores 76 (B), with its linter and test runner found in `package.json`, and topic search for `cli` issues in
Go returns real, unassigned beginner issues.

## 9. Delivery

| Workflow      | Trigger                    | Does                                                                                          |
| ------------- | -------------------------- | --------------------------------------------------------------------------------------------- |
| `ci.yml`      | push, pull request         | types, lint, format, spec coverage; test matrix; package smoke test                           |
| `codeql.yml`  | push, pull request, weekly | static security analysis                                                                      |
| `release.yml` | tag `v*.*.*`               | verify the tag matches `package.json`, full check, `npm publish --provenance`, GitHub release |

Releases follow semantic versioning and are recorded in [CHANGELOG.md](../CHANGELOG.md). Publishing works
with an `NPM_TOKEN` secret, or with npm trusted publishing (OIDC) once it is configured for the package.

## 10. Known limitations

- **Heuristic detection.** Signals show configuration, not quality. Tests that live next to the source, such
  as Go `_test.go` files in subpackages or Rust inline tests, are missed unless the root also has a test
  directory, a test config or a test framework in its manifest.
- **Sampling.** Merge times, merge rates and issue resolution use recent samples (50 pull requests, 100
  issues), not full history.
- **Organisation defaults.** Community files inherited from an organisation's `.github` repository are not
  detected.
- **Monorepos.** Only the repository root is examined.
- **Search ranking.** Trending results depend on GitHub's search API, which returns at most 1,000 results per
  query and ranks by stars, not by recent star growth.

## 11. Future work

- Streamable HTTP transport with per-user GitHub OAuth, for hosted use.
- Star-growth history (via stargazer timestamps) for a truer trending signal.
- More ecosystems in manifest detection (`Cargo.toml`, `go.mod`, `pom.xml`).
- MCP resources for saved comparisons, and prompts for common workflows.
- Listing in the official MCP Registry.
