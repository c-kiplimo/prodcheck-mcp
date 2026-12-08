import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));

describe('MCP Registry metadata', () => {
  it('[SRV-010] server.json matches package.json', () => {
    const pkg = read('package.json');
    const server = read('server.json');
    expect(server.name).toBe(pkg.mcpName);
    expect(server.version).toBe(pkg.version);
    expect(server.packages).toHaveLength(1);
    expect(server.packages[0]).toMatchObject({
      registryType: 'npm',
      identifier: pkg.name,
      version: pkg.version,
      transport: { type: 'stdio' }
    });
    expect(server.description.length).toBeLessThanOrEqual(100);
    expect(server.repository.url).toBe('https://github.com/c-kiplimo/prodcheck-mcp');
  });
});
