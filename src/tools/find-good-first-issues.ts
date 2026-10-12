/**
 * MCP Tool: find_good_first_issues
 * Discover beginner-friendly issues across GitHub
 */

import { FindGoodFirstIssuesInput } from '../schemas.js';
import { GitHubClient } from '../services/github-client.js';
import { Issue } from '../types.js';

export async function findGoodFirstIssues(
  githubClient: GitHubClient,
  input: FindGoodFirstIssuesInput
): Promise<{issues: Issue[]; totalFound: number}> {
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

  const query = queryParts.join(' ');
  const issues = await githubClient.searchGoodFirstIssues(query, input.limit);

  return {
    issues,
    totalFound: issues.length
  };
}

/**
 * Get tool metadata for MCP server
 */
export const findGoodFirstIssuesTool = {
  name: 'find_good_first_issues',
  description: `Find beginner-friendly "good first issue" tasks across GitHub.

    Searches for open issues labeled as "good first issue" that are:
    - Suitable for newcomers to the project
    - Usually well-documented
    - Focused on smaller, self-contained changes
    - Great for making your first contribution

    Filters:
    - languages: Filter by programming languages
    - topics: Filter by GitHub topics
    - limit: Maximum number of issues to return

    Returns list of issues with full details including:
    - Title and description
    - Repository information
    - Labels and assignees
    - Comment count (indicates community engagement)
    - Creation and update dates

    Perfect for finding your first open source contribution!`,
  inputSchema: {
    type: 'object',
    properties: {
      languages: {
        type: 'array',
        items: { type: 'string' },
        description: 'Programming languages to filter by'
      },
      topics: {
        type: 'array',
        items: { type: 'string' },
        description: 'GitHub topics to filter by'
      },
      limit: {
        type: 'number',
        description: 'Maximum number of issues to return (default: 20, max: 100)',
        default: 20
      }
    }
  }
};
