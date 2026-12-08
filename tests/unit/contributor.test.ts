import { describe, expect, it } from 'vitest';
import type { ContributorInput } from '../../src/analysis/contributor.js';
import {
  CONTRIBUTOR_WEIGHTS,
  analyzeContributorFriendliness,
  scoreContributorFriendliness
} from '../../src/analysis/contributor.js';
import { FakeGitHub } from '../helpers/fake-github.js';
import { NOW, closedUnmergedPr, commitDaysAgo, dir, makeIssue, makeRepo, mergedPr } from '../helpers/fixtures.js';
import { allSignals, noSignals, withSignals } from '../helpers/signals.js';

const input = (overrides: Partial<ContributorInput> = {}): ContributorInput => ({
  repository: makeRepo(),
  signals: noSignals(),
  openIssues: [],
  closedPullRequests: [],
  commits: [commitDaysAgo(3)],
  now: NOW,
  ...overrides
});

const gfi = (assignees: string[] = []) => makeIssue({ labels: ['Good First Issue'], assignees });

describe('scoreContributorFriendliness', () => {
  it('[CTR-001] reports five dimensions with weights summing to 1, a score and a grade', () => {
    const report = scoreContributorFriendliness(input());
    expect(Object.keys(report.dimensions).sort()).toEqual([
      'acceptance',
      'activity',
      'documentation',
      'onboarding',
      'responsiveness'
    ]);
    expect(Object.values(CONTRIBUTOR_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    const expected = Math.round(Object.values(report.dimensions).reduce((sum, d) => sum + d.score * d.weight, 0));
    expect(report.overallScore).toBe(expected);
    expect(report.grade).toMatch(/^[A-F]$/);
  });

  it('[CTR-001] scores documentation by the documented points', () => {
    expect(scoreContributorFriendliness(input({ signals: allSignals() })).dimensions.documentation.score).toBe(100);
    expect(
      scoreContributorFriendliness(input({ signals: withSignals({ readme: 'README.md', contributing: 'CONTRIBUTING.md' }) }))
        .dimensions.documentation.score
    ).toBe(60);
  });

  it('[CTR-002] matches beginner and help-wanted labels case-insensitively and counts unassigned ones', () => {
    const report = scoreContributorFriendliness(
      input({
        openIssues: [
          gfi(),
          gfi(['taken']),
          makeIssue({ labels: ['EASY'] }),
          makeIssue({ labels: ['Help Wanted'] }),
          makeIssue({ labels: ['bug'] })
        ]
      })
    );
    expect(report.stats).toMatchObject({ goodFirstIssues: 3, unassignedGoodFirstIssues: 2, helpWantedIssues: 1 });
    expect(report.dimensions.onboarding.score).toBe(70);
    expect(scoreContributorFriendliness(input({ openIssues: [gfi(), gfi(), gfi()] })).dimensions.onboarding.score).toBe(80);
    expect(scoreContributorFriendliness(input()).dimensions.onboarding.score).toBe(0);
  });

  it('[CTR-003] excludes bot pull requests from merge statistics', () => {
    const report = scoreContributorFriendliness(
      input({ closedPullRequests: [mergedPr(1, { isBot: true }), mergedPr(1, { isBot: true }), closedUnmergedPr()] })
    );
    expect(report.stats.prMergeRate).toBe(0);
    expect(report.stats.medianDaysToMerge).toBeNull();
  });

  it.each([
    [[1, 2, 3], 100],
    [[5, 6, 7], 80],
    [[10, 20, 30], 50],
    [[40, 50, 60], 25]
  ])('[CTR-004] scores merge times %j with %i responsiveness', (days, score) => {
    const report = scoreContributorFriendliness(input({ closedPullRequests: days.map(d => mergedPr(d)) }));
    expect(report.dimensions.responsiveness.score).toBe(score);
    expect(report.stats.medianDaysToMerge).toBe(days[1]);
  });

  it('[CTR-004] scores 0 responsiveness without merged pull requests', () => {
    const report = scoreContributorFriendliness(input());
    expect(report.dimensions.responsiveness.score).toBe(0);
    expect(report.dimensions.responsiveness.findings[0]).toMatch(/No merged pull requests/);
  });

  it('[CTR-005] computes acceptance as merged share of closed pull requests', () => {
    const report = scoreContributorFriendliness(
      input({ closedPullRequests: [mergedPr(1), mergedPr(1), mergedPr(1), closedUnmergedPr()] })
    );
    expect(report.stats.prMergeRate).toBe(0.75);
    expect(report.dimensions.acceptance.score).toBe(75);
    expect(scoreContributorFriendliness(input()).dimensions.acceptance.score).toBe(0);
  });

  it.each([
    [3, 100],
    [20, 80],
    [60, 50],
    [200, 20],
    [500, 0]
  ])('[CTR-006] scores a last commit %i days ago with %i activity', (days, score) => {
    expect(scoreContributorFriendliness(input({ commits: [commitDaysAgo(days)] })).dimensions.activity.score).toBe(score);
  });

  it('[CTR-006] scores 0 activity when archived or without commits', () => {
    const archived = scoreContributorFriendliness(input({ repository: makeRepo({ isArchived: true }) }));
    expect(archived.dimensions.activity.score).toBe(0);
    expect(archived.dimensions.activity.findings[0]).toMatch(/archived/);
    expect(scoreContributorFriendliness(input({ commits: [] })).dimensions.activity.findings[0]).toBe('Last commit: none');
  });

  it('[CTR-007] recommends actions for maintainers and contributors', () => {
    const bare = scoreContributorFriendliness(
      input({ repository: makeRepo({ isArchived: true }), closedPullRequests: [mergedPr(45)] })
    );
    expect(bare.recommendations).toEqual([
      'This repository is archived; look for an active fork or alternative',
      'Maintainers: add a CONTRIBUTING guide',
      'Maintainers: label a few small tasks "good first issue"',
      'Maintainers: add issue templates',
      'Expect slow reviews: pull requests usually take over a month to merge'
    ]);
    const welcoming = scoreContributorFriendliness(
      input({ signals: allSignals(), openIssues: [gfi(), gfi()], closedPullRequests: [mergedPr(1)] })
    );
    expect(welcoming.recommendations).toEqual(['Contributors: start with one of the 2 unassigned beginner issue(s)']);
  });
});

describe('analyzeContributorFriendliness', () => {
  it('fetches the data it scores and returns a report', async () => {
    const github = new FakeGitHub();
    github.addRepo({
      dirs: { '': dir('', 'README.md', 'CONTRIBUTING.md') },
      issues: [gfi(), makeIssue({ state: 'closed', labels: ['good first issue'] })],
      pulls: [mergedPr(2), { ...mergedPr(2), state: 'open', mergedAt: null }],
      commits: [commitDaysAgo(1)]
    });
    const report = await analyzeContributorFriendliness(github, 'acme', 'widget', NOW);
    expect(report.stats.goodFirstIssues).toBe(1);
    expect(report.stats.prMergeRate).toBe(1);
    expect(github.callsTo('listIssues')[0].args).toEqual(['acme', 'widget', 'open', 100]);
    expect(github.callsTo('listPullRequests')[0].args).toEqual(['acme', 'widget', 'closed', 50]);
  });
});
