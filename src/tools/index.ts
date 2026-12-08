/**
 * The tool registry. Adding a tool: write its spec in specs/, define it with
 * defineTool(), add it here, and cover each requirement ID in tests.
 */

import {
  analyzeContributorFriendlinessTool,
  checkProductionReadinessTool,
  getProjectLearningPathTool
} from './analysis-tools.js';
import { compareRepositoriesTool } from './compare-repositories.js';
import { findGoodFirstIssuesTool } from './find-good-first-issues.js';
import { findProjectsToContributeTool } from './find-projects-to-contribute.js';
import { findSimilarProjectsTool } from './find-similar-projects.js';
import { findTrendingProjectsTool } from './find-trending-projects.js';
import { getContributionInsightsTool } from './get-contribution-insights.js';
import type { ToolDefinition } from './shared.js';

// Each tool has its own input shape, so the registry stores them under the base type.
export const tools = [
  findTrendingProjectsTool,
  findProjectsToContributeTool,
  findGoodFirstIssuesTool,
  findSimilarProjectsTool,
  analyzeContributorFriendlinessTool,
  checkProductionReadinessTool,
  getProjectLearningPathTool,
  getContributionInsightsTool,
  compareRepositoriesTool
] as unknown as ToolDefinition[];

export type { ToolContext, ToolDefinition } from './shared.js';
