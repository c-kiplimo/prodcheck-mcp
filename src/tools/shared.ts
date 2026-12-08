/**
 * Building blocks shared by tool definitions.
 */

import { z } from 'zod';
import type { GitHubApi, Repository } from '../github/types.js';

export interface ToolContext {
  github: GitHubApi;
  now: () => Date;
}

export interface ToolDefinition<Shape extends z.ZodRawShape = z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  inputSchema: Shape;
  handler: (input: z.infer<z.ZodObject<Shape>>, context: ToolContext) => Promise<object>;
}

/** Identity helper that keeps the handler's input type tied to its schema. */
export function defineTool<Shape extends z.ZodRawShape>(definition: ToolDefinition<Shape>): ToolDefinition<Shape> {
  return definition;
}

// GitHub's own rules: owners are 1-39 alphanumerics or single hyphens; repo names allow . _ -
export const ownerSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/, 'Must be a valid GitHub user or organization name')
  .describe('Repository owner: a GitHub user or organization, e.g. "facebook"');

export const repoSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9._-]{1,100}$/, 'Must be a valid GitHub repository name')
  .refine(name => name !== '.' && name !== '..', 'Must be a valid GitHub repository name')
  .describe('Repository name, e.g. "react"');

export const repoRefShape = { owner: ownerSchema, repo: repoSchema };

export const languagesSchema = z
  .array(z.string().trim().min(1).max(40))
  .max(5)
  .optional()
  .describe('Programming languages; a repository matching any of them qualifies, e.g. ["TypeScript", "Go"]');

export const topicsSchema = z
  .array(z.string().trim().min(1).max(50))
  .max(5)
  .optional()
  .describe(
    'GitHub topics; a repository must have all of them, e.g. ["llm", "rag"]. Free text is normalized ("Machine Learning" -> "machine-learning")'
  );

export interface RepositorySummary {
  fullName: string;
  url: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  topics: string[];
  license: string | null;
  createdAt: string;
  pushedAt: string;
}

export function summarizeRepository(repository: Repository): RepositorySummary {
  return {
    fullName: repository.fullName,
    url: repository.url,
    description: repository.description,
    language: repository.language,
    stars: repository.stars,
    forks: repository.forks,
    openIssues: repository.openIssues,
    topics: repository.topics,
    license: repository.license,
    createdAt: repository.createdAt,
    pushedAt: repository.pushedAt
  };
}
