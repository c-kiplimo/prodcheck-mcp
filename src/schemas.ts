/**
 * Zod schemas for validating MCP tool inputs
 */

import { z } from 'zod';

export const FindProjectsSchema = z.object({
  languages: z.array(z.string()).optional().describe('Programming languages to filter by (e.g., ["TypeScript", "Python"])'),
  topics: z.array(z.string()).optional().describe('GitHub topics to filter by (e.g., ["machine-learning", "web"])'),
  minStars: z.number().int().min(0).optional().describe('Minimum number of stars'),
  maxStars: z.number().int().min(0).optional().describe('Maximum number of stars'),
  hasGoodFirstIssues: z.boolean().optional().describe('Filter for projects with "good first issue" labels'),
  hasContributing: z.boolean().optional().describe('Filter for projects with CONTRIBUTING.md'),
  recentActivity: z.boolean().optional().describe('Filter for projects with activity in last 30 days'),
  limit: z.number().int().min(1).max(100).default(10).describe('Maximum number of results to return')
});

export const AnalyzeContributorFriendlinessSchema = z.object({
  owner: z.string().min(1).describe('Repository owner username or organization'),
  repo: z.string().min(1).describe('Repository name')
});

export const CheckProductionReadinessSchema = z.object({
  owner: z.string().min(1).describe('Repository owner username or organization'),
  repo: z.string().min(1).describe('Repository name')
});

export const FindSimilarProjectsSchema = z.object({
  owner: z.string().min(1).describe('Repository owner username or organization'),
  repo: z.string().min(1).describe('Repository name'),
  limit: z.number().int().min(1).max(50).default(10).describe('Maximum number of similar projects to return')
});

export const GetProjectLearningPathSchema = z.object({
  owner: z.string().min(1).describe('Repository owner username or organization'),
  repo: z.string().min(1).describe('Repository name')
});

export const FindTrendingProjectsSchema = z.object({
  language: z.string().optional().describe('Filter by programming language'),
  since: z.enum(['daily', 'weekly', 'monthly']).default('weekly').describe('Time period for trending'),
  limit: z.number().int().min(1).max(50).default(10).describe('Maximum number of results')
});

export const FindGoodFirstIssuesSchema = z.object({
  languages: z.array(z.string()).optional().describe('Programming languages to filter by'),
  topics: z.array(z.string()).optional().describe('GitHub topics to filter by'),
  limit: z.number().int().min(1).max(100).default(20).describe('Maximum number of issues to return')
});

export const GetContributionInsightsSchema = z.object({
  owner: z.string().min(1).describe('Repository owner username or organization'),
  repo: z.string().min(1).describe('Repository name'),
  username: z.string().min(1).optional().describe('GitHub username to analyze (defaults to authenticated user)')
});

export const CompareRepositoriesSchema = z.object({
  repositories: z.array(z.object({
    owner: z.string().min(1),
    repo: z.string().min(1)
  })).min(2).max(5).describe('List of repositories to compare (2-5 repositories)')
});

export type FindProjectsInput = z.infer<typeof FindProjectsSchema>;
export type AnalyzeContributorFriendlinessInput = z.infer<typeof AnalyzeContributorFriendlinessSchema>;
export type CheckProductionReadinessInput = z.infer<typeof CheckProductionReadinessSchema>;
export type FindSimilarProjectsInput = z.infer<typeof FindSimilarProjectsSchema>;
export type GetProjectLearningPathInput = z.infer<typeof GetProjectLearningPathSchema>;
export type FindTrendingProjectsInput = z.infer<typeof FindTrendingProjectsSchema>;
export type FindGoodFirstIssuesInput = z.infer<typeof FindGoodFirstIssuesSchema>;
export type GetContributionInsightsInput = z.infer<typeof GetContributionInsightsSchema>;
export type CompareRepositoriesInput = z.infer<typeof CompareRepositoriesSchema>;
