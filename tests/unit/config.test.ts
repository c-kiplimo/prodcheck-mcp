import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../../src/config.js';

describe('loadConfig', () => {
  it('[CFG-001] works without a token and applies defaults', () => {
    expect(loadConfig({})).toEqual({ githubToken: undefined, cacheTtlSeconds: 900, logLevel: 'info' });
  });

  it('[CFG-001] prefers GITHUB_TOKEN over GH_TOKEN and falls back to GH_TOKEN', () => {
    expect(loadConfig({ GITHUB_TOKEN: 'primary', GH_TOKEN: 'fallback' }).githubToken).toBe('primary');
    expect(loadConfig({ GH_TOKEN: 'fallback' }).githubToken).toBe('fallback');
  });

  it('[CFG-002] treats empty and whitespace-only values as unset', () => {
    expect(loadConfig({ GITHUB_TOKEN: '', GH_TOKEN: '  ', CACHE_TTL_SECONDS: ' ', LOG_LEVEL: '' })).toEqual({
      githubToken: undefined,
      cacheTtlSeconds: 900,
      logLevel: 'info'
    });
    expect(loadConfig({ GITHUB_TOKEN: '  tok  ' }).githubToken).toBe('tok');
  });

  it('[CFG-003] accepts a cache TTL from 0 to 86400', () => {
    expect(loadConfig({ CACHE_TTL_SECONDS: '0' }).cacheTtlSeconds).toBe(0);
    expect(loadConfig({ CACHE_TTL_SECONDS: '86400' }).cacheTtlSeconds).toBe(86_400);
  });

  it.each(['-1', '86401', '1.5', 'soon'])('[CFG-003] rejects CACHE_TTL_SECONDS=%j', value => {
    expect(() => loadConfig({ CACHE_TTL_SECONDS: value })).toThrow(ConfigError);
    expect(() => loadConfig({ CACHE_TTL_SECONDS: value })).toThrow(/CACHE_TTL_SECONDS/);
  });

  it('[CFG-004] accepts every log level and rejects others', () => {
    for (const level of ['debug', 'info', 'warn', 'error', 'silent']) {
      expect(loadConfig({ LOG_LEVEL: level }).logLevel).toBe(level);
    }
    expect(() => loadConfig({ LOG_LEVEL: 'verbose' })).toThrow(/LOG_LEVEL/);
  });
});
