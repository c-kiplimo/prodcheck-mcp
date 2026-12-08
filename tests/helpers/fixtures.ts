/**
 * Deterministic test data. All dates are relative to NOW so scores never
 * depend on when the tests run.
 */

import type { Commit, Contributor, DirEntry, Issue, PullRequest, Release, Repository } from '../../src/github/types.js';

export const NOW = new Date('2026-06-15T12:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

export function daysAgo(days: number, from: Date = NOW): string {
  return new Date(from.getTime() - days * DAY_MS).toISOString();
}

export function makeRepo(overrides: Partial<Repository> = {}): Repository {
  const owner = overrides.owner ?? 'acme';
  const name = overrides.name ?? 'widget';
  return {
    owner,
    name,
    fullName: `${owner}/${name}`,
    description: 'A widget library',
    url: `https://github.com/${owner}/${name}`,
    homepage: null,
    language: 'TypeScript',
    stars: 500,
    forks: 40,
    openIssues: 12,
    sizeKb: 2_000,
    defaultBranch: 'main',
    createdAt: daysAgo(800),
    updatedAt: daysAgo(1),
    pushedAt: daysAgo(1),
    topics: ['widgets', 'ui'],
    license: 'MIT',
    isArchived: false,
    isFork: false,
    ...overrides
  };
}

/**
 * Builds directory entries. Names ending in "/" are directories.
 * dir('', 'README.md', 'src/') -> README.md (file), src (dir)
 */
export function dir(prefix: string, ...names: string[]): DirEntry[] {
  return names.map(raw => {
    const isDir = raw.endsWith('/');
    const name = isDir ? raw.slice(0, -1) : raw;
    return { name, path: prefix ? `${prefix}/${name}` : name, type: isDir ? 'dir' : 'file' };
  });
}

let counter = 0;

export function makeIssue(overrides: Partial<Issue> = {}): Issue {
  counter += 1;
  return {
    number: counter,
    title: `Issue ${counter}`,
    state: 'open',
    labels: [],
    createdAt: daysAgo(20),
    updatedAt: daysAgo(2),
    closedAt: null,
    url: `https://github.com/acme/widget/issues/${counter}`,
    author: 'someone',
    comments: 1,
    assignees: [],
    repository: 'acme/widget',
    ...overrides
  };
}

/** A pull request merged `mergeDays` days after it was opened. */
export function mergedPr(mergeDays: number, overrides: Partial<PullRequest> = {}): PullRequest {
  counter += 1;
  const createdAt = daysAgo(40);
  return {
    number: counter,
    title: `PR ${counter}`,
    state: 'closed',
    createdAt,
    mergedAt: new Date(new Date(createdAt).getTime() + mergeDays * DAY_MS).toISOString(),
    closedAt: new Date(new Date(createdAt).getTime() + mergeDays * DAY_MS).toISOString(),
    url: `https://github.com/acme/widget/pull/${counter}`,
    author: 'dev',
    isBot: false,
    ...overrides
  };
}

export function closedUnmergedPr(overrides: Partial<PullRequest> = {}): PullRequest {
  return mergedPr(3, { mergedAt: null, ...overrides });
}

export function commitDaysAgo(days: number, author = 'dev'): Commit {
  counter += 1;
  return {
    sha: `sha${counter}`,
    message: `commit ${counter}`,
    author,
    date: daysAgo(days),
    url: `https://github.com/acme/widget/commit/sha${counter}`
  };
}

export function makeContributor(login: string, contributions: number, isBot = false): Contributor {
  return { login, contributions, profileUrl: `https://github.com/${login}`, isBot };
}

export function makeRelease(days: number, tagName = 'v1.0.0'): Release {
  return { tagName, name: tagName, publishedAt: daysAgo(days), url: `https://github.com/acme/widget/releases/tag/${tagName}` };
}
