# 000 · MCP server

The server exposes every tool over the Model Context Protocol. It owns the
response format, so individual tools return plain objects and throw errors.

## Requirements

- **SRV-001** The server registers exactly the nine tools in the registry, each with a title, a description and an input schema derived from its Zod definition.
- **SRV-002** Every tool is annotated read-only, non-destructive, idempotent and open-world, so clients can run it without asking for confirmation.
- **SRV-003** A successful call returns the result twice: as pretty-printed JSON text in `content`, and as `structuredContent`.
- **SRV-004** A failed call returns `isError: true` and a JSON body `{ "error": { "code", "message", "hint"? } }` using the codes in [002-errors](002-errors.md).
- **SRV-005** Arguments that fail the input schema are rejected before any GitHub request is made.
- **SRV-006** An unexpected exception returns `INTERNAL_ERROR` with a generic message; stack traces and internal details never reach the client.
- **SRV-007** The server reports the package name and the version from `package.json` during the MCP handshake.
- **SRV-008** Log output goes to stderr only, prefixed `[prodcheck-mcp] LEVEL`, and respects the configured level. Stdout carries the protocol.
- **SRV-009** `prodcheck-mcp --version` prints the version and `--help` prints usage, both without starting the server.
- **SRV-010** `server.json`, the MCP Registry listing, matches `package.json`: its `name` equals `mcpName`, its version and npm package version equal the package version, its identifier is the package name, and its description fits the registry's 100-character limit.
