# 002 · Errors

Every failure maps to one stable code, a plain-language message and, where it
helps, a hint saying what to do next. Messages never contain credentials.

| Code             | When                                                   |
| ---------------- | ------------------------------------------------------ |
| `NOT_FOUND`      | GitHub answered 404                                    |
| `UNAUTHORIZED`   | GitHub answered 401                                    |
| `RATE_LIMITED`   | GitHub answered 429, or 403 with no requests remaining |
| `FORBIDDEN`      | Any other 403                                          |
| `INVALID_INPUT`  | GitHub answered 422, or a tool rejected its arguments  |
| `UPSTREAM_ERROR` | Any other HTTP status                                  |
| `INTERNAL_ERROR` | Anything that is not an HTTP error                     |

## Requirements

- **ERR-001** A 404 maps to `NOT_FOUND`, with a hint to check the owner and name and that private repositories need access.
- **ERR-002** A 401 maps to `UNAUTHORIZED`, with a hint to check `GITHUB_TOKEN`.
- **ERR-003** A 429, or a 403 whose `x-ratelimit-remaining` header is `0`, maps to `RATE_LIMITED`. The message includes the reset time in ISO 8601 when GitHub sends `x-ratelimit-reset`.
- **ERR-004** Any other 403 maps to `FORBIDDEN`.
- **ERR-005** A 422 maps to `INVALID_INPUT`.
- **ERR-006** Any other HTTP status maps to `UPSTREAM_ERROR`, naming the status.
- **ERR-007** A value that is not an HTTP error maps to `INTERNAL_ERROR` with a generic message that does not repeat the original error text.
- **ERR-008** A `ToolError` thrown by a tool passes through unchanged, and serializes without a `hint` key when it has no hint.
