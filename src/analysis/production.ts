/**
 * Production readiness: how safe is it to depend on this repository?
 * Scores eight weighted dimensions from file signals and recent activity.
 */

import type { Commit, GitHubApi, Issue, Release, Repository } from '../github/types.js';
import type { Dimension, Grade } from './scoring.js';
import { band, daysBetween, ratio, roundOrNull, toGrade, weightedScore } from './scoring.js';
import type { RepoSignals } from './signals.js';
import { detectSignals, fetchFileIndex } from './signals.js';

export type ProductionDimension =
  'testing' | 'ci' | 'codeQuality' | 'security' | 'maintenance' | 'releases' | 'documentation' | 'dependencies';

export interface Risk {
  severity: 'high' | 'medium' | 'low';
  message: string;
}

export interface ProductionReport {
  repository: string;
  url: string;
  overallScore: number;
  grade: Grade;
  dimensions: Record<ProductionDimension, Dimension>;
  signals: RepoSignals;
  activity: {
    daysSinceLastCommit: number | null;
    issueResolutionRate: number | null;
    latestRelease: { tag: string; daysAgo: number | null } | null;
  };
  risks: Risk[];
  recommendations: string[];
  analyzedAt: string;
}

export interface ProductionInput {
  repository: Repository;
  signals: RepoSignals;
  commits: Commit[];
  /** Recent issues in any state. */
  issues: Issue[];
  latestRelease: Release | null;
  now: Date;
}

export const PRODUCTION_WEIGHTS: Record<ProductionDimension, number> = {
  testing: 0.2,
  ci: 0.15,
  codeQuality: 0.15,
  security: 0.15,
  maintenance: 0.15,
  releases: 0.1,
  documentation: 0.05,
  dependencies: 0.05
};

export function scoreProductionReadiness(input: ProductionInput): ProductionReport {
  const { repository, signals: s, commits, issues, latestRelease, now } = input;
  const w = PRODUCTION_WEIGHTS;

  const daysSinceLastCommit = commits.length > 0 ? daysBetween(commits[0].date, now) : null;
  const closed = issues.filter(i => i.state === 'closed').length;
  const issueResolutionRate = ratio(closed, issues.length);
  const releaseAge = latestRelease ? daysBetween(latestRelease.publishedAt, now) : null;

  const testing: Dimension = {
    score: s.tests.detected ? 100 : 0,
    weight: w.testing,
    findings: [s.tests.detected ? `Tests found: ${s.tests.evidence.join(', ')}` : 'No test directory or test runner config found']
  };

  const ci: Dimension = {
    score: s.ci.detected ? 100 : 0,
    weight: w.ci,
    findings: [s.ci.detected ? `CI configured: ${s.ci.evidence.join(', ')}` : 'No CI configuration found']
  };

  const codeQuality: Dimension = {
    score: (s.linting.detected ? 40 : 0) + (s.formatting.detected ? 20 : 0) + (s.typeChecking.detected ? 40 : 0),
    weight: w.codeQuality,
    findings: [
      s.linting.detected ? `Linter: ${s.linting.evidence.join(', ')}` : 'No linter config found',
      s.formatting.detected ? `Formatter: ${s.formatting.evidence.join(', ')}` : 'No formatter config found',
      s.typeChecking.detected ? `Type checking: ${s.typeChecking.evidence.join(', ')}` : 'No static type checking found'
    ]
  };

  const security: Dimension = {
    score:
      (s.securityPolicy.detected ? 30 : 0) + (s.dependencyUpdates.detected ? 35 : 0) + (s.securityScanning.detected ? 35 : 0),
    weight: w.security,
    findings: [
      s.securityPolicy.detected ? 'Security policy published' : 'No SECURITY policy',
      s.dependencyUpdates.detected
        ? `Automated dependency updates: ${s.dependencyUpdates.evidence.join(', ')}`
        : 'No Dependabot or Renovate config',
      s.securityScanning.detected
        ? `Security scanning: ${s.securityScanning.evidence.join(', ')}`
        : 'No security scanning workflow'
    ]
  };

  const recencyScore =
    daysSinceLastCommit === null
      ? 0
      : band(
          daysSinceLastCommit,
          [
            [30, 60],
            [90, 40],
            [365, 20]
          ],
          0
        );
  const resolutionScore = issueResolutionRate === null ? 20 : Math.round(issueResolutionRate * 40);
  const maintenance: Dimension = {
    score: repository.isArchived ? 0 : recencyScore + resolutionScore,
    weight: w.maintenance,
    findings: [
      repository.isArchived
        ? 'Repository is archived'
        : `Last commit: ${daysSinceLastCommit === null ? 'none' : `${daysSinceLastCommit} day(s) ago`}`,
      issueResolutionRate === null
        ? 'No issues to measure resolution'
        : `${Math.round(issueResolutionRate * 100)}% of the ${issues.length} most recently updated issues are closed`
    ]
  };

  const releaseScore = latestRelease ? (releaseAge !== null && releaseAge <= 365 ? 60 : 40) : 0;
  const releases: Dimension = {
    score: releaseScore + (s.changelog.detected ? 40 : 0),
    weight: w.releases,
    findings: [
      latestRelease
        ? `Latest release ${latestRelease.tagName}${releaseAge === null ? '' : `, ${releaseAge} day(s) ago`}`
        : 'No GitHub releases',
      s.changelog.detected ? `Changelog: ${s.changelog.evidence.join(', ')}` : 'No changelog'
    ]
  };

  const documentation: Dimension = {
    score: (s.readme.detected ? 40 : 0) + (s.docs.detected ? 30 : 0) + (s.license.detected ? 30 : 0),
    weight: w.documentation,
    findings: [
      s.readme.detected ? 'README present' : 'No README',
      s.docs.detected ? `Docs: ${s.docs.evidence.join(', ')}` : 'No docs directory or docs site config',
      s.license.detected ? `License: ${s.license.evidence.join(', ')}` : 'No license'
    ]
  };

  const dependencies: Dimension = {
    score: (s.lockfile.detected ? 50 : 0) + (s.dependencyUpdates.detected ? 50 : 0),
    weight: w.dependencies,
    findings: [
      s.lockfile.detected ? `Lockfile: ${s.lockfile.evidence.join(', ')}` : 'No lockfile (normal for some libraries)',
      s.dependencyUpdates.detected ? 'Dependency updates automated' : 'Dependency updates not automated'
    ]
  };

  const dimensions = { testing, ci, codeQuality, security, maintenance, releases, documentation, dependencies };
  const overallScore = weightedScore(dimensions);

  return {
    repository: repository.fullName,
    url: repository.url,
    overallScore,
    grade: toGrade(overallScore),
    dimensions,
    signals: s,
    activity: {
      daysSinceLastCommit,
      issueResolutionRate: roundOrNull(issueResolutionRate),
      latestRelease: latestRelease ? { tag: latestRelease.tagName, daysAgo: releaseAge } : null
    },
    risks: identifyRisks(repository, s, daysSinceLastCommit),
    recommendations: recommend(s, latestRelease),
    analyzedAt: input.now.toISOString()
  };
}

function identifyRisks(repository: Repository, s: RepoSignals, daysSinceLastCommit: number | null): Risk[] {
  const risks: Risk[] = [];
  if (repository.isArchived)
    risks.push({ severity: 'high', message: 'Archived: the project receives no further updates or security fixes' });
  if (!s.license.detected) risks.push({ severity: 'high', message: 'No license: you have no legal right to use the code' });
  if (!s.tests.detected) risks.push({ severity: 'high', message: 'No tests detected: regressions may ship unnoticed' });
  if (daysSinceLastCommit === null || daysSinceLastCommit > 365) {
    risks.push({ severity: 'high', message: 'No commits in over a year: the project may be abandoned' });
  } else if (daysSinceLastCommit > 90) {
    risks.push({ severity: 'medium', message: 'No commits in the last 90 days' });
  }
  if (!s.ci.detected) risks.push({ severity: 'medium', message: 'No CI: changes are not verified automatically' });
  if (!s.securityPolicy.detected)
    risks.push({ severity: 'low', message: 'No security policy: unclear how to report vulnerabilities' });
  if (!s.dependencyUpdates.detected && !s.securityScanning.detected) {
    risks.push({ severity: 'low', message: 'No automated dependency updates or security scanning' });
  }
  return risks;
}

function recommend(s: RepoSignals, latestRelease: Release | null): string[] {
  const out: string[] = [];
  if (!s.tests.detected) out.push('Add an automated test suite');
  if (!s.ci.detected) out.push('Run tests on every pull request with CI (for example GitHub Actions)');
  if (!s.license.detected) out.push('Add an open source license');
  if (!s.linting.detected) out.push('Add a linter to enforce consistent, safe code');
  if (!s.typeChecking.detected) out.push('Adopt static type checking (TypeScript, mypy or similar)');
  if (!s.dependencyUpdates.detected) out.push('Automate dependency updates with Dependabot or Renovate');
  if (!s.securityScanning.detected) out.push('Add security scanning such as CodeQL');
  if (!s.securityPolicy.detected) out.push('Publish a SECURITY.md describing how to report vulnerabilities');
  if (!latestRelease) out.push('Publish versioned GitHub releases');
  if (!s.changelog.detected) out.push('Keep a CHANGELOG');
  return out;
}

export async function analyzeProductionReadiness(
  github: GitHubApi,
  owner: string,
  repo: string,
  now: Date = new Date()
): Promise<ProductionReport> {
  const repository = await github.getRepository(owner, repo);
  const [index, commits, issues, latestRelease] = await Promise.all([
    fetchFileIndex(github, owner, repo),
    github.listCommits(owner, repo, 30),
    github.listIssues(owner, repo, 'all', 100),
    github.getLatestRelease(owner, repo)
  ]);
  const signals = detectSignals(index, repository);
  return scoreProductionReadiness({ repository, signals, commits, issues, latestRelease, now });
}
