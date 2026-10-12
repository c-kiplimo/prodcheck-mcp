/**
 * MCP Tool: get_contribution_insights
 * Analyze contribution patterns and opportunities in a repository
 */

import { GetContributionInsightsInput } from '../schemas.js';
import { GitHubClient } from '../services/github-client.js';

export async function getContributionInsights(
  githubClient: GitHubClient,
  input: GetContributionInsightsInput
): Promise<any> {
  const [
    repository,
    issues,
    pullRequests,
    contributors,
    commits
  ] = await Promise.all([
    githubClient.getRepository(input.owner, input.repo),
    githubClient.getIssues(input.owner, input.repo, 'all', 100),
    githubClient.getPullRequests(input.owner, input.repo, 'all', 50),
    githubClient.getContributors(input.owner, input.repo, 50),
    githubClient.getCommits(input.owner, input.repo, 100)
  ]);

  // Calculate metrics
  const openIssues = issues.filter(i => i.state === 'open');
  const closedIssues = issues.filter(i => i.state === 'closed');
  const mergedPRs = pullRequests.filter(pr => pr.mergedAt !== null);

  // Calculate average times
  const avgTimeToClose = calculateAverageTimeToClose(closedIssues);
  const avgTimeToMerge = calculateAverageTimeToMerge(mergedPRs);

  // Identify contribution opportunities
  const opportunities = identifyOpportunities(openIssues, repository);

  // Contribution patterns
  const contributionPatterns = analyzeContributionPatterns(commits, contributors);

  return {
    repository: {
      name: repository.fullName,
      description: repository.description,
      stars: repository.stars,
      forks: repository.forks,
      language: repository.language
    },
    metrics: {
      totalIssues: issues.length,
      openIssues: openIssues.length,
      closedIssues: closedIssues.length,
      totalPRs: pullRequests.length,
      mergedPRs: mergedPRs.length,
      totalContributors: contributors.length,
      avgTimeToCloseIssue: avgTimeToClose,
      avgTimeToMergePR: avgTimeToMerge,
      issueResolutionRate: closedIssues.length / issues.length,
      prMergeRate: mergedPRs.length / pullRequests.length
    },
    opportunities,
    contributionPatterns,
    recommendations: generateRecommendations(opportunities, contributionPatterns)
  };
}

function calculateAverageTimeToClose(closedIssues: any[]): number | null {
  if (closedIssues.length === 0) return null;

  const times = closedIssues
    .map(issue => {
      const created = new Date(issue.createdAt).getTime();
      const closed = new Date(issue.updatedAt).getTime();
      return (closed - created) / (1000 * 60 * 60 * 24); // days
    });

  return Math.round(times.reduce((a, b) => a + b, 0) / times.length);
}

function calculateAverageTimeToMerge(mergedPRs: any[]): number | null {
  if (mergedPRs.length === 0) return null;

  const times = mergedPRs
    .filter(pr => pr.mergedAt)
    .map(pr => {
      const created = new Date(pr.createdAt).getTime();
      const merged = new Date(pr.mergedAt!).getTime();
      return (merged - created) / (1000 * 60 * 60 * 24); // days
    });

  if (times.length === 0) return null;
  return Math.round(times.reduce((a, b) => a + b, 0) / times.length);
}

function identifyOpportunities(openIssues: any[], _repository: any): any[] {
  const opportunities = [];

  // Good first issues
  const goodFirstIssues = openIssues.filter(issue =>
    issue.labels.some((l: string) => l.toLowerCase().includes('good first issue'))
  );

  if (goodFirstIssues.length > 0) {
    opportunities.push({
      type: 'good-first-issues',
      count: goodFirstIssues.length,
      description: 'Issues marked as suitable for first-time contributors'
    });
  }

  // Documentation issues
  const docIssues = openIssues.filter(issue =>
    issue.labels.some((l: string) => l.toLowerCase().includes('documentation'))
  );

  if (docIssues.length > 0) {
    opportunities.push({
      type: 'documentation',
      count: docIssues.length,
      description: 'Help improve project documentation'
    });
  }

  // Bug fixes
  const bugIssues = openIssues.filter(issue =>
    issue.labels.some((l: string) => l.toLowerCase().includes('bug'))
  );

  if (bugIssues.length > 0) {
    opportunities.push({
      type: 'bug-fixes',
      count: bugIssues.length,
      description: 'Fix reported bugs'
    });
  }

  // Feature requests
  const featureIssues = openIssues.filter(issue =>
    issue.labels.some((l: string) =>
      l.toLowerCase().includes('feature') || l.toLowerCase().includes('enhancement')
    )
  );

  if (featureIssues.length > 0) {
    opportunities.push({
      type: 'features',
      count: featureIssues.length,
      description: 'Implement new features or enhancements'
    });
  }

  return opportunities;
}

function analyzeContributionPatterns(commits: any[], contributors: any[]): any {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const recentCommits = commits.filter(c => new Date(c.date) > thirtyDaysAgo);

  return {
    commitFrequency: `${recentCommits.length} commits in last 30 days`,
    activeContributors: contributors.slice(0, 10).map(c => ({
      username: c.login,
      contributions: c.contributions
    })),
    topContributors: contributors.slice(0, 3).map(c => c.login),
    isActivelyMaintained: recentCommits.length > 5
  };
}

function generateRecommendations(opportunities: any[], patterns: any): string[] {
  const recommendations = [];

  if (opportunities.some(o => o.type === 'good-first-issues')) {
    recommendations.push('Start with a "good first issue" to get familiar with the codebase');
  }

  if (opportunities.some(o => o.type === 'documentation')) {
    recommendations.push('Documentation improvements are always welcome and a great way to start');
  }

  if (patterns.isActivelyMaintained) {
    recommendations.push('This project is actively maintained - your contributions will likely get attention');
  } else {
    recommendations.push('Lower activity - contributions may take longer to review');
  }

  if (opportunities.length === 0) {
    recommendations.push('Consider creating your own issue for a feature you\'d like to see');
  }

  return recommendations;
}

/**
 * Get tool metadata for MCP server
 */
export const getContributionInsightsTool = {
  name: 'get_contribution_insights',
  description: `Get detailed insights about contribution opportunities in a repository.

    Analyzes:
    - Issue and PR metrics
    - Average resolution/merge times
    - Contribution opportunities by type (bugs, features, docs, good first issues)
    - Contribution patterns and activity levels
    - Top contributors and their activity

    Returns actionable recommendations for how to contribute effectively.

    Useful for:
    - Planning your first contribution
    - Understanding project health and maintainer responsiveness
    - Identifying the types of contributions needed
    - Gauging how welcome contributions are`,
  inputSchema: {
    type: 'object',
    properties: {
      owner: {
        type: 'string',
        description: 'Repository owner username or organization'
      },
      repo: {
        type: 'string',
        description: 'Repository name'
      },
      username: {
        type: 'string',
        description: 'GitHub username to analyze (optional, defaults to authenticated user)'
      }
    },
    required: ['owner', 'repo']
  }
};
