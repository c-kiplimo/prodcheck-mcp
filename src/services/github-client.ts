/**
 * GitHub API Client with rate limiting and caching
 * Wraps Octokit with additional features
 */

import { Octokit } from '@octokit/rest';
import { throttling } from '@octokit/plugin-throttling';
import { retry } from '@octokit/plugin-retry';
import { Repository, Contributor, Issue, PullRequest, Commit, RateLimitInfo } from '../types.js';
import { CacheService } from './cache-service.js';

const OctokitWithPlugins = Octokit.plugin(throttling, retry);

export class GitHubClient {
  private octokit: Octokit;
  private cache: CacheService;

  constructor(token: string, cache: CacheService) {
    this.cache = cache;

    this.octokit = new OctokitWithPlugins({
      auth: token,
      throttle: {
        onRateLimit: (retryAfter: number, options: any) => {
          console.warn(
            `Rate limit hit for ${options.method} ${options.url}. Retrying after ${retryAfter} seconds.`
          );
          return retryAfter < 60; // Retry if wait is less than 60 seconds
        },
        onSecondaryRateLimit: (_retryAfter: number, options: any) => {
          console.warn(`Secondary rate limit hit for ${options.method} ${options.url}`);
          return true;
        }
      },
      retry: {
        doNotRetry: [400, 401, 403, 404, 422]
      }
    });
  }

  /**
   * Get repository information
   */
  async getRepository(owner: string, repo: string): Promise<Repository> {
    const cacheKey = CacheService.repoKey(owner, repo);
    const cached = this.cache.get<Repository>(cacheKey);
    if (cached) return cached;

    const { data } = await this.octokit.repos.get({ owner, repo });

    const repository: Repository = {
      owner: data.owner.login,
      name: data.name,
      fullName: data.full_name,
      description: data.description,
      url: data.html_url,
      language: data.language,
      stars: data.stargazers_count,
      forks: data.forks_count,
      openIssues: data.open_issues_count,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
      pushedAt: data.pushed_at,
      topics: data.topics || [],
      license: data.license?.spdx_id || null,
      isArchived: data.archived,
      isPrivate: data.private
    };

    this.cache.set(cacheKey, repository, 1800); // 30 minutes
    return repository;
  }

  /**
   * Search repositories
   */
  async searchRepositories(query: string, perPage: number = 10): Promise<Repository[]> {
    const cacheKey = `search:repos:${query}:${perPage}`;
    const cached = this.cache.get<Repository[]>(cacheKey);
    if (cached) return cached;

    const { data } = await this.octokit.search.repos({
      q: query,
      per_page: perPage,
      sort: 'stars',
      order: 'desc'
    });

    const repositories: Repository[] = data.items.map(item => ({
      owner: item.owner?.login || 'unknown',
      name: item.name,
      fullName: item.full_name,
      description: item.description,
      url: item.html_url,
      language: item.language,
      stars: item.stargazers_count,
      forks: item.forks_count,
      openIssues: item.open_issues_count,
      createdAt: item.created_at,
      updatedAt: item.updated_at,
      pushedAt: item.pushed_at,
      topics: item.topics || [],
      license: item.license?.spdx_id || null,
      isArchived: item.archived,
      isPrivate: item.private
    }));

    this.cache.set(cacheKey, repositories, 1800);
    return repositories;
  }

  /**
   * Get repository contributors
   */
  async getContributors(owner: string, repo: string, perPage: number = 100): Promise<Contributor[]> {
    const cacheKey = CacheService.repoKey(owner, repo, 'contributors');
    const cached = this.cache.get<Contributor[]>(cacheKey);
    if (cached) return cached;

    const { data } = await this.octokit.repos.listContributors({
      owner,
      repo,
      per_page: perPage
    });

    const contributors: Contributor[] = data.map(contributor => ({
      login: contributor.login || 'unknown',
      contributions: contributor.contributions,
      avatarUrl: contributor.avatar_url || '',
      profileUrl: contributor.html_url || '',
      type: contributor.type
    }));

    this.cache.set(cacheKey, contributors, 3600);
    return contributors;
  }

  /**
   * Get repository commits
   */
  async getCommits(owner: string, repo: string, perPage: number = 100): Promise<Commit[]> {
    const cacheKey = CacheService.repoKey(owner, repo, `commits:${perPage}`);
    const cached = this.cache.get<Commit[]>(cacheKey);
    if (cached) return cached;

    const { data } = await this.octokit.repos.listCommits({
      owner,
      repo,
      per_page: perPage
    });

    const commits: Commit[] = data.map(commit => ({
      sha: commit.sha,
      message: commit.commit.message,
      author: commit.commit.author?.name || 'Unknown',
      date: commit.commit.author?.date || new Date().toISOString(),
      url: commit.html_url
    }));

    this.cache.set(cacheKey, commits, 1800);
    return commits;
  }

  /**
   * Get repository issues
   */
  async getIssues(owner: string, repo: string, state: 'open' | 'closed' | 'all' = 'open', perPage: number = 100): Promise<Issue[]> {
    const cacheKey = CacheService.repoKey(owner, repo, `issues:${state}:${perPage}`);
    const cached = this.cache.get<Issue[]>(cacheKey);
    if (cached) return cached;

    const { data } = await this.octokit.issues.listForRepo({
      owner,
      repo,
      state,
      per_page: perPage
    });

    const issues: Issue[] = data
      .filter(item => !item.pull_request) // Filter out PRs
      .map(issue => ({
        number: issue.number,
        title: issue.title,
        state: issue.state,
        labels: issue.labels.map(label => typeof label === 'string' ? label : label.name || ''),
        createdAt: issue.created_at,
        updatedAt: issue.updated_at,
        url: issue.html_url,
        body: issue.body || null,
        author: issue.user?.login || 'unknown',
        comments: issue.comments,
        assignees: issue.assignees?.map(a => a.login) || []
      }));

    this.cache.set(cacheKey, issues, 1800);
    return issues;
  }

  /**
   * Get repository pull requests
   */
  async getPullRequests(owner: string, repo: string, state: 'open' | 'closed' | 'all' = 'all', perPage: number = 100): Promise<PullRequest[]> {
    const cacheKey = CacheService.repoKey(owner, repo, `prs:${state}:${perPage}`);
    const cached = this.cache.get<PullRequest[]>(cacheKey);
    if (cached) return cached;

    const { data } = await this.octokit.pulls.list({
      owner,
      repo,
      state,
      per_page: perPage
    });

    const pullRequests: PullRequest[] = data.map(pr => ({
      number: pr.number,
      title: pr.title,
      state: pr.state,
      createdAt: pr.created_at,
      mergedAt: pr.merged_at,
      closedAt: pr.closed_at,
      url: pr.html_url,
      author: pr.user?.login || 'unknown',
      additions: 0, // Not available in list endpoint
      deletions: 0, // Not available in list endpoint
      changedFiles: 0 // Not available in list endpoint
    }));

    this.cache.set(cacheKey, pullRequests, 1800);
    return pullRequests;
  }

  /**
   * Check if file exists in repository
   */
  async fileExists(owner: string, repo: string, path: string): Promise<boolean> {
    const cacheKey = CacheService.repoKey(owner, repo, `file:${path}`);
    const cached = this.cache.get<boolean>(cacheKey);
    if (cached !== null) return cached;

    try {
      await this.octokit.repos.getContent({ owner, repo, path });
      this.cache.set(cacheKey, true, 3600);
      return true;
    } catch (error: any) {
      if (error.status === 404) {
        this.cache.set(cacheKey, false, 3600);
        return false;
      }
      throw error;
    }
  }

  /**
   * Get file content
   */
  async getFileContent(owner: string, repo: string, path: string): Promise<string | null> {
    const cacheKey = CacheService.repoKey(owner, repo, `content:${path}`);
    const cached = this.cache.get<string>(cacheKey);
    if (cached) return cached;

    try {
      const { data } = await this.octokit.repos.getContent({ owner, repo, path });

      if ('content' in data && data.type === 'file') {
        const content = Buffer.from(data.content, 'base64').toString('utf-8');
        this.cache.set(cacheKey, content, 3600);
        return content;
      }
      return null;
    } catch (error: any) {
      if (error.status === 404) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get rate limit information
   */
  async getRateLimit(): Promise<RateLimitInfo> {
    const { data } = await this.octokit.rateLimit.get();
    return {
      remaining: data.rate.remaining,
      limit: data.rate.limit,
      reset: data.rate.reset,
      used: data.rate.used
    };
  }

  /**
   * Search issues with good first issue labels
   */
  async searchGoodFirstIssues(query: string, perPage: number = 20): Promise<Issue[]> {
    const cacheKey = `search:good-first:${query}:${perPage}`;
    const cached = this.cache.get<Issue[]>(cacheKey);
    if (cached) return cached;

    const fullQuery = `${query} label:"good first issue" state:open`;
    const { data } = await this.octokit.search.issuesAndPullRequests({
      q: fullQuery,
      per_page: perPage,
      sort: 'created',
      order: 'desc'
    });

    const issues: Issue[] = data.items
      .filter(item => !item.pull_request)
      .map(issue => ({
        number: issue.number,
        title: issue.title,
        state: issue.state,
        labels: issue.labels.map(label => typeof label === 'string' ? label : label.name || ''),
        createdAt: issue.created_at,
        updatedAt: issue.updated_at,
        url: issue.html_url,
        body: issue.body || null,
        author: issue.user?.login || 'unknown',
        comments: issue.comments,
        assignees: issue.assignees?.map(a => a.login) || []
      }));

    this.cache.set(cacheKey, issues, 1800);
    return issues;
  }

  /**
   * Get repository languages
   */
  async getLanguages(owner: string, repo: string): Promise<Record<string, number>> {
    const cacheKey = CacheService.repoKey(owner, repo, 'languages');
    const cached = this.cache.get<Record<string, number>>(cacheKey);
    if (cached) return cached;

    const { data } = await this.octokit.repos.listLanguages({ owner, repo });
    this.cache.set(cacheKey, data, 3600);
    return data;
  }
}
