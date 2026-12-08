/**
 * Maps failures (GitHub HTTP errors, validation errors, bugs) to a small set of
 * stable, user-facing error codes. Messages never include credentials.
 */

export type ErrorCode =
  'NOT_FOUND' | 'UNAUTHORIZED' | 'RATE_LIMITED' | 'FORBIDDEN' | 'INVALID_INPUT' | 'UPSTREAM_ERROR' | 'INTERNAL_ERROR';

export class ToolError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly hint?: string
  ) {
    super(message);
    this.name = 'ToolError';
  }

  toJSON(): { code: ErrorCode; message: string; hint?: string } {
    return this.hint ? { code: this.code, message: this.message, hint: this.hint } : { code: this.code, message: this.message };
  }
}

interface HttpLikeError {
  status: number;
  message?: string;
  response?: { headers?: Record<string, string | number | undefined> };
}

function isHttpLikeError(error: unknown): error is HttpLikeError {
  return typeof error === 'object' && error !== null && typeof (error as HttpLikeError).status === 'number';
}

function header(error: HttpLikeError, name: string): string | undefined {
  const value = error.response?.headers?.[name];
  return value === undefined ? undefined : String(value);
}

/** Converts any thrown value into a ToolError. */
export function toToolError(error: unknown): ToolError {
  if (error instanceof ToolError) return error;

  if (isHttpLikeError(error)) {
    const { status } = error;
    const remaining = header(error, 'x-ratelimit-remaining');

    if (status === 404) {
      return new ToolError(
        'NOT_FOUND',
        'The repository or resource was not found.',
        'Check the owner and repository name. Private repositories need a token with access to them.'
      );
    }
    if (status === 401) {
      return new ToolError(
        'UNAUTHORIZED',
        'GitHub rejected the token.',
        'Check that GITHUB_TOKEN is set to a valid, unexpired token.'
      );
    }
    if (status === 429 || (status === 403 && remaining === '0')) {
      const reset = Number(header(error, 'x-ratelimit-reset'));
      const resetAt = Number.isFinite(reset) && reset > 0 ? new Date(reset * 1000).toISOString() : undefined;
      return new ToolError(
        'RATE_LIMITED',
        resetAt ? `GitHub API rate limit exceeded. It resets at ${resetAt}.` : 'GitHub API rate limit exceeded.',
        'Set GITHUB_TOKEN to raise the limit from 60 to 5,000 requests per hour, or try again later.'
      );
    }
    if (status === 403) {
      return new ToolError(
        'FORBIDDEN',
        'GitHub refused the request.',
        'The token may lack access, or GitHub may be applying a secondary rate limit. Try again shortly.'
      );
    }
    if (status === 422) {
      return new ToolError(
        'INVALID_INPUT',
        'GitHub could not process the search query.',
        'Simplify the filters, or check that the named repositories, users and topics exist.'
      );
    }
    return new ToolError('UPSTREAM_ERROR', `GitHub returned HTTP ${status}.`, 'GitHub may be having problems. Try again later.');
  }

  return new ToolError('INTERNAL_ERROR', 'An unexpected error occurred while running the tool.');
}
