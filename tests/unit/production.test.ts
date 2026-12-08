import { describe, expect, it } from 'vitest';
import type { ProductionInput } from '../../src/analysis/production.js';
import { PRODUCTION_WEIGHTS, analyzeProductionReadiness, scoreProductionReadiness } from '../../src/analysis/production.js';
import { FakeGitHub } from '../helpers/fake-github.js';
import { NOW, commitDaysAgo, dir, makeIssue, makeRelease, makeRepo } from '../helpers/fixtures.js';
import { allSignals, noSignals, withSignals } from '../helpers/signals.js';

const input = (overrides: Partial<ProductionInput> = {}): ProductionInput => ({
  repository: makeRepo(),
  signals: noSignals(),
  commits: [commitDaysAgo(3)],
  issues: [makeIssue({ state: 'closed' }), makeIssue({ state: 'open' })],
  latestRelease: makeRelease(30),
  now: NOW,
  ...overrides
});

describe('scoreProductionReadiness', () => {
  it('[PRD-001] reports exactly eight dimensions whose weights sum to 1', () => {
    const report = scoreProductionReadiness(input());
    expect(Object.keys(report.dimensions).sort()).toEqual([
      'ci',
      'codeQuality',
      'dependencies',
      'documentation',
      'maintenance',
      'releases',
      'security',
      'testing'
    ]);
    const total = Object.values(report.dimensions).reduce((sum, d) => sum + d.weight, 0);
    expect(total).toBeCloseTo(1, 10);
    expect(report.dimensions.testing.weight).toBe(PRODUCTION_WEIGHTS.testing);
  });

  it('[PRD-002] scores a model repository 100 (A) and an empty one F', () => {
    const best = scoreProductionReadiness(input({ signals: allSignals(), issues: [makeIssue({ state: 'closed' })] }));
    expect(best.overallScore).toBe(100);
    expect(best.grade).toBe('A');
    expect(best.recommendations).toEqual([]);

    const worst = scoreProductionReadiness(input({ commits: [], issues: [makeIssue({ state: 'open' })], latestRelease: null }));
    expect(worst.overallScore).toBe(0);
    expect(worst.grade).toBe('F');
  });

  it('[PRD-002] overall score equals the rounded weighted sum of dimension scores', () => {
    const report = scoreProductionReadiness(
      input({ signals: withSignals({ tests: 'test/', linting: 'eslint.config.js', readme: 'README.md' }) })
    );
    const expected = Math.round(Object.values(report.dimensions).reduce((sum, d) => sum + d.score * d.weight, 0));
    expect(report.overallScore).toBe(expected);
  });

  it('[PRD-003] awards the documented points with evidence in the findings', () => {
    const report = scoreProductionReadiness(
      input({
        signals: withSignals({
          tests: 'tests/',
          ci: '.github/workflows/ci.yml',
          linting: 'eslint.config.js',
          typeChecking: 'tsconfig.json',
          securityPolicy: 'SECURITY.md',
          dependencyUpdates: '.github/dependabot.yml',
          readme: 'README.md',
          license: 'MIT',
          lockfile: 'package-lock.json'
        })
      })
    );
    const d = report.dimensions;
    expect(d.testing.score).toBe(100);
    expect(d.testing.findings[0]).toContain('tests/');
    expect(d.ci.score).toBe(100);
    expect(d.codeQuality.score).toBe(80);
    expect(d.security.score).toBe(65);
    expect(d.documentation.score).toBe(70);
    expect(d.dependencies.score).toBe(100);
    expect(d.ci.findings[0]).toContain('.github/workflows/ci.yml');
  });

  it.each([
    [10, 60],
    [60, 40],
    [200, 20],
    [400, 0]
  ])('[PRD-004] scores a last commit %i days ago with %i recency points', (days, points) => {
    // Two issues, one closed: 50% resolution adds 20 points.
    expect(scoreProductionReadiness(input({ commits: [commitDaysAgo(days)] })).dimensions.maintenance.score).toBe(points + 20);
  });

  it('[PRD-004] gives neutral resolution points without issues and 0 when archived', () => {
    expect(scoreProductionReadiness(input({ issues: [] })).dimensions.maintenance.score).toBe(80);
    const archived = scoreProductionReadiness(input({ repository: makeRepo({ isArchived: true }) }));
    expect(archived.dimensions.maintenance.score).toBe(0);
    expect(archived.dimensions.maintenance.findings[0]).toBe('Repository is archived');
  });

  it('[PRD-005] scores recent releases 60, older ones 40, plus 40 for a changelog', () => {
    expect(scoreProductionReadiness(input({ latestRelease: makeRelease(100) })).dimensions.releases.score).toBe(60);
    expect(scoreProductionReadiness(input({ latestRelease: makeRelease(500) })).dimensions.releases.score).toBe(40);
    expect(
      scoreProductionReadiness(input({ latestRelease: null, signals: withSignals({ changelog: 'CHANGELOG.md' }) })).dimensions
        .releases.score
    ).toBe(40);
    const undated = scoreProductionReadiness(input({ latestRelease: { ...makeRelease(1), publishedAt: null } }));
    expect(undated.dimensions.releases.score).toBe(40);
  });

  it('[PRD-006] classifies risks by severity', () => {
    const risks = scoreProductionReadiness(input({ repository: makeRepo({ isArchived: true }), commits: [] })).risks;
    const high = risks.filter(r => r.severity === 'high').map(r => r.message);
    expect(high).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/Archived/),
        expect.stringMatching(/No license/),
        expect.stringMatching(/No tests/),
        expect.stringMatching(/over a year/)
      ])
    );
    expect(risks.filter(r => r.severity === 'medium').map(r => r.message)).toEqual([expect.stringMatching(/No CI/)]);
    expect(risks.filter(r => r.severity === 'low')).toHaveLength(2);

    const stale = scoreProductionReadiness(input({ signals: allSignals(), commits: [commitDaysAgo(120)] })).risks;
    expect(stale).toEqual([{ severity: 'medium', message: 'No commits in the last 90 days' }]);
    expect(scoreProductionReadiness(input({ signals: allSignals() })).risks).toEqual([]);
  });

  it('[PRD-007] recommends one action per missing practice', () => {
    const recommendations = scoreProductionReadiness(input({ latestRelease: null })).recommendations;
    expect(recommendations).toHaveLength(10);
    expect(new Set(recommendations).size).toBe(10);
    expect(recommendations).toContain('Publish versioned GitHub releases');
  });

  it('[PRD-008] handles a repository with no commits, issues or releases', () => {
    const report = scoreProductionReadiness(input({ commits: [], issues: [], latestRelease: null }));
    expect(report.activity).toEqual({ daysSinceLastCommit: null, issueResolutionRate: null, latestRelease: null });
    expect(JSON.stringify(report)).not.toContain('NaN');
    expect(report.dimensions.maintenance.findings).toEqual(['Last commit: none', 'No issues to measure resolution']);
  });

  it('[PRD-010] includes signals, activity figures and the analysis time', () => {
    const report = scoreProductionReadiness(input({ signals: allSignals() }));
    expect(report.signals.tests.detected).toBe(true);
    expect(report.activity).toEqual({
      daysSinceLastCommit: 3,
      issueResolutionRate: 0.5,
      latestRelease: { tag: 'v1.0.0', daysAgo: 30 }
    });
    expect(report.analyzedAt).toBe(NOW.toISOString());
    expect(report.repository).toBe('acme/widget');
  });
});

describe('analyzeProductionReadiness', () => {
  it('[PRD-009] uses at most 10 API calls and checks the repository first', async () => {
    const github = new FakeGitHub();
    github.addRepo({
      dirs: {
        '': dir('', 'README.md', 'docs/', 'package.json', 'pyproject.toml', 'tests/'),
        docs: dir('docs', 'index.md'),
        '.github': dir('.github', 'dependabot.yml'),
        '.github/workflows': dir('.github/workflows', 'ci.yml')
      },
      files: { 'package.json': '{"devDependencies":{"vitest":"3"}}', 'pyproject.toml': '' },
      commits: [commitDaysAgo(1)],
      release: makeRelease(10)
    });
    const report = await analyzeProductionReadiness(github, 'acme', 'widget', NOW);
    expect(github.calls[0].method).toBe('getRepository');
    expect(github.calls.length).toBeLessThanOrEqual(10);
    expect(report.signals.ci.detected).toBe(true);
    expect(report.signals.dependencyUpdates.detected).toBe(true);
  });

  it('[PRD-009] stops after the first call when the repository does not exist', async () => {
    const github = new FakeGitHub();
    await expect(analyzeProductionReadiness(github, 'ghost', 'nothing')).rejects.toMatchObject({ status: 404 });
    expect(github.calls).toHaveLength(1);
  });
});
