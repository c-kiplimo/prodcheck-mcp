# Security policy

## Supported versions

Security fixes go into the latest release. Please upgrade before reporting.

| Version | Supported |
| ------- | --------- |
| 1.x     | Yes       |
| < 1.0   | No        |

## Reporting a vulnerability

**Do not open a public issue.** Report privately through
[GitHub private vulnerability reporting](https://github.com/c-kiplimo/prodcheck-mcp/security/advisories/new).

Please include what you found, how to reproduce it and the impact you expect.
You will get an acknowledgement within 3 days and an assessment within 7.
Once a fix is released, the advisory is published with credit to you, unless
you prefer otherwise.

## Security model

prodcheck-mcp runs locally, launched by your MCP client, and only reads public
GitHub data on your behalf.

- **Read-only.** Every tool makes only `GET` requests to the GitHub API. No tool
  can modify a repository, issue or account.
- **Your token stays local.** `GITHUB_TOKEN` is read from the environment and
  sent only to `api.github.com`. It is never logged or included in tool output
  or error messages. A token with no scopes (public data only) is enough.
- **Input is validated.** Tool arguments are checked against Zod schemas, and
  owner and repository names must match GitHub's naming rules. Free text is
  sanitized so it cannot inject search qualifiers.
- **The supply chain is checked.** CodeQL scans each change, Dependabot keeps
  dependencies current, and npm releases are published with provenance from CI.
