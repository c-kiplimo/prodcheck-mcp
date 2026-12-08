/**
 * Domain types returned by the GitHub gateway, plus the `GitHubApi` port that
 * every analyzer and tool depends on. Depending on this interface (rather than
 * on Octokit) keeps business logic testable with an in-memory fake.
 */

export interface Repository {
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  url: string;
  homepage: string | null;
  language: string | null;
  stars: number;
  forks: number;
  /** Open issues + open pull requests, as reported by GitHub. */
  openIssues: number;
  /** Repository size in kilobytes. */
  sizeKb: number;
  defaultBranch: string;
  createdAt: string;
  updatedAt: string;
  pushedAt: string;
  topics: string[];
  license: string | null;
  isArchived: boolean;
  isFork: boolean;
}

export interface DirEntry {
  name: string;
  path: string;
  type: 'file' | 'dir' | 'symlink' | 'submodule';
}

export interface Commit {
  sha: string;
  message: string;
  author: string;
  date: string;
  url: string;
}

export interface Issue {
  number: number;
  title: string;
  state: 'open' | 'closed';
  labels: string[];
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  url: string;
  author: string;
  comments: number;
  assignees: string[];
  /** "owner/name" of the repository the issue belongs to. */
  repository: string;
}

export interface PullRequest {
  number: number;
  title: string;
  state: 'open' | 'closed';
  createdAt: string;
  mergedAt: string | null;
  closedAt: string | null;
  url: string;
  author: string;
  isBot: boolean;
}

export interface Contributor {
  login: string;
  contributions: number;
  profileUrl: string;
  isBot: boolean;
}

export interface Release {
  tagName: string;
  name: string | null;
  publishedAt: string | null;
  url: string;
}

export type RepoSort = 'stars' | 'forks' | 'updated' | 'help-wanted-issues';
export type IssueSort = 'created' | 'updated' | 'comments';

export interface SearchOptions<S extends string> {
  perPage: number;
  sort?: S;
}

/** The port every analyzer and tool depends on. */
export interface GitHubApi {
  getRepository(owner: string, repo: string): Promise<Repository>;
  searchRepositories(query: string, options: SearchOptions<RepoSort>): Promise<Repository[]>;
  searchIssues(query: string, options: SearchOptions<IssueSort>): Promise<Issue[]>;
  /** Lists a directory. Resolves to `null` when the path does not exist. */
  listDirectory(owner: string, repo: string, path: string): Promise<DirEntry[] | null>;
  listCommits(owner: string, repo: string, perPage: number): Promise<Commit[]>;
  listIssues(owner: string, repo: string, state: 'open' | 'closed' | 'all', perPage: number): Promise<Issue[]>;
  listPullRequests(owner: string, repo: string, state: 'open' | 'closed' | 'all', perPage: number): Promise<PullRequest[]>;
  listContributors(owner: string, repo: string, perPage: number): Promise<Contributor[]>;
  /** Total number of contributors, computed in a single request. */
  countContributors(owner: string, repo: string): Promise<number>;
  getLatestRelease(owner: string, repo: string): Promise<Release | null>;
  /** Text of a file up to 1 MB. Resolves to `null` when it is missing, a directory or too large. */
  getFileText(owner: string, repo: string, path: string): Promise<string | null>;
}
