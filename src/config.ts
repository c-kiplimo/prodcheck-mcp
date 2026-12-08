/**
 * Reads and validates configuration from environment variables.
 */

import { z } from 'zod';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

export interface Config {
  githubToken: string | undefined;
  cacheTtlSeconds: number;
  logLevel: LogLevel;
}

const EnvSchema = z.object({
  GITHUB_TOKEN: z.string().trim().optional(),
  GH_TOKEN: z.string().trim().optional(),
  CACHE_TTL_SECONDS: z.coerce.number().int().min(0).max(86_400).default(900),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info')
});

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export function loadConfig(env: Record<string, string | undefined>): Config {
  // Treat blank values as unset: MCP clients often pass empty fields.
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== undefined && value.trim() !== ''));
  const parsed = EnvSchema.safeParse(cleaned);
  if (!parsed.success) {
    const details = parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new ConfigError(`Invalid configuration: ${details}`);
  }

  return {
    githubToken: parsed.data.GITHUB_TOKEN || parsed.data.GH_TOKEN || undefined,
    cacheTtlSeconds: parsed.data.CACHE_TTL_SECONDS,
    logLevel: parsed.data.LOG_LEVEL
  };
}
