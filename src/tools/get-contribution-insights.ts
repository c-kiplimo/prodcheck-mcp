import { hasLabel } from '../analysis/contributor.js';
import { daysBetween, median, ratio, roundOrNull } from '../analysis/scoring.js';
import type { Issue } from '../github/types.js';
import { BEGINNER_LABELS, HELP_WANTED_LABELS } from '../search/query.js';
import { defineTool, repoRefShape } from './shared.js';

const CATEGORIES: Array<{ type: string; description: string; labels: string[] }> = [
  { type: 'good-first-issues', description: 'Suitable for first-time contributors', labels: BEGINNER_LABELS },
  { type: 'help-wanted', description: 'Maintainers are asking for help', labels: HELP_WANTED_LABELS },
  {
    type: 'documentation',
    description: 'Improve the documentation',
    labels: ['documentation', 'docs', 'type: docs', 'kind/documentation']
  },
  { type: 'bugs', description: 'Fix reported bugs', labels: ['bug', 'type: bug', 'kind/bug', 'confirmed bug'] },
  {
    type: 'enhancements',
    description: 'Build new features',
    labels: ['enhancement', 'feature', 'feature request', 'type: feature', 'kind/feature']
  }
];

export const getContributionInsightsTool = defineTool({
  name: 'get_contribution_insights',
  title: 'Get contribution insights',
  description: `Show where and how to contribute to a GitHub repository.

Returns open issues grouped by kind (beginner, help wanted, docs, bugs, features) with example links,
how fast issues close and pull requests merge, the size of the contributor base, recent activity and practical advice.`,
  inputSchema: repoRefShape,
  async handler({ owner, repo }, { github, now }) {
    const today = now();
    const repository = await github.getRepository(owner, repo);
    const [issues, closedPullRequests, contributors, contributorCount, commits] = await Promise.all([
      github.listIssues(owner, repo, 'all', 100),
      github.listPullRequests(owner, repo, 'closed', 50),
      github.listContributors(owner, repo, 20),
      github.countContributors(owner, repo),
      github.listCommits(owner, repo, 100)
    ]);

    const open = issues.filter(i => i.state === 'open');
    const closed = issues.filter(i => i.state === 'closed');
    const daysToClose = closed
      .map(i => (i.closedAt ? daysBetween(i.createdAt, new Date(i.closedAt)) : null))
      .filter((d): d is number => d !== null);

    const humanClosedPRs = closedPullRequests.filter(pr => !pr.isBot);
    const merged = humanClosedPRs.filter(pr => pr.mergedAt !== null);
    const daysToMerge = merged
      .map(pr => daysBetween(pr.createdAt, new Date(pr.mergedAt as string)))
      .filter((d): d is number => d !== null);

    const recentCommits = commits.filter(c => (daysBetween(c.date, today) ?? Infinity) <= 30);
    const recentAuthors = new Set(recentCommits.map(c => c.author));

    const example = (issue: Issue) => ({ number: issue.number, title: issue.title, url: issue.url });
    const opportunities = CATEGORIES.map(category => {
      const matching = open.filter(issue => hasLabel(issue, category.labels));
      // Unassigned issues first: they are the ones a newcomer can pick up.
      const ordered = [...matching].sort((a, b) => a.assignees.length - b.assignees.length);
      return {
        type: category.type,
        description: category.description,
        count: matching.length,
        unassigned: matching.filter(i => i.assignees.length === 0).length,
        examples: ordered.slice(0, 3).map(example)
      };
    }).filter(o => o.count > 0);

    const medianDaysToMerge = median(daysToMerge);
    const isActive = !repository.isArchived && recentCommits.length >= 5;

    const advice: string[] = [];
    if (repository.isArchived) advice.push('The repository is archived and does not accept contributions.');
    const beginner = opportunities.find(o => o.type === 'good-first-issues');
    if (beginner && beginner.unassigned > 0)
      advice.push(`Pick one of the ${beginner.unassigned} unassigned beginner issue(s), and comment before starting.`);
    if (opportunities.some(o => o.type === 'documentation'))
      advice.push('Documentation issues are a low-risk way to learn the codebase.');
    if (medianDaysToMerge !== null && medianDaysToMerge > 30)
      advice.push('Reviews are slow: keep pull requests small and be patient.');
    if (!isActive && !repository.isArchived)
      advice.push('Activity is low: check that maintainers still respond before investing time.');
    if (opportunities.length === 0)
      advice.push('No labelled issues are open. Open an issue describing your idea before writing code.');

    return {
      repository: repository.fullName,
      url: repository.url,
      sample: {
        issues: issues.length,
        closedPullRequests: humanClosedPRs.length,
        note: 'Rates are computed over the 100 most recently updated issues and 50 most recently closed pull requests'
      },
      metrics: {
        openIssues: open.length,
        closedIssues: closed.length,
        medianDaysToCloseIssue: median(daysToClose),
        medianDaysToMergePR: medianDaysToMerge,
        prMergeRate: roundOrNull(ratio(merged.length, humanClosedPRs.length)),
        totalContributors: contributorCount,
        commitsLast30Days: recentCommits.length,
        activeAuthorsLast30Days: recentAuthors.size,
        isActivelyMaintained: isActive
      },
      topContributors: contributors
        .filter(c => !c.isBot)
        .slice(0, 10)
        .map(c => ({ login: c.login, contributions: c.contributions, profileUrl: c.profileUrl })),
      opportunities,
      advice
    };
  }
});
