/**
 * In-memory GitHubApi for tool and analyzer tests. Records every call so
 * tests can assert on queries and API-call budgets.
 */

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
} from '../../src/github/types.js';
import { makeRepo } from './fixtures.js';

export interface RepoFixture {
  repository: Repository;
  /** Directory listings by path ('' is the root). Missing paths behave like 404s. */
  dirs: Record<string, DirEntry[]>;
  files: Record<string, string>;
  commits: Commit[];
  issues: Issue[];
  pulls: PullRequest[];
  contributors: Contributor[];
  contributorCount: number;
  release: Release | null;
}

export interface Call {
  method: keyof GitHubApi;
  args: unknown[];
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly response?: { headers: Record<string, string> }
  ) {
    super(`HTTP ${status}`);
  }
}

export class FakeGitHub implements GitHubApi {
  readonly calls: Call[] = [];
  private readonly repos = new Map<string, RepoFixture>();
  searchRepositoriesResult: (query: string, options: SearchOptions<RepoSort>) => Repository[] = () => [];
  searchIssuesResult: (query: string, options: SearchOptions<IssueSort>) => Issue[] = () => [];

  addRepo(fixture: Partial<RepoFixture> & { repository?: Repository } = {}): RepoFixture {
    const full: RepoFixture = {
      repository: fixture.repository ?? makeRepo(),
      dirs: fixture.dirs ?? { '': [] },
      files: fixture.files ?? {},
      commits: fixture.commits ?? [],
      issues: fixture.issues ?? [],
      pulls: fixture.pulls ?? [],
      contributors: fixture.contributors ?? [],
      contributorCount: fixture.contributorCount ?? fixture.contributors?.length ?? 0,
      release: fixture.release ?? null
    };
    this.repos.set(full.repository.fullName.toLowerCase(), full);
    return full;
  }

  callsTo(method: keyof GitHubApi): Call[] {
    return this.calls.filter(call => call.method === method);
  }

  private record(method: keyof GitHubApi, args: unknown[]): void {
    this.calls.push({ method, args });
  }

  private repo(owner: string, repo: string): RepoFixture {
    const found = this.repos.get(`${owner}/${repo}`.toLowerCase());
    if (!found) throw new HttpError(404);
    return found;
  }

  async getRepository(owner: string, repo: string): Promise<Repository> {
    this.record('getRepository', [owner, repo]);
    return this.repo(owner, repo).repository;
  }

  async searchRepositories(query: string, options: SearchOptions<RepoSort>): Promise<Repository[]> {
    this.record('searchRepositories', [query, options]);
    return this.searchRepositoriesResult(query, options).slice(0, options.perPage);
  }

  async searchIssues(query: string, options: SearchOptions<IssueSort>): Promise<Issue[]> {
    this.record('searchIssues', [query, options]);
    return this.searchIssuesResult(query, options).slice(0, options.perPage);
  }

  async listDirectory(owner: string, repo: string, path: string): Promise<DirEntry[] | null> {
    this.record('listDirectory', [owner, repo, path]);
    return this.repo(owner, repo).dirs[path] ?? null;
  }

  async listCommits(owner: string, repo: string, perPage: number): Promise<Commit[]> {
    this.record('listCommits', [owner, repo, perPage]);
    return this.repo(owner, repo).commits.slice(0, perPage);
  }

  async listIssues(owner: string, repo: string, state: 'open' | 'closed' | 'all', perPage: number): Promise<Issue[]> {
    this.record('listIssues', [owner, repo, state, perPage]);
    return this.repo(owner, repo)
      .issues.filter(issue => state === 'all' || issue.state === state)
      .slice(0, perPage);
  }

  async listPullRequests(owner: string, repo: string, state: 'open' | 'closed' | 'all', perPage: number): Promise<PullRequest[]> {
    this.record('listPullRequests', [owner, repo, state, perPage]);
    return this.repo(owner, repo)
      .pulls.filter(pr => state === 'all' || pr.state === state)
      .slice(0, perPage);
  }

  async listContributors(owner: string, repo: string, perPage: number): Promise<Contributor[]> {
    this.record('listContributors', [owner, repo, perPage]);
    return this.repo(owner, repo).contributors.slice(0, perPage);
  }

  async countContributors(owner: string, repo: string): Promise<number> {
    this.record('countContributors', [owner, repo]);
    return this.repo(owner, repo).contributorCount;
  }

  async getLatestRelease(owner: string, repo: string): Promise<Release | null> {
    this.record('getLatestRelease', [owner, repo]);
    return this.repo(owner, repo).release;
  }

  async getFileText(owner: string, repo: string, path: string): Promise<string | null> {
    this.record('getFileText', [owner, repo, path]);
    return this.repo(owner, repo).files[path] ?? null;
  }
}
