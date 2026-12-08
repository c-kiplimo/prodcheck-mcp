/**
 * Runs the built CLI (dist/index.js) as a child process, the way an MCP host
 * launches it. `npm test` builds first; run `npm run build` before running
 * this file on its own.
 */

import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { beforeAll, describe, expect, it } from 'vitest';

const run = promisify(execFile);
const cli = fileURLToPath(new URL('../../dist/index.js', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
// A minimal environment: no token, so the tests also cover unauthenticated startup. No tool is called, so no network is used.
const env = { PATH: process.env.PATH ?? '', SystemRoot: process.env.SystemRoot ?? '', LOG_LEVEL: 'info' };

beforeAll(() => {
  if (!existsSync(cli)) throw new Error('dist/index.js is missing: run "npm run build" first');
});

describe('prodcheck-mcp CLI', () => {
  it('[SRV-009] prints the version and exits', async () => {
    const { stdout } = await run(process.execPath, [cli, '--version'], { env });
    expect(stdout.trim()).toBe(pkg.version);
  });

  it('[SRV-009] prints usage and exits', async () => {
    const { stdout } = await run(process.execPath, [cli, '--help'], { env });
    expect(stdout).toContain('Usage: prodcheck-mcp');
    expect(stdout).toContain('GITHUB_TOKEN');
  });

  it('[CFG-003] refuses to start with invalid configuration', async () => {
    const failure = await run(process.execPath, [cli], { env: { ...env, CACHE_TTL_SECONDS: 'forever' } }).catch(
      error => error as { code: number; stderr: string }
    );
    expect(failure).toMatchObject({ code: 1 });
    expect((failure as { stderr: string }).stderr).toContain('CACHE_TTL_SECONDS');
  });

  it('[CFG-001] [SRV-008] serves MCP over stdio without a token, logging only to stderr', async () => {
    const transport = new StdioClientTransport({ command: process.execPath, args: [cli], env, stderr: 'pipe' });
    const stderr: string[] = [];
    transport.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk.toString()));
    const client = new Client({ name: 'cli-test', version: '1.0.0' });
    await client.connect(transport);
    try {
      const { tools } = await client.listTools();
      expect(tools).toHaveLength(9);
      expect(client.getServerVersion()?.version).toBe(pkg.version);
    } finally {
      await client.close();
    }
    const log = stderr.join('');
    expect(log).toContain('GITHUB_TOKEN is not set');
    expect(log).toMatch(/ready on stdio with 9 tools/);
  });
});
