/**
 * Octokit-backed implementation of the GitHubApi port.
 *
 * Responsibilities: map GitHub payloads to domain types, cache responses,
 * retry transient failures and respect rate limits. It holds no business logic.
 */

import { Octokit } from '@octokit/rest';
import { retry } from '@octokit/plugin-retry';
import { throttling } from '@octokit/plugin-throttling';
import type { Cache } from '../cache.js';
import type { Logger } from '../logger.js';
import { silentLogger } from '../logger.js';
import type {
  Commit,
  Contributor,
  DirEntry,
  GitHubApi,
  Issue,
  IssueSort,
  PullRequest,
  Release,
  Repository,
  RepoSort,
  SearchOptions
} from './types.js';

const ThrottledOctokit = Octokit.plugin(throttling, retry);

export interface GitHubClientOptions {
  token?: string;
  cache: Cache;
  logger?: Logger;
  userAgent?: string;
  /** Override fetch (used by tests). */
  fetch?: typeof fetch;
  /** Retries for transient failures (5xx). Default 2. */
  retries?: number;
  /** Wait and retry when rate limited for at most this many seconds. Default 30. */
  maxRateLimitWaitSeconds?: number;
  /** Pace requests the way GitHub asks clients to. Default true; tests turn it off. */
  throttle?: boolean;
}

// The subset of GitHub's repository payload this client reads.
interface RawRepository {
  owner: { login: string } | null;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  homepage?: string | null;
  language?: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  size: number;
  default_branch: string;
  created_at: string;
  updated_at: string;
  pushed_at: string | null;
  topics?: string[];
  license: { spdx_id?: string | null } | null;
  archived?: boolean;
  fork: boolean;
}

interface RawIssue {
  number: number;
  title: string;
  state: string;
  labels: Array<string | { name?: string | null }>;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  html_url: string;
  user: { login: string } | null;
  comments: number;
  assignees?: Array<{ login: string }> | null;
  repository_url: string;
  pull_request?: unknown;
}

const isBotLogin = (login: string, type?: string): boolean => type === 'Bot' || login.endsWith('[bot]');

export function mapRepository(raw: RawRepository): Repository {
  return {
    owner: raw.owner?.login ?? raw.full_name.split('/')[0],
    name: raw.name,
    fullName: raw.full_name,
    description: raw.description,
    url: raw.html_url,
    homepage: raw.homepage || null,
    language: raw.language ?? null,
    stars: raw.stargazers_count,
    forks: raw.forks_count,
    openIssues: raw.open_issues_count,
    sizeKb: raw.size,
    defaultBranch: raw.default_branch,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    pushedAt: raw.pushed_at ?? raw.updated_at,
    topics: raw.topics ?? [],
    // GitHub reports "NOASSERTION" when a license file exists but is not recognised.
    license: raw.license?.spdx_id || null,
    isArchived: raw.archived ?? false,
    isFork: raw.fork
  };
}

export function mapIssue(raw: RawIssue): Issue {
  return {
    number: raw.number,
    title: raw.title,
    state: raw.state === 'closed' ? 'closed' : 'open',
    labels: raw.labels.map(label => (typeof label === 'string' ? label : (label.name ?? ''))).filter(Boolean),
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    closedAt: raw.closed_at,
    url: raw.html_url,
    author: raw.user?.login ?? 'ghost',
    comments: raw.comments,
    assignees: raw.assignees?.map(a => a.login) ?? [],
    repository: raw.repository_url.replace(/^.*\/repos\//, '')
  };
}

/** Reads the page number of rel="last" from a GitHub Link header. */
export function parseLastPage(link: string | undefined): number | null {
  if (!link) return null;
  const match = /[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(link);
  return match ? Number(match[1]) : null;
}

export class GitHubClient implements GitHubApi {
  private readonly octokit: InstanceType<typeof ThrottledOctokit>;
  private readonly cache: Cache;

  constructor(options: GitHubClientOptions) {
    const logger = options.logger ?? silentLogger;
    const maxWait = options.maxRateLimitWaitSeconds ?? 30;
    this.cache = options.cache;
    this.octokit = new ThrottledOctokit({
      auth: options.token,
      userAgent: options.userAgent ?? 'prodcheck-mcp',
      request: options.fetch ? { fetch: options.fetch } : undefined,
      // Octokit logs every failed request, including expected 404s for optional files.
      // Failures surface as tool errors instead, so its own output only goes to debug.
      log: { debug: () => {}, info: () => {}, warn: msg => logger.debug(msg), error: msg => logger.debug(msg) },
      retry: { doNotRetry: [400, 401, 403, 404, 409, 422, 429], retries: options.retries ?? 2 },
      throttle: {
        enabled: options.throttle ?? true,
        onRateLimit: (retryAfter, requestOptions, _octokit, retryCount) => {
          logger.warn(`Rate limited on ${requestOptions.method} ${requestOptions.url}; retry in ${retryAfter}s`);
          return retryCount === 0 && retryAfter <= maxWait;
        },
        onSecondaryRateLimit: (retryAfter, requestOptions, _octokit, retryCount) => {
          logger.warn(`Secondary rate limit on ${requestOptions.method} ${requestOptions.url}`);
          return retryCount === 0 && retryAfter <= maxWait;
        }
      }
    });
  }

  getRepository(owner: string, repo: string): Promise<Repository> {
    return this.cache.getOrSet(`repo:${owner}/${repo}`.toLowerCase(), async () => {
      const { data } = await this.octokit.rest.repos.get({ owner, repo });
      return mapRepository(data);
    });
  }

  searchRepositories(query: string, { perPage, sort = 'stars' }: SearchOptions<RepoSort>): Promise<Repository[]> {
    return this.cache.getOrSet(`search-repos:${sort}:${perPage}:${query}`, async () => {
      const { data } = await this.octokit.rest.search.repos({ q: query, per_page: perPage, sort, order: 'desc' });
      return data.items.map(item => mapRepository(item as RawRepository));
    });
  }

  searchIssues(query: string, { perPage, sort = 'created' }: SearchOptions<IssueSort>): Promise<Issue[]> {
    return this.cache.getOrSet(`search-issues:${sort}:${perPage}:${query}`, async () => {
      const { data } = await this.octokit.rest.search.issuesAndPullRequests({
        q: query,
        per_page: perPage,
        sort,
        order: 'desc'
      });
      return data.items.filter(item => !item.pull_request).map(item => mapIssue(item as RawIssue));
    });
  }

  listDirectory(owner: string, repo: string, path: string): Promise<DirEntry[] | null> {
    return this.cache.getOrSet(`dir:${owner}/${repo}:${path}`.toLowerCase(), async () => {
      try {
        const { data } = await this.octokit.rest.repos.getContent({ owner, repo, path });
        if (!Array.isArray(data)) return null; // path is a file, not a directory
        return data.map(entry => ({ name: entry.name, path: entry.path, type: entry.type }));
      } catch (error) {
        if ((error as { status?: number }).status === 404) return null;
        throw error;
      }
    });
  }

  listCommits(owner: string, repo: string, perPage: number): Promise<Commit[]> {
    return this.cache.getOrSet(`commits:${owner}/${repo}:${perPage}`.toLowerCase(), async () => {
      try {
        const { data } = await this.octokit.rest.repos.listCommits({ owner, repo, per_page: perPage });
        return data.map(commit => ({
          sha: commit.sha,
          message: commit.commit.message.split('\n')[0],
          author: commit.author?.login ?? commit.commit.author?.name ?? 'unknown',
          date: commit.commit.committer?.date ?? commit.commit.author?.date ?? '',
          url: commit.html_url
        }));
      } catch (error) {
        // An empty repository answers 409 Conflict.
        if ((error as { status?: number }).status === 409) return [];
        throw error;
      }
    });
  }

  listIssues(owner: string, repo: string, state: 'open' | 'closed' | 'all', perPage: number): Promise<Issue[]> {
    return this.cache.getOrSet(`issues:${owner}/${repo}:${state}:${perPage}`.toLowerCase(), async () => {
      const { data } = await this.octokit.rest.issues.listForRepo({
        owner,
        repo,
        state,
        per_page: perPage,
        sort: 'updated',
        direction: 'desc'
      });
      // The issues endpoint also returns pull requests; drop them.
      return data.filter(item => !item.pull_request).map(item => mapIssue(item as RawIssue));
    });
  }

  listPullRequests(owner: string, repo: string, state: 'open' | 'closed' | 'all', perPage: number): Promise<PullRequest[]> {
    return this.cache.getOrSet(`pulls:${owner}/${repo}:${state}:${perPage}`.toLowerCase(), async () => {
      const { data } = await this.octokit.rest.pulls.list({
        owner,
        repo,
        state,
        per_page: perPage,
        sort: 'updated',
        direction: 'desc'
      });
      return data.map(pr => ({
        number: pr.number,
        title: pr.title,
        state: pr.state === 'closed' ? 'closed' : 'open',
        createdAt: pr.created_at,
        mergedAt: pr.merged_at,
        closedAt: pr.closed_at,
        url: pr.html_url,
        author: pr.user?.login ?? 'ghost',
        isBot: isBotLogin(pr.user?.login ?? '', pr.user?.type)
      }));
    });
  }

  listContributors(owner: string, repo: string, perPage: number): Promise<Contributor[]> {
    return this.cache.getOrSet(`contributors:${owner}/${repo}:${perPage}`.toLowerCase(), async () => {
      const { data } = await this.octokit.rest.repos.listContributors({ owner, repo, per_page: perPage });
      // An empty repository answers 204 with no body.
      if (!Array.isArray(data)) return [];
      return data.map(c => ({
        login: c.login ?? 'anonymous',
        contributions: c.contributions,
        profileUrl: c.html_url ?? '',
        isBot: isBotLogin(c.login ?? '', c.type)
      }));
    });
  }

  countContributors(owner: string, repo: string): Promise<number> {
    return this.cache.getOrSet(`contributor-count:${owner}/${repo}`.toLowerCase(), async () => {
      // With one result per page, the "last" page number equals the total.
      const response = await this.octokit.rest.repos.listContributors({ owner, repo, per_page: 1 });
      const lastPage = parseLastPage(response.headers.link);
      if (lastPage !== null) return lastPage;
      return Array.isArray(response.data) ? response.data.length : 0;
    });
  }

  getLatestRelease(owner: string, repo: string): Promise<Release | null> {
    return this.cache.getOrSet(`latest-release:${owner}/${repo}`.toLowerCase(), async () => {
      const { data } = await this.octokit.rest.repos.listReleases({ owner, repo, per_page: 5 });
      const release = data.find(r => !r.draft);
      if (!release) return null;
      return { tagName: release.tag_name, name: release.name, publishedAt: release.published_at, url: release.html_url };
    });
  }

  getFileText(owner: string, repo: string, path: string): Promise<string | null> {
    return this.cache.getOrSet(`file:${owner}/${repo}:${path}`.toLowerCase(), async () => {
      try {
        const { data } = await this.octokit.rest.repos.getContent({ owner, repo, path });
        if (Array.isArray(data) || data.type !== 'file' || !('content' in data) || data.size > 1_000_000) return null;
        return Buffer.from(data.content, 'base64').toString('utf8');
      } catch (error) {
        if ((error as { status?: number }).status === 404) return null;
        throw error;
      }
    });
  }
}
