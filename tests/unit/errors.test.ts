import { describe, expect, it } from 'vitest';
import { ToolError, toToolError } from '../../src/errors.js';

const http = (status: number, headers: Record<string, string> = {}) => ({ status, message: 'raw', response: { headers } });

describe('toToolError', () => {
  it('[ERR-001] maps 404 to NOT_FOUND with a hint about names and private access', () => {
    const error = toToolError(http(404));
    expect(error.code).toBe('NOT_FOUND');
    expect(error.hint).toMatch(/owner and repository name/);
    expect(error.hint).toMatch(/Private/);
  });

  it('[ERR-002] maps 401 to UNAUTHORIZED with a hint about GITHUB_TOKEN', () => {
    const error = toToolError(http(401));
    expect(error.code).toBe('UNAUTHORIZED');
    expect(error.hint).toMatch(/GITHUB_TOKEN/);
  });

  it('[ERR-003] maps exhausted 403 and 429 to RATE_LIMITED with the reset time', () => {
    const reset = Date.UTC(2026, 5, 15, 13, 0, 0) / 1000;
    const limited = toToolError(http(403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) }));
    expect(limited.code).toBe('RATE_LIMITED');
    expect(limited.message).toContain('2026-06-15T13:00:00.000Z');
    expect(limited.hint).toMatch(/GITHUB_TOKEN/);

    const tooMany = toToolError(http(429));
    expect(tooMany.code).toBe('RATE_LIMITED');
    expect(tooMany.message).toBe('GitHub API rate limit exceeded.');
  });

  it('[ERR-004] maps any other 403 to FORBIDDEN', () => {
    expect(toToolError(http(403, { 'x-ratelimit-remaining': '42' })).code).toBe('FORBIDDEN');
    expect(toToolError({ status: 403 }).code).toBe('FORBIDDEN');
  });

  it('[ERR-005] maps 422 to INVALID_INPUT', () => {
    expect(toToolError(http(422)).code).toBe('INVALID_INPUT');
  });

  it.each([500, 502, 418])('[ERR-006] maps HTTP %i to UPSTREAM_ERROR naming the status', status => {
    const error = toToolError(http(status));
    expect(error.code).toBe('UPSTREAM_ERROR');
    expect(error.message).toContain(String(status));
  });

  it.each([new Error('secret detail ghp_123'), 'a string', null, { status: 'nope' }])(
    '[ERR-007] maps non-HTTP value %j to a generic INTERNAL_ERROR',
    value => {
      const error = toToolError(value);
      expect(error.code).toBe('INTERNAL_ERROR');
      expect(error.message).not.toContain('secret');
    }
  );

  it('[ERR-008] passes ToolError through and omits a missing hint when serialized', () => {
    const original = new ToolError('INVALID_INPUT', 'bad');
    expect(toToolError(original)).toBe(original);
    expect(original.toJSON()).toEqual({ code: 'INVALID_INPUT', message: 'bad' });
    expect(new ToolError('NOT_FOUND', 'gone', 'look elsewhere').toJSON()).toEqual({
      code: 'NOT_FOUND',
      message: 'gone',
      hint: 'look elsewhere'
    });
  });
});
