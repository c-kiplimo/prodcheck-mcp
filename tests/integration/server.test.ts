/**
 * End-to-end tests through the real MCP protocol: an SDK client talks to the
 * server over an in-memory transport, exactly as Claude or another host would.
 */

import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createLogger } from '../../src/logger.js';
import { createServer } from '../../src/server.js';
import { tools } from '../../src/tools/index.js';
import { defineTool } from '../../src/tools/shared.js';
import { FakeGitHub, HttpError } from '../helpers/fake-github.js';
import { NOW, commitDaysAgo, dir } from '../helpers/fixtures.js';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
const open: Client[] = [];

async function connect(github = new FakeGitHub(), extra: Partial<Parameters<typeof createServer>[0]> = {}) {
  const server = createServer({ github, now: () => NOW, ...extra });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  open.push(client);
  return { client, github };
}
afterEach(async () => {
  await Promise.all(open.splice(0).map(c => c.close()));
});

const text = (result: Awaited<ReturnType<Client['callTool']>>) => JSON.parse((result.content as Array<{ text: string }>)[0].text);

describe('MCP server', () => {
  it('[SRV-001] lists the nine registered tools with titles, descriptions and JSON schemas', async () => {
    const { client } = await connect();
    const listed = (await client.listTools()).tools;
    expect(listed.map(t => t.name).sort()).toEqual([
      'analyze_contributor_friendliness',
      'check_production_readiness',
      'compare_repositories',
      'find_good_first_issues',
      'find_projects_to_contribute_to',
      'find_similar_projects',
      'find_trending_projects',
      'get_contribution_insights',
      'get_project_learning_path'
    ]);
    expect(tools).toHaveLength(9);
    for (const tool of listed) {
      expect(tool.title).toBeTruthy();
      expect(tool.description?.length).toBeGreaterThan(40);
      expect(tool.inputSchema.type).toBe('object');
    }
    const trending = listed.find(t => t.name === 'find_trending_projects');
    expect(trending?.inputSchema.properties).toHaveProperty('topics');
    const production = listed.find(t => t.name === 'check_production_readiness');
    expect(production?.inputSchema.required).toEqual(['owner', 'repo']);
  });

  it('[SRV-002] marks every tool read-only, non-destructive, idempotent and open-world', async () => {
    const { client } = await connect();
    for (const tool of (await client.listTools()).tools) {
      expect(tool.annotations).toMatchObject({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true
      });
    }
  });

  it('[SRV-003] returns results as JSON text and structured content', async () => {
    const github = new FakeGitHub();
    github.addRepo({ dirs: { '': dir('', 'README.md') }, commits: [commitDaysAgo(1)] });
    const { client } = await connect(github);
    const result = await client.callTool({ name: 'get_project_learning_path', arguments: { owner: 'acme', repo: 'widget' } });
    expect(result.isError).toBeFalsy();
    expect(text(result)).toEqual(result.structuredContent);
    expect((result.content as Array<{ text: string }>)[0].text).toContain('\n  "repository": "acme/widget"');
  });

  it('[SRV-004] returns failures as isError with a structured error body', async () => {
    const { client } = await connect();
    const result = await client.callTool({ name: 'check_production_readiness', arguments: { owner: 'ghost', repo: 'none' } });
    expect(result.isError).toBe(true);
    expect(text(result)).toEqual({
      error: { code: 'NOT_FOUND', message: expect.any(String), hint: expect.stringMatching(/owner and repository name/) }
    });
  });

  it('[SRV-004] reports rate limiting with its own code', async () => {
    const github = new FakeGitHub();
    github.getRepository = async () => {
      throw new HttpError(403, { headers: { 'x-ratelimit-remaining': '0' } });
    };
    const { client } = await connect(github);
    const result = await client.callTool({ name: 'check_production_readiness', arguments: { owner: 'acme', repo: 'widget' } });
    expect(text(result).error.code).toBe('RATE_LIMITED');
  });

  it('[SRV-005] rejects invalid arguments without calling GitHub', async () => {
    const { client, github } = await connect();
    const outcome = await client
      .callTool({ name: 'find_trending_projects', arguments: { limit: 500 } })
      .then(result => ({ isError: result.isError, text: (result.content as Array<{ text: string }>)[0].text }))
      .catch((error: Error) => ({ isError: true, text: error.message }));
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toMatch(/limit/);
    const badRepo = await client
      .callTool({ name: 'check_production_readiness', arguments: { owner: 'x', repo: '../../etc' } })
      .catch((error: Error) => ({ isError: true, message: error.message }));
    expect(badRepo.isError).toBe(true);
    expect(github.calls).toEqual([]);
  });

  it('[SRV-006] hides internal details of unexpected errors from the client but logs them', async () => {
    const lines: string[] = [];
    const exploding = defineTool({
      name: 'explode',
      title: 'Explode',
      description: 'Always throws an unexpected error, for testing.',
      inputSchema: { value: z.string().optional() },
      handler: async () => {
        throw new TypeError('secret internal detail at /home/me/project');
      }
    });
    const { client } = await connect(new FakeGitHub(), {
      tools: [exploding] as never,
      logger: createLogger('debug', line => lines.push(line))
    });
    const result = await client.callTool({ name: 'explode', arguments: {} });
    expect(result.isError).toBe(true);
    expect(text(result)).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred while running the tool.' }
    });
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(lines.join('')).toContain('explode failed with INTERNAL_ERROR');
    expect(lines.join('')).toContain('secret internal detail');
  });

  it('[SRV-007] identifies itself with the package name and version', async () => {
    const { client } = await connect();
    expect(client.getServerVersion()).toEqual({ name: 'prodcheck-mcp', version: pkg.version });
    expect(client.getInstructions()).toMatch(/read-only/);
  });

  it('[SRV-008] logs successful calls at debug level only', async () => {
    const lines: string[] = [];
    const github = new FakeGitHub();
    const { client } = await connect(github, { logger: createLogger('debug', line => lines.push(line)) });
    await client.callTool({ name: 'find_trending_projects', arguments: {} });
    expect(lines).toEqual([expect.stringMatching(/^\[prodcheck-mcp\] DEBUG find_trending_projects succeeded in \d+ms\n$/)]);
  });
});
