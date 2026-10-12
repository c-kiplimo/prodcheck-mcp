/**
 * MCP Tool: compare_repositories
 * Compare multiple repositories side-by-side
 */

import { CompareRepositoriesInput } from '../schemas.js';
import { GitHubClient } from '../services/github-client.js';
import { ContributorAnalyzer } from '../services/contributor-analyzer.js';
import { ProductionScorer } from '../services/production-scorer.js';

export async function compareRepositories(
  githubClient: GitHubClient,
  contributorAnalyzer: ContributorAnalyzer,
  productionScorer: ProductionScorer,
  input: CompareRepositoriesInput
): Promise<any> {
  // Fetch data for all repositories in parallel
  const comparisons = await Promise.all(
    input.repositories.map(async ({ owner, repo }) => {
      const [
        repository,
        contributorScore,
        productionScore,
        commits
      ] = await Promise.all([
        githubClient.getRepository(owner, repo),
        contributorAnalyzer.analyzeContributorFriendliness(owner, repo),
        productionScorer.checkProductionReadiness(owner, repo),
        githubClient.getCommits(owner, repo, 30)
      ]);

      return {
        repository: {
          fullName: repository.fullName,
          description: repository.description,
          url: repository.url,
          language: repository.language,
          topics: repository.topics
        },
        metrics: {
          stars: repository.stars,
          forks: repository.forks,
          openIssues: repository.openIssues,
          contributors: 0, // Would need to fetch contributors
          recentCommits: commits.length
        },
        scores: {
          contributorFriendliness: contributorScore.overallScore,
          productionReadiness: productionScore.overallScore
        },
        indicators: {
          hasTests: productionScore.indicators.hasTests,
          hasCiCd: productionScore.indicators.hasCiCd,
          hasContributing: contributorScore.indicators.hasContributing,
          hasLicense: repository.license !== null,
          recentActivity: commits.length > 10
        }
      };
    })
  );

  // Calculate rankings
  const rankings = {
    byStars: [...comparisons].sort((a, b) => b.metrics.stars - a.metrics.stars),
    byContributorFriendliness: [...comparisons].sort((a, b) =>
      b.scores.contributorFriendliness - a.scores.contributorFriendliness
    ),
    byProductionReadiness: [...comparisons].sort((a, b) =>
      b.scores.productionReadiness - a.scores.productionReadiness
    ),
    byActivity: [...comparisons].sort((a, b) =>
      b.metrics.recentCommits - a.metrics.recentCommits
    )
  };

  return {
    comparisons,
    rankings,
    summary: generateComparisonSummary(comparisons, rankings)
  };
}

function generateComparisonSummary(comparisons: any[], rankings: any): any {
  return {
    totalRepositories: comparisons.length,
    mostStars: rankings.byStars[0].repository.fullName,
    mostContributorFriendly: rankings.byContributorFriendliness[0].repository.fullName,
    mostProductionReady: rankings.byProductionReadiness[0].repository.fullName,
    mostActive: rankings.byActivity[0].repository.fullName,
    averageScores: {
      contributorFriendliness: Math.round(
        comparisons.reduce((sum, c) => sum + c.scores.contributorFriendliness, 0) / comparisons.length
      ),
      productionReadiness: Math.round(
        comparisons.reduce((sum, c) => sum + c.scores.productionReadiness, 0) / comparisons.length
      )
    }
  };
}

/**
 * Get tool metadata for MCP server
 */
export const compareRepositoriesTool = {
  name: 'compare_repositories',
  description: `Compare multiple GitHub repositories side-by-side.

    Compares 2-5 repositories across multiple dimensions:
    - Basic metrics (stars, forks, issues, commits)
    - Contributor friendliness scores
    - Production readiness scores
    - Key indicators (tests, CI/CD, documentation)
    - Activity levels

    Returns:
    - Detailed comparison for each repository
    - Rankings by different criteria (stars, friendliness, readiness, activity)
    - Summary with top performers in each category
    - Average scores across all repos

    Perfect for:
    - Choosing between alternative libraries/frameworks
    - Evaluating multiple options for a project
    - Understanding relative strengths and weaknesses
    - Making data-driven technology decisions`,
  inputSchema: {
    type: 'object',
    properties: {
      repositories: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            owner: { type: 'string' },
            repo: { type: 'string' }
          },
          required: ['owner', 'repo']
        },
        minItems: 2,
        maxItems: 5,
        description: 'List of repositories to compare (2-5 repositories)'
      }
    },
    required: ['repositories']
  }
};
