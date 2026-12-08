/**
 * Contributor friendliness: how likely is a newcomer's contribution to be
 * welcomed, reviewed and merged?
 */

import type { Commit, GitHubApi, Issue, PullRequest, Repository } from '../github/types.js';
import { BEGINNER_LABELS, HELP_WANTED_LABELS } from '../search/query.js';
import type { Dimension, Grade } from './scoring.js';
import { band, daysBetween, median, ratio, roundOrNull, toGrade, weightedScore } from './scoring.js';
import type { RepoSignals } from './signals.js';
import { detectSignals, fetchFileIndex } from './signals.js';

export type ContributorDimension = 'documentation' | 'onboarding' | 'responsiveness' | 'acceptance' | 'activity';

export interface ContributorReport {
  repository: string;
  url: string;
  overallScore: number;
  grade: Grade;
  dimensions: Record<ContributorDimension, Dimension>;
  stats: {
    goodFirstIssues: number;
    unassignedGoodFirstIssues: number;
    helpWantedIssues: number;
    medianDaysToMerge: number | null;
    prMergeRate: number | null;
    daysSinceLastCommit: number | null;
  };
  recommendations: string[];
  analyzedAt: string;
}

export interface ContributorInput {
  repository: Repository;
  signals: RepoSignals;
  openIssues: Issue[];
  /** Recently closed pull requests. */
  closedPullRequests: PullRequest[];
  commits: Commit[];
  now: Date;
}

export const CONTRIBUTOR_WEIGHTS: Record<ContributorDimension, number> = {
  documentation: 0.25,
  onboarding: 0.2,
  responsiveness: 0.2,
  acceptance: 0.15,
  activity: 0.2
};

export function hasLabel(issue: Issue, labels: string[]): boolean {
  return issue.labels.some(label => labels.includes(label.toLowerCase()));
}

export function scoreContributorFriendliness(input: ContributorInput): ContributorReport {
  const { repository, signals: s, openIssues, closedPullRequests, commits, now } = input;
  const w = CONTRIBUTOR_WEIGHTS;

  const goodFirst = openIssues.filter(i => hasLabel(i, BEGINNER_LABELS));
  const unassignedGoodFirst = goodFirst.filter(i => i.assignees.length === 0);
  const helpWanted = openIssues.filter(i => hasLabel(i, HELP_WANTED_LABELS));

  // Bots (Dependabot, Renovate) merge automatically and would inflate the numbers.
  const humanClosed = closedPullRequests.filter(pr => !pr.isBot);
  const merged = humanClosed.filter(pr => pr.mergedAt !== null);
  const mergeDays = merged
    .map(pr => daysBetween(pr.createdAt, new Date(pr.mergedAt as string)))
    .filter((d): d is number => d !== null);
  const medianDaysToMerge = median(mergeDays);
  const prMergeRate = ratio(merged.length, humanClosed.length);
  const daysSinceLastCommit = commits.length > 0 ? daysBetween(commits[0].date, now) : null;

  const documentation: Dimension = {
    score:
      (s.readme.detected ? 25 : 0) +
      (s.contributing.detected ? 35 : 0) +
      (s.codeOfConduct.detected ? 15 : 0) +
      (s.issueTemplates.detected ? 15 : 0) +
      (s.pullRequestTemplate.detected ? 10 : 0),
    weight: w.documentation,
    findings: [
      s.contributing.detected ? `Contributing guide: ${s.contributing.evidence.join(', ')}` : 'No CONTRIBUTING guide',
      s.codeOfConduct.detected ? 'Code of conduct present' : 'No code of conduct',
      s.issueTemplates.detected ? 'Issue templates present' : 'No issue templates',
      s.pullRequestTemplate.detected ? 'Pull request template present' : 'No pull request template'
    ]
  };

  const onboarding: Dimension = {
    score: (unassignedGoodFirst.length >= 3 ? 80 : unassignedGoodFirst.length > 0 ? 50 : 0) + (helpWanted.length > 0 ? 20 : 0),
    weight: w.onboarding,
    findings: [
      `${goodFirst.length} open beginner-labelled issue(s), ${unassignedGoodFirst.length} unassigned`,
      `${helpWanted.length} open "help wanted" issue(s)`
    ]
  };

  const responsiveness: Dimension = {
    score:
      medianDaysToMerge === null
        ? 0
        : band(
            medianDaysToMerge,
            [
              [2, 100],
              [7, 80],
              [30, 50]
            ],
            25
          ),
    weight: w.responsiveness,
    findings: [
      medianDaysToMerge === null
        ? 'No merged pull requests from people in the recent sample'
        : `Median time to merge: ${medianDaysToMerge} day(s) across ${merged.length} pull request(s)`
    ]
  };

  const acceptance: Dimension = {
    score: prMergeRate === null ? 0 : Math.round(prMergeRate * 100),
    weight: w.acceptance,
    findings: [
      prMergeRate === null
        ? 'No closed pull requests from people in the recent sample'
        : `${Math.round(prMergeRate * 100)}% of ${humanClosed.length} recently closed pull requests were merged`
    ]
  };

  const activity: Dimension = {
    score:
      repository.isArchived || daysSinceLastCommit === null
        ? 0
        : band(
            daysSinceLastCommit,
            [
              [7, 100],
              [30, 80],
              [90, 50],
              [365, 20]
            ],
            0
          ),
    weight: w.activity,
    findings: [
      repository.isArchived
        ? 'Repository is archived and does not accept contributions'
        : `Last commit: ${daysSinceLastCommit === null ? 'none' : `${daysSinceLastCommit} day(s) ago`}`
    ]
  };

  const dimensions = { documentation, onboarding, responsiveness, acceptance, activity };
  const overallScore = weightedScore(dimensions);

  const recommendations: string[] = [];
  if (repository.isArchived) recommendations.push('This repository is archived; look for an active fork or alternative');
  if (!s.contributing.detected) recommendations.push('Maintainers: add a CONTRIBUTING guide');
  if (unassignedGoodFirst.length === 0) recommendations.push('Maintainers: label a few small tasks "good first issue"');
  if (!s.issueTemplates.detected) recommendations.push('Maintainers: add issue templates');
  if (medianDaysToMerge !== null && medianDaysToMerge > 30) {
    recommendations.push('Expect slow reviews: pull requests usually take over a month to merge');
  }
  if (unassignedGoodFirst.length > 0) {
    recommendations.push(`Contributors: start with one of the ${unassignedGoodFirst.length} unassigned beginner issue(s)`);
  }

  return {
    repository: repository.fullName,
    url: repository.url,
    overallScore,
    grade: toGrade(overallScore),
    dimensions,
    stats: {
      goodFirstIssues: goodFirst.length,
      unassignedGoodFirstIssues: unassignedGoodFirst.length,
      helpWantedIssues: helpWanted.length,
      medianDaysToMerge,
      prMergeRate: roundOrNull(prMergeRate),
      daysSinceLastCommit
    },
    recommendations,
    analyzedAt: now.toISOString()
  };
}

export async function analyzeContributorFriendliness(
  github: GitHubApi,
  owner: string,
  repo: string,
  now: Date = new Date()
): Promise<ContributorReport> {
  const repository = await github.getRepository(owner, repo);
  const [index, openIssues, closedPullRequests, commits] = await Promise.all([
    fetchFileIndex(github, owner, repo),
    github.listIssues(owner, repo, 'open', 100),
    github.listPullRequests(owner, repo, 'closed', 50),
    github.listCommits(owner, repo, 30)
  ]);
  const signals = detectSignals(index, repository);
  return scoreContributorFriendliness({ repository, signals, openIssues, closedPullRequests, commits, now });
}
