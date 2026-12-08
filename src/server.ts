/**
 * Builds the MCP server: registers every tool and turns tool results and
 * failures into MCP responses. Has no I/O of its own, so tests can connect
 * it to an in-memory transport.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { toToolError } from './errors.js';
import type { GitHubApi } from './github/types.js';
import type { Logger } from './logger.js';
import { silentLogger } from './logger.js';
import type { ToolDefinition } from './tools/index.js';
import { tools as defaultTools } from './tools/index.js';
import { VERSION } from './version.js';

export interface ServerDependencies {
  github: GitHubApi;
  logger?: Logger;
  now?: () => Date;
  tools?: ToolDefinition[];
}

export function createServer({
  github,
  logger = silentLogger,
  now = () => new Date(),
  tools = defaultTools
}: ServerDependencies): McpServer {
  const server = new McpServer(
    { name: 'prodcheck-mcp', version: VERSION },
    {
      instructions:
        'Tools for exploring GitHub: discover trending and similar projects by topic, find projects and issues to contribute to, ' +
        'and score repositories for production readiness, contributor friendliness and learning value. All tools are read-only.'
    }
  );

  for (const tool of tools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: { title: tool.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
      },
      async (input: Record<string, unknown>): Promise<CallToolResult> => {
        const started = Date.now();
        try {
          const result = await tool.handler(input, { github, now });
          logger.debug(`${tool.name} succeeded in ${Date.now() - started}ms`);
          return {
            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
            structuredContent: result as Record<string, unknown>
          };
        } catch (error) {
          const toolError = toToolError(error);
          const detail = toolError.code === 'INTERNAL_ERROR' && error instanceof Error ? `: ${error.stack ?? error.message}` : '';
          logger.warn(`${tool.name} failed with ${toolError.code} in ${Date.now() - started}ms${detail}`);
          return {
            content: [{ type: 'text', text: JSON.stringify({ error: toolError.toJSON() }, null, 2) }],
            isError: true
          };
        }
      }
    );
  }

  return server;
}
