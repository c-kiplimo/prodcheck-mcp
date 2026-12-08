import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { findGoodFirstIssuesTool } from '../../src/tools/find-good-first-issues.js';
import { findProjectsToContributeTool } from '../../src/tools/find-projects-to-contribute.js';
import { findSimilarProjectsTool } from '../../src/tools/find-similar-projects.js';
import { findTrendingProjectsTool } from '../../src/tools/find-trending-projects.js';
import type { ToolDefinition } from '../../src/tools/shared.js';
import { FakeGitHub } from '../helpers/fake-github.js';
import { NOW, daysAgo, dir, makeIssue, makeRepo } from '../helpers/fixtures.js';

/** Runs a tool the way the server does: validate input with its schema, then call the handler. */
async function run<S extends z.ZodRawShape>(tool: ToolDefinition<S>, github: FakeGitHub, args: Record<string, unknown> = {}) {
  const input = z.object(tool.inputSchema).parse(args);
  return (await tool.handler(input, { github, now: () => NOW })) as Record<string, any>;
}

describe('find_trending_projects', () => {
  it('[TRND-001] [TRND-004] searches repositories created within the period', async () => {
    const github = new FakeGitHub();
    const result = await run(findTrendingProjectsTool, github, { since: 'monthly' });
    expect(result.since).toBe('2026-05-16');
    expect(result.query).toBe('stars:>=10 created:>2026-05-16 archived:false is:public');
    expect((await run(findTrendingProjectsTool, github, { since: 'daily' })).since).toBe('2026-06-14');
    expect((await run(findTrendingProjectsTool, github)).since).toBe('2026-06-08');
  });

  it('[TRND-002] searches repositories pushed to within the period for scope active', async () => {
    const result = await run(findTrendingProjectsTool, new FakeGitHub(), { scope: 'active' });
    expect(result.query).toContain('pushed:>2026-06-08');
    expect(result.query).not.toContain('created:');
  });

  it('[TRND-003] narrows by topics, keywords and language and requires 10 stars', async () => {
    const github = new FakeGitHub();
    const result = await run(findTrendingProjectsTool, github, {
      topics: ['Machine Learning'],
      query: 'vector "db"',
      language: 'Rust',
      limit: 3
    });
    expect(result.query).toBe(
      'vector db in:name,description,topics language:Rust topic:machine-learning stars:>=10 created:>2026-06-08 archived:false is:public'
    );
    expect(github.callsTo('searchRepositories')[0].args[1]).toEqual({ perPage: 3 });
  });

  it('[TRND-005] ranks new projects by stars per day but keeps GitHub order when active', async () => {
    const github = new FakeGitHub();
    github.searchRepositoriesResult = () => [
      makeRepo({ name: 'old-big', stars: 1000, createdAt: daysAgo(100) }),
      makeRepo({ name: 'new-hot', stars: 500, createdAt: daysAgo(2) })
    ];
    const fresh = await run(findTrendingProjectsTool, github);
    expect(fresh.projects.map((p: { fullName: string }) => p.fullName)).toEqual(['acme/new-hot', 'acme/old-big']);
    const active = await run(findTrendingProjectsTool, github, { scope: 'active' });
    expect(active.projects.map((p: { fullName: string }) => p.fullName)).toEqual(['acme/old-big', 'acme/new-hot']);
  });

  it('[TRND-006] reports stars per day, a reason and echoes the search', async () => {
    const github = new FakeGitHub();
    github.searchRepositoriesResult = () => [
      makeRepo({ stars: 250, createdAt: daysAgo(10), pushedAt: daysAgo(0) }),
      makeRepo({ name: 'b', stars: 30, createdAt: daysAgo(0), pushedAt: daysAgo(3) })
    ];
    const fresh = await run(findTrendingProjectsTool, github);
    expect(fresh.projects[0]).toMatchObject({ starsPerDay: 30, reason: 'Created 1 day(s) ago, about 30 stars/day' });
    expect(fresh.projects[1]).toMatchObject({ starsPerDay: 25, reason: 'Created 10 day(s) ago, about 25 stars/day' });
    expect(fresh).toMatchObject({ scope: 'new', period: 'weekly', since: '2026-06-08', count: 2 });

    const active = await run(findTrendingProjectsTool, github, { scope: 'active' });
    expect(active.projects.map((p: { reason: string }) => p.reason)).toEqual([
      '250 stars, last pushed today',
      '30 stars, last pushed 3 day(s) ago'
    ]);
  });

  it('[SRV-005] rejects out-of-range input through its schema', () => {
    const schema = z.object(findTrendingProjectsTool.inputSchema);
    expect(schema.safeParse({ limit: 0 }).success).toBe(false);
    expect(schema.safeParse({ limit: 51 }).success).toBe(false);
    expect(schema.safeParse({ topics: ['a', 'b', 'c', 'd', 'e', 'f'] }).success).toBe(false);
    expect(schema.safeParse({ scope: 'old' }).success).toBe(false);
  });
});

describe('find_projects_to_contribute_to', () => {
  it('[FPC-001] requires beginner issues, recent pushes and no forks by default', async () => {
    const github = new FakeGitHub();
    const result = await run(findProjectsToContributeTool, github, { languages: ['Go', 'Rust'] });
    expect(result.query).toBe(
      'language:Go language:Rust pushed:>2026-03-17 good-first-issues:>=1 fork:false archived:false is:public'
    );
    expect(github.callsTo('searchRepositories')[0].args[1]).toEqual({ perPage: 10, sort: 'stars' });
  });

  it('[FPC-002] rejects minStars above maxStars before calling GitHub', async () => {
    const github = new FakeGitHub();
    await expect(run(findProjectsToContributeTool, github, { minStars: 100, maxStars: 10 })).rejects.toMatchObject({
      code: 'INVALID_INPUT'
    });
    expect(github.calls).toEqual([]);
  });

  it('[FPC-003] keeps only repositories with a contributing guide, over-fetching to fill the limit', async () => {
    const github = new FakeGitHub();
    const withGuide = github.addRepo({ repository: makeRepo({ name: 'guided' }), dirs: { '': dir('', 'CONTRIBUTING.md') } });
    const inDotGithub = github.addRepo({
      repository: makeRepo({ name: 'dotgithub' }),
      dirs: { '.github': dir('.github', 'contributing.rst') }
    });
    const without = github.addRepo({ repository: makeRepo({ name: 'bare' }), dirs: { '': dir('', 'CONTRIBUTING/') } });
    github.searchRepositoriesResult = () => [without.repository, withGuide.repository, inDotGithub.repository];
    const result = await run(findProjectsToContributeTool, github, { requireContributingGuide: true, limit: 1 });
    expect(github.callsTo('searchRepositories')[0].args[1]).toMatchObject({ perPage: 2 });
    expect(result.repositories.map((r: { fullName: string }) => r.fullName)).toEqual(['acme/guided']);

    await run(findProjectsToContributeTool, github, { requireContributingGuide: true, limit: 40 });
    expect(github.callsTo('searchRepositories')[1].args[1]).toMatchObject({ perPage: 50 });
  });

  it('[FPC-004] adds the help-wanted filter and passes the sort order', async () => {
    const github = new FakeGitHub();
    const result = await run(findProjectsToContributeTool, github, {
      requireHelpWanted: true,
      requireGoodFirstIssues: false,
      sort: 'help-wanted-issues',
      activeWithinDays: 7,
      minStars: 5,
      maxStars: 50,
      topics: ['cli'],
      keywords: 'terminal'
    });
    expect(result.query).toBe(
      'terminal in:name,description,topics topic:cli stars:5..50 pushed:>2026-06-08 help-wanted-issues:>=1 fork:false archived:false is:public'
    );
    expect(github.callsTo('searchRepositories')[0].args[1]).toEqual({ perPage: 10, sort: 'help-wanted-issues' });
  });

  it('[FPC-005] returns repository summaries with the query', async () => {
    const github = new FakeGitHub();
    github.searchRepositoriesResult = () => [makeRepo()];
    const result = await run(findProjectsToContributeTool, github);
    expect(result.count).toBe(1);
    expect(Object.keys(result.repositories[0]).sort()).toEqual(
      [
        'createdAt',
        'description',
        'forks',
        'fullName',
        'language',
        'license',
        'openIssues',
        'pushedAt',
        'stars',
        'topics',
        'url'
      ].sort()
    );
  });
});

describe('find_good_first_issues', () => {
  it('[GFI-001] matches beginner labels, plus help-wanted when asked', async () => {
    const github = new FakeGitHub();
    const basic = await run(findGoodFirstIssuesTool, github);
    expect(basic.query).toContain('label:"good first issue","good-first-issue","beginner","easy" ');
    const withHelp = await run(findGoodFirstIssuesTool, github, { includeHelpWanted: true });
    expect(withHelp.query).toContain('"easy","help wanted","help-wanted"');
  });

  it('[GFI-002] resolves topics to repositories first, then searches their issues', async () => {
    const github = new FakeGitHub();
    github.searchRepositoriesResult = () => [makeRepo({ name: 'one' }), makeRepo({ owner: 'other', name: 'two' })];
    const result = await run(findGoodFirstIssuesTool, github, { topics: ['CLI'], languages: ['Go'] });
    expect(github.callsTo('searchRepositories')[0].args).toEqual([
      'language:Go topic:cli good-first-issues:>=1 archived:false is:public',
      { perPage: 10, sort: 'stars' }
    ]);
    expect(result.searchedRepositories).toEqual(['acme/one', 'other/two']);
    expect(result.query).toContain('repo:acme/one repo:other/two');
  });

  it('[GFI-003] returns a note without searching issues when no repository matches the topics', async () => {
    const github = new FakeGitHub();
    const result = await run(findGoodFirstIssuesTool, github, { topics: ['nothing-matches'] });
    expect(result).toMatchObject({ count: 0, issues: [] });
    expect(result.note).toMatch(/broader topics/);
    expect(github.callsTo('searchIssues')).toEqual([]);
  });

  it('[GFI-004] prefers explicit repositories over topics and drops the language filter', async () => {
    const github = new FakeGitHub();
    const result = await run(findGoodFirstIssuesTool, github, {
      repositories: ['vitejs/vite'],
      topics: ['ignored'],
      languages: ['Go']
    });
    expect(github.callsTo('searchRepositories')).toEqual([]);
    expect(result.query).toContain('repo:vitejs/vite');
    expect(result.query).not.toContain('language:');
    expect(result.searchedRepositories).toBeUndefined();
  });

  it('[GFI-005] defaults to unassigned issues updated in the last 90 days, newest first', async () => {
    const github = new FakeGitHub();
    const result = await run(findGoodFirstIssuesTool, github, { languages: ['Rust'] });
    expect(result.query).toBe(
      'is:issue is:open archived:false label:"good first issue","good-first-issue","beginner","easy" language:Rust no:assignee updated:>2026-03-17'
    );
    expect(github.callsTo('searchIssues')[0].args[1]).toEqual({ perPage: 20, sort: 'updated' });
    const anyone = await run(findGoodFirstIssuesTool, github, { unassignedOnly: false });
    expect(anyone.query).not.toContain('no:assignee');
  });

  it('[GFI-006] reports the issue details', async () => {
    const github = new FakeGitHub();
    github.searchIssuesResult = () => [
      makeIssue({ number: 7, title: 'Fix typo', updatedAt: daysAgo(4), labels: ['good first issue'] })
    ];
    const result = await run(findGoodFirstIssuesTool, github);
    expect(result.count).toBe(1);
    expect(result.issues[0]).toEqual({
      repository: 'acme/widget',
      number: 7,
      title: 'Fix typo',
      url: 'https://github.com/acme/widget/issues/' + result.issues[0].url.split('/').pop(),
      labels: ['good first issue'],
      comments: 1,
      assignees: [],
      createdAt: daysAgo(20),
      daysSinceUpdate: 4
    });
  });
});

describe('find_similar_projects', () => {
  it('[SIM-001] searches from specific to broad and stops when it has enough', async () => {
    const github = new FakeGitHub();
    github.addRepo({ repository: makeRepo({ topics: ['fetch', 'http-client', 'extra'] }) });
    const results: Record<string, ReturnType<typeof makeRepo>[]> = {
      'language:TypeScript topic:fetch topic:http-client stars:>=10 fork:false archived:false is:public': [
        makeRepo({ name: 'a' })
      ],
      'language:TypeScript topic:fetch stars:>=10 fork:false archived:false is:public': [
        makeRepo({ name: 'a' }),
        makeRepo({ name: 'b' })
      ]
    };
    github.searchRepositoriesResult = query => results[query] ?? [];
    const result = await run(findSimilarProjectsTool, github, { owner: 'acme', repo: 'widget', limit: 2 });
    expect(result.queries).toEqual(Object.keys(results));
    expect(result.similar.map((r: { fullName: string }) => r.fullName)).toEqual(['acme/a', 'acme/b']);

    const enough = await run(findSimilarProjectsTool, github, { owner: 'acme', repo: 'widget', limit: 1 });
    expect(enough.queries).toHaveLength(1);
  });

  it('[SIM-002] matches on name words when the repository has no topics', async () => {
    const github = new FakeGitHub();
    github.addRepo({ repository: makeRepo({ name: 'fast-json_parser', topics: [], language: null }) });
    const result = await run(findSimilarProjectsTool, github, { owner: 'acme', repo: 'fast-json_parser' });
    expect(result.queries).toEqual([
      'fast json parser in:name,description,topics stars:>=10 fork:false archived:false is:public'
    ]);
    expect(result.basedOn).toEqual({ repository: 'acme/fast-json_parser', language: null, topics: [] });
  });

  it('[SIM-003] excludes the source repository and duplicates', async () => {
    const github = new FakeGitHub();
    github.addRepo({ repository: makeRepo({ topics: ['one'] }) });
    github.searchRepositoriesResult = () => [
      makeRepo({ owner: 'ACME', name: 'Widget', fullName: 'ACME/Widget' }),
      makeRepo({ name: 'x' }),
      makeRepo({ name: 'x' })
    ];
    const result = await run(findSimilarProjectsTool, github, { owner: 'acme', repo: 'widget' });
    expect(result.similar.map((r: { fullName: string }) => r.fullName)).toEqual(['acme/x']);
    expect(result.queries[0]).toContain('fork:false');
  });

  it('[SIM-004] explains an empty result', async () => {
    const github = new FakeGitHub();
    github.addRepo({ repository: makeRepo({ name: '___', topics: [] }) });
    const result = await run(findSimilarProjectsTool, github, { owner: 'acme', repo: '___' });
    expect(result.queries).toEqual([]);
    expect(result.count).toBe(0);
    expect(result.note).toMatch(/No similar repositories/);
  });
});
