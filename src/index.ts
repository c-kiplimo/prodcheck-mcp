#!/usr/bin/env node

/**
 * prodcheck-mcp - MCP Server for GitHub Repository Analysis
 *
 * This server provides tools for:
 * - Contributor Discovery: Find and analyze beginner-friendly projects
 * - Project Discovery & Learning: Explore similar projects and learning paths
 * - Production Readiness: Evaluate repository production readiness
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool
} from '@modelcontextprotocol/sdk/types.js';
import * as dotenv from 'dotenv';

// Services
import { CacheService } from './services/cache-service.js';
import { GitHubClient } from './services/github-client.js';
import { ContributorAnalyzer } from './services/contributor-analyzer.js';
import { ProductionScorer } from './services/production-scorer.js';
import { LearningAnalyzer } from './services/learning-analyzer.js';

// Tools
import { findProjectsToContribute, findProjectsToContributeTool } from './tools/find-projects-to-contribute.js';
import { analyzeContributorFriendliness, analyzeContributorFriendlinessTool } from './tools/analyze-contributor-friendliness.js';
import { checkProductionReadiness, checkProductionReadinessTool } from './tools/check-production-readiness.js';
import { findTrendingProjects, findTrendingProjectsTool } from './tools/find-trending-projects.js';
import { findSimilarProjects, findSimilarProjectsTool } from './tools/find-similar-projects.js';
import { getProjectLearningPath, getProjectLearningPathTool } from './tools/get-project-learning-path.js';
import { findGoodFirstIssues, findGoodFirstIssuesTool } from './tools/find-good-first-issues.js';
import { getContributionInsights, getContributionInsightsTool } from './tools/get-contribution-insights.js';
import { compareRepositories, compareRepositoriesTool } from './tools/compare-repositories.js';

// Schemas
import {
  FindProjectsSchema,
  AnalyzeContributorFriendlinessSchema,
  CheckProductionReadinessSchema,
  FindTrendingProjectsSchema,
  FindSimilarProjectsSchema,
  GetProjectLearningPathSchema,
  FindGoodFirstIssuesSchema,
  GetContributionInsightsSchema,
  CompareRepositoriesSchema
} from './schemas.js';

// Load environment variables
dotenv.config();

// Validate environment
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
if (!GITHUB_TOKEN) {
  console.error('Error: GITHUB_TOKEN environment variable is required');
  console.error('Please set it in your .env file or environment');
  console.error('Generate a token at: https://github.com/settings/tokens');
  process.exit(1);
}

const CACHE_TTL = parseInt(process.env.CACHE_TTL_SECONDS || '3600');
const CACHE_CHECK_PERIOD = parseInt(process.env.CACHE_CHECK_PERIOD_SECONDS || '600');

/**
 * Initialize services
 */
const cache = new CacheService(CACHE_TTL, CACHE_CHECK_PERIOD);
const githubClient = new GitHubClient(GITHUB_TOKEN, cache);
const contributorAnalyzer = new ContributorAnalyzer(githubClient);
const productionScorer = new ProductionScorer(githubClient);
const learningAnalyzer = new LearningAnalyzer(githubClient);

/**
 * Define all available tools
 */
const tools: Tool[] = [
  findProjectsToContributeTool as Tool,
  analyzeContributorFriendlinessTool as Tool,
  checkProductionReadinessTool as Tool,
  findTrendingProjectsTool as Tool,
  findSimilarProjectsTool as Tool,
  getProjectLearningPathTool as Tool,
  findGoodFirstIssuesTool as Tool,
  getContributionInsightsTool as Tool,
  compareRepositoriesTool as Tool
];

/**
 * Create MCP server
 */
const server = new Server(
  {
    name: 'prodcheck-mcp',
    version: '1.0.0'
  },
  {
    capabilities: {
      tools: {}
    }
  }
);

/**
 * Handle tool listing
 */
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools
  };
});

/**
 * Handle tool execution
 */
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'find_projects_to_contribute_to': {
        const input = FindProjectsSchema.parse(args);
        const result = await findProjectsToContribute(githubClient, input);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };
      }

      case 'analyze_contributor_friendliness': {
        const input = AnalyzeContributorFriendlinessSchema.parse(args);
        const result = await analyzeContributorFriendliness(contributorAnalyzer, input);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };
      }

      case 'check_production_readiness': {
        const input = CheckProductionReadinessSchema.parse(args);
        const result = await checkProductionReadiness(productionScorer, input);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };
      }

      case 'find_trending_projects': {
        const input = FindTrendingProjectsSchema.parse(args);
        const result = await findTrendingProjects(githubClient, input);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };
      }

      case 'find_similar_projects': {
        const input = FindSimilarProjectsSchema.parse(args);
        const result = await findSimilarProjects(learningAnalyzer, input);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };
      }

      case 'get_project_learning_path': {
        const input = GetProjectLearningPathSchema.parse(args);
        const result = await getProjectLearningPath(learningAnalyzer, input);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };
      }

      case 'find_good_first_issues': {
        const input = FindGoodFirstIssuesSchema.parse(args);
        const result = await findGoodFirstIssues(githubClient, input);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };
      }

      case 'get_contribution_insights': {
        const input = GetContributionInsightsSchema.parse(args);
        const result = await getContributionInsights(githubClient, input);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };
      }

      case 'compare_repositories': {
        const input = CompareRepositoriesSchema.parse(args);
        const result = await compareRepositories(
          githubClient,
          contributorAnalyzer,
          productionScorer,
          input
        );
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error: any) {
    console.error(`Error executing tool ${name}:`, error);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            error: error.message || 'Unknown error occurred',
            tool: name,
            timestamp: new Date().toISOString()
          }, null, 2)
        }
      ],
      isError: true
    };
  }
});

/**
 * Error handling
 */
server.onerror = (error) => {
  console.error('[MCP Error]', error);
};

process.on('SIGINT', async () => {
  console.log('\nShutting down prodcheck-mcp server...');
  await server.close();
  process.exit(0);
});

/**
 * Start the server
 */
async function main() {
  console.error('Starting prodcheck-mcp server...');
  console.error(`Cache TTL: ${CACHE_TTL}s`);
  console.error(`Available tools: ${tools.length}`);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('prodcheck-mcp server running on stdio');
  console.error('Ready to receive requests');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
