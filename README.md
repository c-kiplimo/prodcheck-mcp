# prodcheck-mcp

**See what people are building on GitHub, find where you can contribute, and judge whether a project is safe to depend on, all from inside your AI assistant.**

[![CI](https://github.com/c-kiplimo/prodcheck-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/c-kiplimo/prodcheck-mcp/actions/workflows/ci.yml)
[![CodeQL](https://github.com/c-kiplimo/prodcheck-mcp/actions/workflows/codeql.yml/badge.svg)](https://github.com/c-kiplimo/prodcheck-mcp/actions/workflows/codeql.yml)
[![npm](https://img.shields.io/npm/v/prodcheck-mcp)](https://www.npmjs.com/package/prodcheck-mcp)
[![Node](https://img.shields.io/node/v/prodcheck-mcp)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

prodcheck-mcp is a [Model Context Protocol](https://modelcontextprotocol.io) server. It gives Claude, Cursor
and other MCP clients nine read-only tools for exploring GitHub by topic and scoring repositories, with every
score backed by the files that produced it.

```text
You:    What are people building with LLMs this week, in Rust?
Claude: [find_trending_projects { topics: ["llm"], language: "Rust", scope: "active" }]
        Here are the most active Rust LLM projects pushed to this week...

You:    Is sindresorhus/ky safe to use in production?
Claude: [check_production_readiness { owner: "sindresorhus", repo: "ky" }]
        It scores 76/100 (B). Tests (ava), CI, xo linting and TypeScript are all in place.
        The weak spot is security: there is no Dependabot or CodeQL...
```

## Contents

- [What you can do](#what-you-can-do)
- [Quick start](#quick-start)
- [Tools](#tools)
- [How scoring works](#how-scoring-works)
- [Configuration](#configuration)
- [Architecture](#architecture)
- [Engineering practices](#engineering-practices)
- [Development](#development)
- [Contributing](#contributing)

## What you can do

| You want to…                                | Ask something like                                               |
| ------------------------------------------- | ---------------------------------------------------------------- |
| See what people are building in an area     | "What's trending in vector databases this month?"                |
| Find established projects with current work | "Which active Go CLI projects were pushed to this week?"         |
| Find a project to contribute to             | "Find TypeScript projects under 5k stars with good first issues" |
| Find an issue to pick up today              | "Find unassigned beginner issues in cli tools written in Go"     |
| Find alternatives to a library              | "What's similar to axios?"                                       |
| Check a dependency before adopting it       | "Is this library production ready? What are the risks?"          |
| Learn from real code                        | "Is vitejs/vite good to learn from, and where do I start?"       |
| Know what contributing would be like        | "How fast does this repo merge PRs, and where could I help?"     |
| Choose between options                      | "Compare vite, webpack and parcel"                               |

## Quick start

You need [Node.js](https://nodejs.org) 22 or later. A GitHub token is optional but recommended: without one,
GitHub allows 60 requests per hour; with one, 5,000. A
[fine-grained token](https://github.com/settings/personal-access-tokens/new) with no extra permissions is enough.

**Claude Code**

```bash
claude mcp add prodcheck -e GITHUB_TOKEN=<your-token> -- npx -y prodcheck-mcp
```

**Claude Desktop**: add this to `claude_desktop_config.json` (Settings → Developer → Edit Config), then restart.

```json
{
  "mcpServers": {
    "prodcheck": {
      "command": "npx",
      "args": ["-y", "prodcheck-mcp"],
      "env": { "GITHUB_TOKEN": "<your-token>" }
    }
  }
}
```

**Cursor, VS Code and other clients** use the same command (`npx -y prodcheck-mcp`) and environment variable in
their MCP settings.

Check the install with `npx prodcheck-mcp --version`.

## Tools

All tools are read-only: they only read public GitHub data and never change anything.

### Discover

| Tool                             | What it does                                                                                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `find_trending_projects`         | What people are building now, filtered by **topics**, **keywords** and language. Scope `new` ranks repos created in the period by stars per day; `active` shows any repo pushed to in the period. |
| `find_projects_to_contribute_to` | Active repos with open "good first issue" issues. Filter by language, topic, keywords, star range, help-wanted issues and a CONTRIBUTING guide.                                                   |
| `find_good_first_issues`         | Unassigned, recently updated beginner issues. Works with topics, which GitHub's issue search can't filter by directly.                                                                            |
| `find_similar_projects`          | Alternatives to a repo, matched on language and topics, widening the search when results are thin.                                                                                                |

### Assess one repository

| Tool                               | What it does                                                                                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `check_production_readiness`       | Scores 0–100 (A–F) on testing, CI, code quality, security, maintenance, releases, documentation and dependencies. Lists risks by severity. |
| `analyze_contributor_friendliness` | Scores how welcoming a repo is: contributor docs, beginner issues, median time to merge, merge rate and activity. Bot PRs are excluded.    |
| `get_project_learning_path`        | Rates a repo as learning material, estimates difficulty, and lists where to start reading, with links.                                     |

### Decide

| Tool                        | What it does                                                                                          |
| --------------------------- | ----------------------------------------------------------------------------------------------------- |
| `get_contribution_insights` | Open issues grouped by kind with example links, review speed, contributor count and practical advice. |
| `compare_repositories`      | Compares 2–5 repos side by side with rankings. If one repo fails, the rest are still compared.        |

The full behaviour of every tool, including each input and default, is specified in [`specs/`](specs).

## How scoring works

Scores come from engineering practices that are visible in a repository: files such as `tests/`,
`.github/workflows/*.yml`, `eslint.config.js` or `SECURITY.md`, tools declared in `package.json` and
`pyproject.toml`, and activity such as recent commits, releases, issue resolution and merge times.

Every result explains itself. Each signal lists the evidence behind it, so you can check it by hand:

```json
"codeQuality": {
  "score": 100,
  "weight": 0.15,
  "findings": [
    "Linter: package.json: xo",
    "Formatter: .editorconfig",
    "Type checking: tsconfig.dist.json, tsconfig.json, tsconfig.test.json, package.json: typescript"
  ]
}
```

The weights, point values and grade bands are documented in the specs:
[production readiness](specs/010-check-production-readiness.md),
[contributor friendliness](specs/011-analyze-contributor-friendliness.md) and
[learning value](specs/012-get-project-learning-path.md).

Scores are heuristics. They show what a project has set up, not how well it works: a `tests/` folder counts as
tests whatever its coverage. Use them to compare and to ask better questions, not as a verdict.

## Configuration

| Variable            | Default | Description                                                                  |
| ------------------- | ------- | ---------------------------------------------------------------------------- |
| `GITHUB_TOKEN`      | unset   | GitHub token (`GH_TOKEN` also works). Optional; raises the limit to 5,000/h. |
| `CACHE_TTL_SECONDS` | `900`   | How long GitHub responses are cached. `0` disables caching.                  |
| `LOG_LEVEL`         | `info`  | `debug`, `info`, `warn`, `error` or `silent`. Logs go to stderr.             |

Invalid values stop the server at startup with a message naming the variable.

Errors come back as structured results with a stable code and a hint, so the assistant can explain what to do:

```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "GitHub API rate limit exceeded. It resets at 2026-12-08T09:00:00.000Z.",
    "hint": "Set GITHUB_TOKEN to raise the limit from 60 to 5,000 requests per hour, or try again later."
  }
}
```

## Architecture

![prodcheck-mcp architecture](docs/architecture.png)

A request flows top to bottom:

1. The MCP client calls a tool over stdio. The server validates the arguments against the tool's Zod schema.
2. The tool builds a search query or runs an analyzer.
3. Analyzers fetch a small **file index** (the root, `.github`, workflow and docs listings plus manifests),
   detect signals, and score them with **pure functions**.
4. All GitHub access goes through the `GitHubApi` interface. In production that is an Octokit client with
   retries, throttling, a TTL cache and request de-duplication. In tests it is an in-memory fake.

Reading directory listings instead of probing files one by one keeps a production-readiness check to at most
10 API calls; a file-by-file approach takes dozens.

The design, its trade-offs and the alternatives considered are in
[docs/SOLUTION_DESIGN.md](docs/SOLUTION_DESIGN.md).

## Engineering practices

- **Spec-driven development.** Behaviour is defined first as numbered requirements in [`specs/`](specs)
  (107 today). Each test cites the requirement it verifies, `it('[TRND-002] …')`, and CI fails if any
  requirement has no test.
- **Tested at every layer.** 217 tests cover pure scoring and query functions, the GitHub client (through a
  fake `fetch`), every tool (through an in-memory `FakeGitHub`), the real MCP protocol (via the SDK's in-memory
  transport) and the built CLI (as a child process). Coverage is 99% of lines, with CI thresholds of 95% lines
  and 90% branches.
- **Type-safe end to end.** Strict TypeScript, Zod schemas as the single source of truth for tool inputs, and
  type-aware ESLint.
- **CI/CD.** Every push runs types, lint, formatting, spec coverage and tests on Linux, macOS and Windows with
  Node 22 and 24, then smoke-tests the packed npm tarball. CodeQL scans for vulnerabilities and Dependabot keeps
  dependencies current. Pushing a version tag publishes to npm with provenance and creates a GitHub release.

## Development

```bash
git clone https://github.com/c-kiplimo/prodcheck-mcp.git
cd prodcheck-mcp
npm ci
npm test            # build, then run all tests (no network or token needed)
npm run check       # everything CI runs: types, lint, format, spec coverage, tests with coverage
npm run inspect     # open the MCP Inspector against your local build
```

| Script               | Purpose                                          |
| -------------------- | ------------------------------------------------ |
| `npm run build`      | Compile `src/` to `dist/`                        |
| `npm run test:watch` | Re-run tests on change                           |
| `npm run coverage`   | Tests with coverage report in `coverage/`        |
| `npm run spec:check` | Verify every spec requirement is cited by a test |
| `npm run lint`       | ESLint (type-aware)                              |
| `npm run format`     | Prettier                                         |

To regenerate the architecture diagram after a design change: `python scripts/render-architecture.py`
(requires matplotlib).

## Contributing

Contributions are welcome, from a new detection pattern to a new tool. Start with
[CONTRIBUTING.md](.github/CONTRIBUTING.md), which explains the spec-first workflow, the project layout and
how to add a tool. Issues labelled
[good first issue](https://github.com/c-kiplimo/prodcheck-mcp/labels/good%20first%20issue) are a good
starting point.

Please follow the [Code of Conduct](.github/CODE_OF_CONDUCT.md), and report security issues privately as
described in the [security policy](.github/SECURITY.md).

## License

[MIT](LICENSE) © Collins Kiplimo
