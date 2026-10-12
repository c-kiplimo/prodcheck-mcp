/**
 * MCP Tool: analyze_contributor_friendliness
 * Scores a repository on how friendly it is to new contributors
 */

import { AnalyzeContributorFriendlinessInput } from '../schemas.js';
import { ContributorAnalyzer } from '../services/contributor-analyzer.js';
import { ContributorFriendlinessScore } from '../types.js';

export async function analyzeContributorFriendliness(
  contributorAnalyzer: ContributorAnalyzer,
  input: AnalyzeContributorFriendlinessInput
): Promise<ContributorFriendlinessScore> {
  return contributorAnalyzer.analyzeContributorFriendliness(input.owner, input.repo);
}

/**
 * Get tool metadata for MCP server
 */
export const analyzeContributorFriendlinessTool = {
  name: 'analyze_contributor_friendliness',
  description: `Analyze how contributor-friendly a GitHub repository is.

    This tool provides a comprehensive score (0-100) based on multiple factors:
    - Documentation quality (README, CONTRIBUTING.md, CODE_OF_CONDUCT.md)
    - Issue management (issue templates, good first issues, open issue count)
    - Community engagement (discussions, code of conduct, activity level)
    - Code quality (linting, PR templates, merge rate)
    - Maintainer responsiveness (response time to issues and PRs)

    Returns:
    - Overall score (0-100)
    - Breakdown of individual category scores
    - Boolean indicators for key features
    - Actionable recommendations for improvement

    Perfect for evaluating whether a project is welcoming to new contributors.`,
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
      }
    },
    required: ['owner', 'repo']
  }
};
