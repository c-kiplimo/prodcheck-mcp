import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  analyzeContributorFriendlinessTool,
  checkProductionReadinessTool,
  getProjectLearningPathTool
} from '../../src/tools/analysis-tools.js';
import { compareRepositoriesTool } from '../../src/tools/compare-repositories.js';
import { getContributionInsightsTool } from '../../src/tools/get-contribution-insights.js';
import type { ToolDefinition } from '../../src/tools/shared.js';
import { FakeGitHub, HttpError } from '../helpers/fake-github.js';
import {
  NOW,
  closedUnmergedPr,
  commitDaysAgo,
  daysAgo,
  dir,
  makeContributor,
  makeIssue,
  makeRelease,
  makeRepo,
  mergedPr
} from '../helpers/fixtures.js';

async function run<S extends z.ZodRawShape>(tool: ToolDefinition<S>, github: FakeGitHub, args: Record<string, unknown>) {
  const input = z.object(tool.inputSchema).parse(args);
  return (await tool.handler(input, { github, now: () => NOW })) as Record<string, any>;
}

describe('single-repository analysis tools', () => {
  it('[PRD-010] check_production_readiness returns the full report', async () => {
    const github = new FakeGitHub();
    github.addRepo({ dirs: { '': dir('', 'README.md', 'tests/') }, commits: [commitDaysAgo(2)], release: makeRelease(5) });
    const report = await run(checkProductionReadinessTool, github, { owner: 'acme', repo: 'widget' });
    expect(report).toMatchObject({ repository: 'acme/widget', analyzedAt: NOW.toISOString() });
    expect(report.signals.tests.evidence).toEqual(['tests/']);
  });

  it('[CTR-001] analyze_contributor_friendliness returns the full report', async () => {
    const github = new FakeGitHub();
    github.addRepo({ dirs: { '': dir('', 'CONTRIBUTING.md') } });
    const report = await run(analyzeContributorFriendlinessTool, github, { owner: 'acme', repo: 'widget' });
    expect(report.dimensions.documentation.score).toBe(35);
  });

  it('[LRN-001] get_project_learning_path returns the full report', async () => {
    const github = new FakeGitHub();
    github.addRepo({ dirs: { '': dir('', 'README.md') } });
    const report = await run(getProjectLearningPathTool, github, { owner: 'acme', repo: 'widget' });
    expect(report.whereToStart.map((s: { path: string }) => s.path)).toEqual(['README.md']);
  });

  it.each([
    [{ owner: 'facebook', repo: 'react' }, true],
    [{ owner: 'my-org', repo: 'my.repo_name-2' }, true],
    [{ owner: '-bad', repo: 'x' }, false],
    [{ owner: 'bad--owner', repo: 'x' }, false],
    [{ owner: 'a'.repeat(40), repo: 'x' }, false],
    [{ owner: 'ok', repo: 'has space' }, false],
    [{ owner: 'ok', repo: '..' }, false],
    [{ owner: 'ok', repo: '../etc' }, false]
  ])('[SRV-005] validates owner and repository names: %j -> %s', (args, valid) => {
    expect(z.object(checkProductionReadinessTool.inputSchema).safeParse(args).success).toBe(valid);
  });
});

describe('get_contribution_insights', () => {
  function insightsRepo(overrides: Parameters<FakeGitHub['addRepo']>[0] = {}) {
    const github = new FakeGitHub();
    github.addRepo({
      issues: [
        makeIssue({ labels: ['good first issue'], assignees: ['busy'], title: 'assigned gfi' }),
        makeIssue({ labels: ['Good First Issue'], title: 'free gfi' }),
        makeIssue({ labels: ['documentation'] }),
        makeIssue({ labels: ['bug'] }),
        makeIssue({ labels: ['feature request'] }),
        makeIssue({ labels: ['help wanted'] }),
        makeIssue({ state: 'closed', createdAt: daysAgo(30), closedAt: daysAgo(20) }),
        makeIssue({ state: 'closed', createdAt: daysAgo(30), closedAt: daysAgo(26) }),
        makeIssue({ state: 'closed', createdAt: daysAgo(30), closedAt: null })
      ],
      pulls: [mergedPr(2), mergedPr(4), mergedPr(0, { isBot: true }), closedUnmergedPr()],
      contributors: [makeContributor('dependabot[bot]', 50, true), makeContributor('alice', 40), makeContributor('bob', 3)],
      contributorCount: 431,
      commits: [
        commitDaysAgo(1, 'alice'),
        commitDaysAgo(2, 'alice'),
        commitDaysAgo(3, 'bob'),
        commitDaysAgo(4, 'carol'),
        commitDaysAgo(5, 'bob'),
        commitDaysAgo(40)
      ],
      ...overrides
    });
    return github;
  }

  it('[INS-001] groups open issues into opportunities with unassigned examples first', async () => {
    const result = await run(getContributionInsightsTool, insightsRepo(), { owner: 'acme', repo: 'widget' });
    expect(result.opportunities.map((o: { type: string }) => o.type)).toEqual([
      'good-first-issues',
      'help-wanted',
      'documentation',
      'bugs',
      'enhancements'
    ]);
    const beginner = result.opportunities[0];
    expect(beginner).toMatchObject({ count: 2, unassigned: 1 });
    expect(beginner.examples[0].title).toBe('free gfi');
    expect(Object.keys(beginner.examples[0])).toEqual(['number', 'title', 'url']);
  });

  it('[INS-002] measures close time from closedAt and merge time from human pull requests', async () => {
    const result = await run(getContributionInsightsTool, insightsRepo(), { owner: 'acme', repo: 'widget' });
    expect(result.metrics.medianDaysToCloseIssue).toBe(7);
    expect(result.metrics.medianDaysToMergePR).toBe(3);
    expect(result.metrics.prMergeRate).toBe(0.67);
  });

  it('[INS-003] reports null instead of NaN when there is nothing to measure', async () => {
    const github = new FakeGitHub();
    github.addRepo({});
    const result = await run(getContributionInsightsTool, github, { owner: 'acme', repo: 'widget' });
    expect(result.metrics).toMatchObject({ medianDaysToCloseIssue: null, medianDaysToMergePR: null, prMergeRate: null });
    expect(JSON.stringify(result)).not.toContain('NaN');
  });

  it('[INS-004] reports contributor totals and 30-day activity', async () => {
    const result = await run(getContributionInsightsTool, insightsRepo(), { owner: 'acme', repo: 'widget' });
    expect(result.metrics).toMatchObject({
      totalContributors: 431,
      commitsLast30Days: 5,
      activeAuthorsLast30Days: 3,
      isActivelyMaintained: true,
      openIssues: 6,
      closedIssues: 3
    });
    const quiet = await run(getContributionInsightsTool, insightsRepo({ commits: [commitDaysAgo(1)] }), {
      owner: 'acme',
      repo: 'widget'
    });
    expect(quiet.metrics.isActivelyMaintained).toBe(false);
  });

  it('[INS-005] lists up to 10 top contributors without bots', async () => {
    const many = Array.from({ length: 15 }, (_, i) => makeContributor(`user${i}`, 100 - i));
    const result = await run(
      getContributionInsightsTool,
      insightsRepo({ contributors: [makeContributor('bot[bot]', 999, true), ...many] }),
      {
        owner: 'acme',
        repo: 'widget'
      }
    );
    expect(result.topContributors).toHaveLength(10);
    expect(result.topContributors[0]).toEqual({ login: 'user0', contributions: 100, profileUrl: 'https://github.com/user0' });
    expect(result.topContributors.some((c: { login: string }) => c.login.includes('bot'))).toBe(false);
  });

  it('[INS-006] gives advice for each situation', async () => {
    const busy = await run(getContributionInsightsTool, insightsRepo(), { owner: 'acme', repo: 'widget' });
    expect(busy.advice).toEqual([
      'Pick one of the 1 unassigned beginner issue(s), and comment before starting.',
      'Documentation issues are a low-risk way to learn the codebase.'
    ]);

    const archived = await run(
      getContributionInsightsTool,
      insightsRepo({ repository: makeRepo({ isArchived: true }), issues: [], pulls: [mergedPr(60)] }),
      { owner: 'acme', repo: 'widget' }
    );
    expect(archived.advice).toEqual([
      'The repository is archived and does not accept contributions.',
      'Reviews are slow: keep pull requests small and be patient.',
      'No labelled issues are open. Open an issue describing your idea before writing code.'
    ]);

    const quiet = await run(getContributionInsightsTool, insightsRepo({ commits: [] }), { owner: 'acme', repo: 'widget' });
    expect(quiet.advice).toContain('Activity is low: check that maintainers still respond before investing time.');
  });

  it('[INS-007] states the sample sizes', async () => {
    const result = await run(getContributionInsightsTool, insightsRepo(), { owner: 'acme', repo: 'widget' });
    expect(result.sample).toMatchObject({ issues: 9, closedPullRequests: 3 });
    expect(result.sample.note).toMatch(/100 most recently updated issues/);
  });
});

describe('compare_repositories', () => {
  function threeRepos() {
    const github = new FakeGitHub();
    github.addRepo({
      repository: makeRepo({ name: 'mature', stars: 9_000 }),
      dirs: { '': dir('', 'README.md', 'tests/', 'CONTRIBUTING.md'), '.github/workflows': dir('.github/workflows', 'ci.yml') },
      commits: [commitDaysAgo(20)],
      contributorCount: 300,
      release: makeRelease(10, 'v4.2.0')
    });
    github.addRepo({
      repository: makeRepo({ name: 'fresh', stars: 50, license: null }),
      commits: [commitDaysAgo(1)],
      contributorCount: 2
    });
    github.addRepo({ repository: makeRepo({ name: 'idle', stars: 400 }), commits: [], contributorCount: 10 });
    return github;
  }

  it('[CMP-001] compares duplicates once and needs two distinct repositories', async () => {
    const github = threeRepos();
    const result = await run(compareRepositoriesTool, github, {
      repositories: [
        { owner: 'acme', repo: 'mature' },
        { owner: 'ACME', repo: 'Mature' },
        { owner: 'acme', repo: 'fresh' }
      ]
    });
    expect(result.compared).toHaveLength(2);
    await expect(
      run(compareRepositoriesTool, github, {
        repositories: [
          { owner: 'acme', repo: 'fresh' },
          { owner: 'Acme', repo: 'FRESH' }
        ]
      })
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(z.object(compareRepositoriesTool.inputSchema).safeParse({ repositories: [{ owner: 'a', repo: 'b' }] }).success).toBe(
      false
    );
  });

  it('[CMP-002] reports metrics, scores and high risks for each repository', async () => {
    const result = await run(compareRepositoriesTool, threeRepos(), {
      repositories: [
        { owner: 'acme', repo: 'mature' },
        { owner: 'acme', repo: 'fresh' }
      ]
    });
    const mature = result.compared.find((c: { repository: string }) => c.repository === 'acme/mature');
    expect(mature).toMatchObject({
      url: 'https://github.com/acme/mature',
      language: 'TypeScript',
      license: 'MIT',
      archived: false,
      stars: 9_000,
      forks: 40,
      contributors: 300,
      daysSinceLastCommit: 20,
      latestRelease: 'v4.2.0'
    });
    expect(mature.productionReadiness).toEqual({ score: expect.any(Number), grade: expect.stringMatching(/^[A-F]$/) });
    expect(mature.contributorFriendliness.score).toBeGreaterThan(0);
    const fresh = result.compared.find((c: { repository: string }) => c.repository === 'acme/fresh');
    expect(fresh.highRisks).toEqual(expect.arrayContaining([expect.stringMatching(/No license/)]));
    expect(fresh.latestRelease).toBeNull();
  });

  it('[CMP-003] reports failures next to successful comparisons', async () => {
    const result = await run(compareRepositoriesTool, threeRepos(), {
      repositories: [
        { owner: 'acme', repo: 'mature' },
        { owner: 'acme', repo: 'missing' }
      ]
    });
    expect(result.compared.map((c: { repository: string }) => c.repository)).toEqual(['acme/mature']);
    expect(result.failed).toEqual([{ repository: 'acme/missing', error: expect.objectContaining({ code: 'NOT_FOUND' }) }]);
  });

  it('[CMP-003] fails with the first error when every repository fails', async () => {
    await expect(
      run(compareRepositoriesTool, new FakeGitHub(), {
        repositories: [
          { owner: 'a', repo: 'one' },
          { owner: 'b', repo: 'two' }
        ]
      })
    ).rejects.toBeInstanceOf(HttpError);
  });

  it('[CMP-004] ranks each measure and names the leaders', async () => {
    const result = await run(compareRepositoriesTool, threeRepos(), {
      repositories: [
        { owner: 'acme', repo: 'idle' },
        { owner: 'acme', repo: 'fresh' },
        { owner: 'acme', repo: 'mature' }
      ]
    });
    expect(result.rankings.stars).toEqual(['acme/mature', 'acme/idle', 'acme/fresh']);
    expect(result.rankings.contributors).toEqual(['acme/mature', 'acme/idle', 'acme/fresh']);
    expect(result.rankings.recentActivity).toEqual(['acme/fresh', 'acme/mature', 'acme/idle']);
    expect(result.rankings.productionReadiness[0]).toBe('acme/mature');
    expect(result.leaders).toEqual({
      productionReadiness: result.rankings.productionReadiness[0],
      contributorFriendliness: result.rankings.contributorFriendliness[0],
      stars: 'acme/mature',
      contributors: 'acme/mature',
      recentActivity: 'acme/fresh'
    });
    expect(result.failed).toBeUndefined();
  });
});
