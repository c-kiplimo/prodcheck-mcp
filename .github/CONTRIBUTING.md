# Contributing to prodcheck-mcp

Thanks for helping. This guide covers everything from your first issue to a
merged pull request. If anything here is unclear, that is a bug: open an issue.

## Ways to help

- **Pick an issue.** Issues labelled
  [`good first issue`](https://github.com/c-kiplimo/prodcheck-mcp/labels/good%20first%20issue)
  are small and well scoped. Comment on the issue first so two people don't do the same work.
- **Report a bug** or **propose a feature** with the issue templates.
- **Improve detection.** Signal detection ([`src/analysis/signals.ts`](../src/analysis/signals.ts))
  misses tools from some ecosystems. Adding one is a great first contribution:
  extend a pattern, add a test, done.
- **Improve the docs**, including the specs, which are the project's source of truth.

## Set up

You need Node.js 22 or later.

```bash
git clone https://github.com/c-kiplimo/prodcheck-mcp.git
cd prodcheck-mcp
npm ci
npm test          # builds, then runs the whole suite (no network or token needed)
```

To try your changes in a real MCP client, build and open the MCP Inspector:

```bash
GITHUB_TOKEN=<your token> npm run inspect
```

## How changes are made: spec first

prodcheck-mcp uses spec-driven development. Behaviour is defined in
[`specs/`](../specs) as numbered requirements, and every requirement is covered
by at least one test that cites its ID. CI fails if a requirement has no test.

For any change in behaviour:

1. **Update the spec.** Edit the requirement, or add one with a new ID
   (`TRND-007`). IDs are never reused.
2. **Write a failing test** whose name cites the ID:
   `it('[TRND-007] ranks new projects by stars per day', ...)`.
3. **Implement** until it passes.
4. **Run the full check** before you push:

   ```bash
   npm run check   # types, lint, format, spec coverage, tests with coverage thresholds
   ```

Pure refactors and bug fixes that restore specified behaviour don't need spec
changes, but a bug fix should add a test that would have caught the bug.

## Project layout

| Path                      | What lives there                                             |
| ------------------------- | ------------------------------------------------------------ |
| `src/index.ts`            | CLI entry point: config, wiring, stdio transport             |
| `src/server.ts`           | Registers tools; turns results and errors into MCP responses |
| `src/tools/`              | One definition per tool: name, Zod input schema, handler     |
| `src/analysis/`           | Signal detection and the three scorers, as pure functions    |
| `src/search/query.ts`     | Pure builders for GitHub search queries                      |
| `src/github/`             | `GitHubApi` interface and its Octokit implementation         |
| `tests/helpers/`          | `FakeGitHub` and fixtures: tests never touch the network     |
| `specs/`                  | Requirements, one file per area                              |
| `docs/SOLUTION_DESIGN.md` | Architecture and design decisions                            |

Design rules worth knowing before you start:

- **Business logic never imports Octokit.** It depends on the `GitHubApi`
  interface, so tests use the in-memory `FakeGitHub`.
- **Scoring is pure.** `score*` functions take data and a `now` date and return a
  report. Fetching happens in the thin `analyze*` wrappers.
- **Never write to stdout.** On the stdio transport stdout carries the protocol.
  Use the logger, which writes to stderr.
- **Every score explains itself.** New signals need evidence, and new points
  need a finding.

## Adding a tool

1. Write `specs/0NN-your-tool.md` with requirements.
2. Create `src/tools/your-tool.ts` with `defineTool({ name, title, description, inputSchema, handler })`.
3. Register it in `src/tools/index.ts`.
4. Test it with `FakeGitHub` in `tests/tools/`, citing every requirement ID.
5. Update the tool count in `tests/integration/server.test.ts` and the README.

## Pull requests

- Keep each pull request to one change; small ones get reviewed fastest.
- Use [Conventional Commits](https://www.conventionalcommits.org/) for titles:
  `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`.
- Fill in the pull request template, including which requirement IDs you touched.
- CI must pass: types, lint, formatting, spec coverage, and tests on Linux,
  macOS and Windows with Node 22 and 24.

## Releases (maintainers)

1. Update `CHANGELOG.md` and bump `version` in `package.json`.
2. Merge to `develop` (the default branch), then tag: `git tag v1.2.3 && git push origin v1.2.3`.
3. The release workflow runs the full check, publishes to npm with provenance,
   creates the GitHub release and updates the MCP Registry listing.
   Keep `server.json` versions in step with `package.json` (a test checks this).

## Code of conduct

Everyone taking part agrees to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
