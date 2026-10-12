/**
 * MCP Tool: find_projects_to_contribute_to
 * Discovers beginner-friendly open source projects based on criteria
 */

import { FindProjectsInput } from '../schemas.js';
import { GitHubClient } from '../services/github-client.js';
import { Repository } from '../types.js';

export async function findProjectsToContribute(
  githubClient: GitHubClient,
  input: FindProjectsInput
): Promise<{repositories: Repository[]; totalFound: number}> {
  // Build search query
  const queryParts: string[] = [];

  // Language filters
  if (input.languages && input.languages.length > 0) {
    const langQuery = input.languages.map(lang => `language:${lang}`).join(' OR ');
    if (input.languages.length > 1) {
      queryParts.push(`(${langQuery})`);
    } else {
      queryParts.push(langQuery);
    }
  }

  // Topic filters
  if (input.topics && input.topics.length > 0) {
    input.topics.forEach(topic => {
      queryParts.push(`topic:${topic}`);
    });
  }

  // Star filters
  if (input.minStars !== undefined || input.maxStars !== undefined) {
    const min = input.minStars ?? 0;
    const max = input.maxStars ?? 999999;
    queryParts.push(`stars:${min}..${max}`);
  }

  // Good first issues filter
  if (input.hasGoodFirstIssues) {
    queryParts.push('good-first-issues:>0');
  }

  // Contributing guide filter
  if (input.hasContributing) {
    queryParts.push('contributing:true');
  }

  // Recent activity filter (pushed in last 30 days)
  if (input.recentActivity) {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const dateStr = thirtyDaysAgo.toISOString().split('T')[0];
    queryParts.push(`pushed:>${dateStr}`);
  }

  // Exclude archived repositories
  queryParts.push('archived:false');

  // Ensure public repositories
  queryParts.push('is:public');

  const query = queryParts.join(' ');
  const repositories = await githubClient.searchRepositories(query, input.limit);

  return {
    repositories,
    totalFound: repositories.length
  };
}

/**
 * Get tool metadata for MCP server
 */
export const findProjectsToContributeTool = {
  name: 'find_projects_to_contribute_to',
  description: `Discover beginner-friendly open source projects to contribute to based on your preferences.

    Filters available:
    - languages: Filter by programming languages (e.g., ["TypeScript", "Python"])
    - topics: Filter by GitHub topics (e.g., ["machine-learning", "web"])
    - minStars/maxStars: Filter by repository popularity
    - hasGoodFirstIssues: Find projects with "good first issue" labels
    - hasContributing: Find projects with CONTRIBUTING.md guide
    - recentActivity: Only show projects active in last 30 days

    Returns a list of repositories with metadata including stars, language, description, and open issues.`,
  inputSchema: {
    type: 'object',
    properties: {
      languages: {
        type: 'array',
        items: { type: 'string' },
        description: 'Programming languages to filter by (e.g., ["TypeScript", "Python"])'
      },
      topics: {
        type: 'array',
        items: { type: 'string' },
        description: 'GitHub topics to filter by (e.g., ["machine-learning", "web"])'
      },
      minStars: {
        type: 'number',
        description: 'Minimum number of stars'
      },
      maxStars: {
        type: 'number',
        description: 'Maximum number of stars'
      },
      hasGoodFirstIssues: {
        type: 'boolean',
        description: 'Filter for projects with "good first issue" labels'
      },
      hasContributing: {
        type: 'boolean',
        description: 'Filter for projects with CONTRIBUTING.md'
      },
      recentActivity: {
        type: 'boolean',
        description: 'Filter for projects with activity in last 30 days'
      },
      limit: {
        type: 'number',
        description: 'Maximum number of results to return (default: 10, max: 100)',
        default: 10
      }
    }
  }
};
