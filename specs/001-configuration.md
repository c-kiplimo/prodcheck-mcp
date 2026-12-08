# 001 · Configuration

Configuration comes only from environment variables, which is how MCP clients
pass settings to a stdio server.

| Variable            | Default | Meaning                                                      |
| ------------------- | ------- | ------------------------------------------------------------ |
| `GITHUB_TOKEN`      | unset   | GitHub token. `GH_TOKEN` is accepted as a fallback.          |
| `CACHE_TTL_SECONDS` | `900`   | Lifetime of cached GitHub responses. `0` disables the cache. |
| `LOG_LEVEL`         | `info`  | `debug`, `info`, `warn`, `error` or `silent`.                |

## Requirements

- **CFG-001** A token is optional. When both are set, `GITHUB_TOKEN` wins over `GH_TOKEN`. Without a token the server still starts and logs a warning about the 60 requests per hour limit.
- **CFG-002** Empty or whitespace-only values are treated as unset, because MCP clients often pass blank fields.
- **CFG-003** `CACHE_TTL_SECONDS` must be an integer from 0 to 86400. Anything else stops startup with a `ConfigError` naming the variable.
- **CFG-004** `LOG_LEVEL` must be one of the listed levels. Anything else stops startup with a `ConfigError` naming the variable.
