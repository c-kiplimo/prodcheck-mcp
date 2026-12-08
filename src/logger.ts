/**
 * Minimal leveled logger. It writes only to stderr: on the stdio transport,
 * stdout carries the MCP protocol and must never receive log output.
 */

import type { LogLevel } from './config.js';

export interface Logger {
  debug(message: string): void;
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

export function createLogger(level: LogLevel, write: (line: string) => void = line => process.stderr.write(line)): Logger {
  const log = (messageLevel: Exclude<LogLevel, 'silent'>, message: string): void => {
    if (ORDER[messageLevel] < ORDER[level]) return;
    write(`[prodcheck-mcp] ${messageLevel.toUpperCase()} ${message}\n`);
  };
  return {
    debug: message => log('debug', message),
    info: message => log('info', message),
    warn: message => log('warn', message),
    error: message => log('error', message)
  };
}

export const silentLogger: Logger = createLogger('silent');
