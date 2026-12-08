# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.1] - 2026-12-08

### Added

- Listing in the official MCP Registry as `io.github.c-kiplimo/prodcheck-mcp`: `server.json`, the
  `mcpName` field, and a release job that publishes to the registry with GitHub OIDC.

### Changed

- Dependabot no longer proposes major `@types/node` updates, which must match the oldest supported Node.js.

## [1.0.0] - 2026-12-08

First public release.

### Added

- Nine MCP tools: `find_trending_projects`, `find_projects_to_contribute_to`,
  `find_good_first_issues`, `find_similar_projects`, `analyze_contributor_friendliness`,
  `check_production_readiness`, `get_project_learning_path`, `get_contribution_insights`
  and `compare_repositories`.
- Topic and keyword search for trending projects, with `new` and `active` scopes.
- Explainable scoring: every detected signal lists the files or manifest entries behind it.
- Tool detection from `package.json` and `pyproject.toml`, not only config files.
- Structured errors with stable codes (`NOT_FOUND`, `RATE_LIMITED`, ...) and hints.
- Works without a token (60 requests per hour), with a startup warning.
- Specifications for every behaviour in `specs/`, enforced by CI.
- CI on Linux, macOS and Windows with Node 22 and 24; CodeQL; Dependabot;
  npm publishing with provenance.

[Unreleased]: https://github.com/c-kiplimo/prodcheck-mcp/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/c-kiplimo/prodcheck-mcp/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/c-kiplimo/prodcheck-mcp/releases/tag/v1.0.0
