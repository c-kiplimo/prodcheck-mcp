import { afterEach, describe, expect, it } from 'vitest';
import { Cache } from '../../src/cache.js';
import { GitHubClient, mapRepository, parseLastPage } from '../../src/github/client.js';
import { createLogger } from '../../src/logger.js';

interface Route {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

/** A fetch stand-in that answers by "METHOD /path?query" and records every request. */
function fakeFetch(routes: Record<string, Route | (() => Route)>) {
  const requests: Array<{ key: string; headers: Headers }> = [];
  const fetchImpl = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const key = `${init?.method ?? 'GET'} ${url.pathname}${url.search}`;
    requests.push({ key, headers: new Headers(init?.headers) });
    const entry = routes[key] ?? routes[`${init?.method ?? 'GET'} ${url.pathname}`];
    const route = typeof entry === 'function' ? entry() : (entry ?? { status: 404, body: { message: 'Not Found' } });
    const status = route.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(route.body ?? {}), {
      status,
      headers: { 'content-type': 'application/json', ...route.headers }
    });
  };
  return { fetch: fetchImpl, requests };
}

const rawRepo = {
  owner: { login: 'acme' },
  name: 'widget',
  full_name: 'acme/widget',
  description: 'A widget',
  html_url: 'https://github.com/acme/widget',
  homepage: '',
  language: 'TypeScript',
  stargazers_count: 10,
  forks_count: 2,
  open_issues_count: 3,
  size: 120,
  default_branch: 'main',
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
  pushed_at: '2026-01-01T00:00:00Z',
  topics: ['ui'],
  license: { spdx_id: 'MIT' },
  archived: false,
  fork: false
};

const rawIssue = (overrides: Record<string, unknown> = {}) => ({
  number: 1,
  title: 'Bug',
  state: 'open',
  labels: ['plain', { name: 'good first issue' }, { name: null }],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
  closed_at: null,
  html_url: 'https://github.com/acme/widget/issues/1',
  user: { login: 'alice' },
  comments: 2,
  assignees: [{ login: 'bob' }],
  repository_url: 'https://api.github.com/repos/acme/widget',
  ...overrides
});

const caches: Cache[] = [];
function client(routes: Record<string, Route | (() => Route)>, options: { ttl?: number; token?: string; log?: string[] } = {}) {
  const { fetch, requests } = fakeFetch(routes);
  const cache = new Cache(options.ttl ?? 60);
  caches.push(cache);
  const logger = options.log ? createLogger('info', line => options.log?.push(line)) : undefined;
  const github = new GitHubClient({
    token: options.token,
    cache,
    fetch,
    retries: 0,
    throttle: false,
    logger,
    userAgent: 'test-agent'
  });
  return { github, requests };
}
afterEach(() => caches.splice(0).forEach(c => c.close()));

describe('GitHubClient', () => {
  it('[GH-001] maps repository payloads and applies fallbacks', async () => {
    const { github } = client({ 'GET /repos/acme/widget': { body: rawRepo } });
    expect(await github.getRepository('acme', 'widget')).toEqual({
      owner: 'acme',
      name: 'widget',
      fullName: 'acme/widget',
      description: 'A widget',
      url: 'https://github.com/acme/widget',
      homepage: null,
      language: 'TypeScript',
      stars: 10,
      forks: 2,
      openIssues: 3,
      sizeKb: 120,
      defaultBranch: 'main',
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
      pushedAt: '2026-01-01T00:00:00Z',
      topics: ['ui'],
      license: 'MIT',
      isArchived: false,
      isFork: false
    });
    const sparse = mapRepository({
      ...rawRepo,
      owner: null,
      topics: undefined,
      license: null,
      pushed_at: null,
      language: undefined,
      archived: undefined
    });
    expect(sparse).toMatchObject({
      owner: 'acme',
      topics: [],
      license: null,
      pushedAt: '2026-01-02T00:00:00Z',
      language: null,
      isArchived: false
    });
  });

  it('[GH-002] reaches GitHub once for identical calls, every time with the cache off', async () => {
    const cached = client({ 'GET /repos/acme/widget': { body: rawRepo } });
    await cached.github.getRepository('acme', 'widget');
    await cached.github.getRepository('ACME', 'Widget');
    expect(cached.requests).toHaveLength(1);

    const uncached = client({ 'GET /repos/acme/widget': { body: rawRepo } }, { ttl: 0 });
    await uncached.github.getRepository('acme', 'widget');
    await uncached.github.getRepository('acme', 'widget');
    expect(uncached.requests).toHaveLength(2);
  });

  it('[GH-003] shares one request between concurrent identical calls', async () => {
    const { github, requests } = client({ 'GET /repos/acme/widget': { body: rawRepo } });
    await Promise.all([github.getRepository('acme', 'widget'), github.getRepository('acme', 'widget')]);
    expect(requests).toHaveLength(1);
  });

  it('[GH-004] retries GitHub after a failure instead of caching it', async () => {
    let calls = 0;
    const { github, requests } = client({
      'GET /repos/acme/widget': () => (++calls === 1 ? { status: 500, body: { message: 'boom' } } : { body: rawRepo })
    });
    await expect(github.getRepository('acme', 'widget')).rejects.toMatchObject({ status: 500 });
    await expect(github.getRepository('acme', 'widget')).resolves.toMatchObject({ fullName: 'acme/widget' });
    expect(requests).toHaveLength(2);
  });

  it('[GH-005] lists directories, and caches null for missing paths and files', async () => {
    const { github, requests } = client({
      'GET /repos/acme/widget/contents': {
        body: [
          { name: 'src', path: 'src', type: 'dir' },
          { name: 'a.md', path: 'a.md', type: 'file' }
        ]
      },
      'GET /repos/acme/widget/contents/README.md': { body: { type: 'file', name: 'README.md', content: '' } }
    });
    expect(await github.listDirectory('acme', 'widget', '')).toEqual([
      { name: 'src', path: 'src', type: 'dir' },
      { name: 'a.md', path: 'a.md', type: 'file' }
    ]);
    expect(await github.listDirectory('acme', 'widget', '.github')).toBeNull();
    expect(await github.listDirectory('acme', 'widget', '.github')).toBeNull();
    expect(await github.listDirectory('acme', 'widget', 'README.md')).toBeNull();
    expect(requests.filter(r => r.key.includes('.github'))).toHaveLength(1);
  });

  it('[GH-005] rethrows errors other than 404', async () => {
    const { github } = client({ 'GET /repos/acme/widget/contents/x': { status: 500 } });
    await expect(github.listDirectory('acme', 'widget', 'x')).rejects.toMatchObject({ status: 500 });
  });

  it('[GH-006] drops pull requests from issue results and records the repository', async () => {
    const { github } = client({
      'GET /repos/acme/widget/issues': { body: [rawIssue(), rawIssue({ number: 2, pull_request: {} })] },
      'GET /search/issues': {
        body: {
          total_count: 2,
          items: [rawIssue({ state: 'closed', user: null, assignees: null }), rawIssue({ pull_request: {} })]
        }
      }
    });
    const [issue] = await github.listIssues('acme', 'widget', 'open', 100);
    expect(await github.listIssues('acme', 'widget', 'open', 100)).toHaveLength(1);
    expect(issue).toMatchObject({
      number: 1,
      labels: ['plain', 'good first issue'],
      repository: 'acme/widget',
      assignees: ['bob'],
      author: 'alice'
    });
    const found = await github.searchIssues('is:issue', { perPage: 10 });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ state: 'closed', author: 'ghost', assignees: [] });
  });

  it('[GH-007] counts contributors from the Link header in one request', async () => {
    const { github, requests } = client({
      'GET /repos/acme/widget/contributors': {
        body: [{ login: 'a', contributions: 1, type: 'User' }],
        headers: {
          link: '<https://api.github.com/repositories/1/contributors?per_page=1&page=2>; rel="next", <https://api.github.com/repositories/1/contributors?per_page=1&page=431>; rel="last"'
        }
      },
      'GET /repos/acme/solo/contributors': { body: [{ login: 'a', contributions: 1, type: 'User' }] },
      'GET /repos/acme/empty/contributors': { status: 204 }
    });
    expect(await github.countContributors('acme', 'widget')).toBe(431);
    expect(requests).toHaveLength(1);
    expect(await github.countContributors('acme', 'solo')).toBe(1);
    expect(await github.countContributors('acme', 'empty')).toBe(0);
    expect(parseLastPage(undefined)).toBeNull();
    expect(parseLastPage('<https://x?page=2>; rel="next"')).toBeNull();
  });

  it('[GH-008] flags bot pull requests and contributors', async () => {
    const pr = (login: string, type: string) => ({
      number: 1,
      title: 't',
      state: 'closed',
      created_at: 'c',
      merged_at: null,
      closed_at: 'd',
      html_url: 'u',
      user: { login, type }
    });
    const { github } = client({
      'GET /repos/acme/widget/pulls': {
        body: [
          pr('dependabot[bot]', 'Bot'),
          pr('renovate[bot]', 'User'),
          pr('alice', 'User'),
          { ...pr('x', 'User'), state: 'open', user: null }
        ]
      },
      'GET /repos/acme/widget/contributors': {
        body: [
          { login: 'github-actions[bot]', contributions: 5, type: 'Bot' },
          { contributions: 2, type: 'Anonymous' }
        ]
      },
      'GET /repos/acme/empty/contributors': { status: 204 }
    });
    const pulls = await github.listPullRequests('acme', 'widget', 'closed', 50);
    expect(pulls.map(p => p.isBot)).toEqual([true, true, false, false]);
    expect(pulls[3]).toMatchObject({ author: 'ghost', state: 'open' });
    const contributors = await github.listContributors('acme', 'widget', 10);
    expect(contributors).toEqual([
      { login: 'github-actions[bot]', contributions: 5, profileUrl: '', isBot: true },
      { login: 'anonymous', contributions: 2, profileUrl: '', isBot: false }
    ]);
    expect(await github.listContributors('acme', 'empty', 10)).toEqual([]);
  });

  it('[GH-009] returns no commits for an empty repository and maps commit fields', async () => {
    const { github } = client({
      'GET /repos/acme/empty/commits': { status: 409, body: { message: 'Git Repository is empty.' } },
      'GET /repos/acme/broken/commits': { status: 500 },
      'GET /repos/acme/widget/commits': {
        body: [
          {
            sha: 'a1',
            html_url: 'u1',
            author: { login: 'alice' },
            commit: { message: 'feat: x\n\nbody', author: { name: 'Alice', date: 'd1' }, committer: { date: 'd2' } }
          },
          {
            sha: 'b2',
            html_url: 'u2',
            author: null,
            commit: { message: 'fix', author: { name: 'Bob', date: 'd3' }, committer: null }
          },
          { sha: 'c3', html_url: 'u3', author: null, commit: { message: 'chore', author: null, committer: null } }
        ]
      }
    });
    expect(await github.listCommits('acme', 'empty', 30)).toEqual([]);
    await expect(github.listCommits('acme', 'broken', 30)).rejects.toMatchObject({ status: 500 });
    expect(await github.listCommits('acme', 'widget', 30)).toEqual([
      { sha: 'a1', message: 'feat: x', author: 'alice', date: 'd2', url: 'u1' },
      { sha: 'b2', message: 'fix', author: 'Bob', date: 'd3', url: 'u2' },
      { sha: 'c3', message: 'chore', author: 'unknown', date: '', url: 'u3' }
    ]);
  });

  it('[GH-010] decodes file text and returns null for missing, directory and oversized paths', async () => {
    const encoded = Buffer.from('{"name":"widget"}').toString('base64');
    const { github } = client({
      'GET /repos/acme/widget/contents/package.json': { body: { type: 'file', size: 17, content: encoded } },
      'GET /repos/acme/widget/contents/big.json': { body: { type: 'file', size: 2_000_000, content: '' } },
      'GET /repos/acme/widget/contents/src': { body: [] },
      'GET /repos/acme/widget/contents/link': { body: { type: 'symlink', size: 1, target: 'x' } },
      'GET /repos/acme/widget/contents/boom': { status: 500 }
    });
    expect(await github.getFileText('acme', 'widget', 'package.json')).toBe('{"name":"widget"}');
    expect(await github.getFileText('acme', 'widget', 'big.json')).toBeNull();
    expect(await github.getFileText('acme', 'widget', 'src')).toBeNull();
    expect(await github.getFileText('acme', 'widget', 'link')).toBeNull();
    expect(await github.getFileText('acme', 'widget', 'missing')).toBeNull();
    await expect(github.getFileText('acme', 'widget', 'boom')).rejects.toMatchObject({ status: 500 });
  });

  it('[GH-011] returns the newest non-draft release or null', async () => {
    const { github } = client({
      'GET /repos/acme/widget/releases': {
        body: [
          { draft: true, tag_name: 'v3', name: 'draft', published_at: null, html_url: 'u3' },
          { draft: false, tag_name: 'v2', name: 'Two', published_at: 'p2', html_url: 'u2' }
        ]
      },
      'GET /repos/acme/none/releases': { body: [] }
    });
    expect(await github.getLatestRelease('acme', 'widget')).toEqual({ tagName: 'v2', name: 'Two', publishedAt: 'p2', url: 'u2' });
    expect(await github.getLatestRelease('acme', 'none')).toBeNull();
  });

  it('[GH-012] sends the token and user agent, and keeps expected 404s out of the log', async () => {
    const log: string[] = [];
    const { github, requests } = client({ 'GET /repos/acme/widget': { body: rawRepo } }, { token: 'ghp_test', log });
    await github.getRepository('acme', 'widget');
    await github.listDirectory('acme', 'widget', '.github');
    expect(requests[0].headers.get('authorization')).toBe('token ghp_test');
    expect(requests[0].headers.get('user-agent')).toContain('test-agent');
    expect(log).toEqual([]);
  });

  it('searches repositories with the requested sort and page size', async () => {
    const { github, requests } = client({
      'GET /search/repositories': { body: { total_count: 1, items: [rawRepo] } },
      'GET /search/issues': { body: { total_count: 0, items: [] } }
    });
    const results = await github.searchRepositories('topic:ui', { perPage: 5, sort: 'updated' });
    expect(results.map(r => r.fullName)).toEqual(['acme/widget']);
    expect(requests[0].key).toContain('sort=updated');
    expect(requests[0].key).toContain('per_page=5');
    await github.searchRepositories('topic:ui', { perPage: 5 });
    await github.searchIssues('x', { perPage: 5, sort: 'comments' });
    expect(requests.map(r => r.key.match(/sort=(\w+)/)?.[1])).toEqual(['updated', 'stars', 'comments']);
  });
});
