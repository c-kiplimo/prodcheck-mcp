#!/usr/bin/env node
/**
 * prodcheck-mcp CLI entry point: reads configuration, wires dependencies and
 * serves MCP over stdio. All other modules are free of process-level effects.
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Cache } from './cache.js';
import { ConfigError, loadConfig } from './config.js';
import { GitHubClient } from './github/client.js';
import { createLogger } from './logger.js';
import { createServer } from './server.js';
import { tools } from './tools/index.js';
import { PACKAGE_NAME, VERSION } from './version.js';

const HELP = `${PACKAGE_NAME} ${VERSION}
MCP server for exploring GitHub: trending projects by topic, contribution
opportunities, and production-readiness scoring.

Usage: prodcheck-mcp [--help] [--version]

Runs on stdio. Configure it in your MCP client, for example:
  claude mcp add prodcheck -e GITHUB_TOKEN=<token> -- npx -y prodcheck-mcp

Environment:
  GITHUB_TOKEN        GitHub token (or GH_TOKEN). Optional, but without it
                      GitHub allows only 60 requests per hour.
  CACHE_TTL_SECONDS   Cache lifetime for GitHub responses (default 900, 0 = off)
  LOG_LEVEL           debug | info | warn | error | silent (default info)
`;

async function main(argv: string[]): Promise<void> {
  if (argv.includes('--help') || argv.includes('-h')) {
    process.stdout.write(HELP);
    return;
  }
  if (argv.includes('--version') || argv.includes('-v')) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }

  const config = loadConfig(process.env);
  const logger = createLogger(config.logLevel);
  if (!config.githubToken) {
    logger.warn('GITHUB_TOKEN is not set: GitHub limits unauthenticated use to 60 requests per hour.');
  }

  const cache = new Cache(config.cacheTtlSeconds);
  const github = new GitHubClient({ token: config.githubToken, cache, logger, userAgent: `${PACKAGE_NAME}/${VERSION}` });
  const server = createServer({ github, logger });

  let closing = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (closing) return;
    closing = true;
    logger.info(`Received ${signal}, shutting down`);
    await server.close();
    cache.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await server.connect(new StdioServerTransport());
  logger.info(`${PACKAGE_NAME} ${VERSION} ready on stdio with ${tools.length} tools`);
}

main(process.argv.slice(2)).catch((error: unknown) => {
  const message =
    error instanceof ConfigError ? error.message : error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.stderr.write(`[prodcheck-mcp] ERROR ${message}\n`);
  process.exit(1);
});
