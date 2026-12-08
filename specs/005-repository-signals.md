# 005 · Repository signals

The scorers judge a repository by engineering practices that are visible in its
files. Detection reads a **file index**: the listings of the root, `.github`,
`.github/workflows` and `docs` directories, plus the `package.json` and
`pyproject.toml` manifests. That costs 3 to 6 API calls, where checking files
one by one would cost dozens.

Detection is a heuristic. It sees what is configured, not whether it works.
For example, a `tests/` directory counts as tests whatever their coverage.

## Requirements

- **SIG-001** Each signal has `detected` and `evidence`. `detected` is true exactly when `evidence` is non-empty. Evidence holds the matching paths, with directories ending in `/`, or a short note such as `package.json: jest`.
- **SIG-002** File names match case-insensitively. Community files (README, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY) are found in the root, `.github` or `docs`.
- **SIG-003** Tests are detected from test directories (`test`, `tests`, `__tests__`, `spec`, `e2e`…), test-runner configs (`jest.config.*`, `vitest.config.*`, `pytest.ini`, `conftest.py`…), test frameworks in `package.json`, a real `test` script in `package.json`, or pytest in `pyproject.toml`. npm's placeholder test script does not count.
- **SIG-004** CI is detected from YAML files in `.github/workflows` or other providers' config (GitLab, CircleCI, Travis, Jenkins, Azure, Drone, Buildkite and others). Non-YAML files in the workflows folder do not count.
- **SIG-005** Linting, formatting and type checking are detected from config files (`eslint.config.*`, `.prettierrc`, `tsconfig.json`, `ruff.toml`…), `package.json` dependencies and keys, and `pyproject.toml` tool sections.
- **SIG-006** A statically typed primary language (TypeScript, Rust, Go, Java…) counts as type checking only when no type-checker config is found, and its evidence says so.
- **SIG-007** A malformed `package.json` is ignored and does not fail the analysis.
- **SIG-008** Automated dependency updates are detected from Dependabot or Renovate config. Security scanning is detected from workflow files named after a scanner (CodeQL, Snyk, Trivy, Semgrep, Scorecard…) or a `.snyk` file.
- **SIG-009** The license signal uses GitHub's license detection first, then a LICENSE or COPYING file in the root.
- **SIG-010** The file index lists `docs` and fetches each manifest only when it exists in the root, so a repository without them costs exactly 3 API calls.
- **SIG-011** A missing directory, such as no `.github`, yields an empty listing rather than an error.
