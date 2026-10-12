/**
 * MCP Tool: find_trending_projects
 * Discover currently trending GitHub repositories
 */

import { FindTrendingProjectsInput } from '../schemas.js';
import { GitHubClient } from '../services/github-client.js';
import { TrendingProject } from '../types.js';

export async function findTrendingProjects(
  githubClient: GitHubClient,
  input: FindTrendingProjectsInput
): Promise<{projects: TrendingProject[]; period: string}> {
  // Calculate date range based on period
  const now = new Date();
  const since = new Date();

  switch (input.since) {
    case 'daily':
      since.setDate(now.getDate() - 1);
      break;
    case 'weekly':
      since.setDate(now.getDate() - 7);
      break;
    case 'monthly':
      since.setDate(now.getDate() - 30);
      break;
  }

  const sinceStr = since.toISOString().split('T')[0];

  // Build search query for trending repos
  const queryParts = [
    `created:>${sinceStr}`,
    'stars:>10',
    'archived:false',
    'is:public'
  ];

  if (input.language) {
    queryParts.push(`language:${input.language}`);
  }

  const query = queryParts.join(' ');
  const repositories = await githubClient.searchRepositories(query, input.limit);

  // Convert to trending projects with growth metrics
  const projects: TrendingProject[] = repositories.map(repo => {
    const ageInDays = (now.getTime() - new Date(repo.createdAt).getTime()) / (1000 * 60 * 60 * 24);
    const starsPerDay = repo.stars / Math.max(ageInDays, 1);

    return {
      repository: repo,
      trendingScore: Math.min(Math.round(starsPerDay * 10), 100),
      growthMetrics: {
        starGrowth: Math.round(starsPerDay),
        forkGrowth: Math.round(repo.forks / Math.max(ageInDays, 1)),
        contributorGrowth: 0 // Would need contributor history
      },
      reason: `Gaining ${Math.round(starsPerDay)} stars/day`
    };
  });

  // Sort by trending score
  projects.sort((a, b) => b.trendingScore - a.trendingScore);

  return {
    projects,
    period: input.since
  };
}

/**
 * Get tool metadata for MCP server
 */
export const findTrendingProjectsTool = {
  name: 'find_trending_projects',
  description: `Discover trending GitHub repositories by time period.

    Find repositories that are currently gaining traction in the open source community.
    Useful for staying updated on emerging projects and technologies.

    Parameters:
    - language: Filter by programming language (optional)
    - since: Time period - 'daily', 'weekly', or 'monthly' (default: weekly)
    - limit: Maximum results to return (default: 10, max: 50)

    Returns trending projects with growth metrics and trending scores.`,
  inputSchema: {
    type: 'object',
    properties: {
      language: {
        type: 'string',
        description: 'Filter by programming language'
      },
      since: {
        type: 'string',
        enum: ['daily', 'weekly', 'monthly'],
        description: 'Time period for trending',
        default: 'weekly'
      },
      limit: {
        type: 'number',
        description: 'Maximum number of results (default: 10, max: 50)',
        default: 10
      }
    }
  }
};
