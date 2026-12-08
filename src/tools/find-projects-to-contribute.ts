import { z } from 'zod';
import { ToolError } from '../errors.js';
import type { GitHubApi, Repository } from '../github/types.js';
import { buildRepoQuery, isoDateDaysAgo } from '../search/query.js';
import { defineTool, languagesSchema, summarizeRepository, topicsSchema } from './shared.js';

const CONTRIBUTING_FILE = /^contributing(\.[a-z]+)?$/i;

async function hasContributingGuide(github: GitHubApi, repository: Repository): Promise<boolean> {
  const [root, dotGithub] = await Promise.all([
    github.listDirectory(repository.owner, repository.name, ''),
    github.listDirectory(repository.owner, repository.name, '.github')
  ]);
  return [...(root ?? []), ...(dotGithub ?? [])].some(entry => entry.type === 'file' && CONTRIBUTING_FILE.test(entry.name));
}

export const findProjectsToContributeTool = defineTool({
  name: 'find_projects_to_contribute_to',
  title: 'Find projects to contribute to',
  description: `Find active open source projects that welcome new contributors.

By default returns repositories with at least one open "good first issue" that were pushed to in the last 90 days,
sorted by stars. Narrow by language, topic, keywords and star range.`,
  inputSchema: {
    languages: languagesSchema,
    topics: topicsSchema,
    keywords: z.string().trim().min(1).max(100).optional().describe('Free-text keywords, e.g. "static site generator"'),
    minStars: z.number().int().min(0).optional().describe('Minimum stars'),
    maxStars: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('Maximum stars; a low cap finds smaller projects where help is more visible'),
    requireGoodFirstIssues: z.boolean().default(true).describe('Only repositories with open "good first issue" issues'),
    requireHelpWanted: z.boolean().default(false).describe('Only repositories with open "help wanted" issues'),
    requireContributingGuide: z
      .boolean()
      .default(false)
      .describe('Only repositories with a CONTRIBUTING guide. Checks each result, so it uses more API calls'),
    activeWithinDays: z.number().int().min(1).max(365).default(90).describe('Only repositories pushed to within this many days'),
    sort: z.enum(['stars', 'updated', 'help-wanted-issues']).default('stars').describe('Sort order'),
    limit: z.number().int().min(1).max(50).default(10).describe('Maximum results (1-50)')
  },
  async handler(input, { github, now }) {
    if (input.minStars !== undefined && input.maxStars !== undefined && input.minStars > input.maxStars) {
      throw new ToolError('INVALID_INPUT', 'minStars must not be greater than maxStars.');
    }
    const query = buildRepoQuery({
      keywords: input.keywords,
      languages: input.languages,
      topics: input.topics,
      minStars: input.minStars,
      maxStars: input.maxStars,
      pushedAfter: isoDateDaysAgo(input.activeWithinDays, now()),
      minGoodFirstIssues: input.requireGoodFirstIssues ? 1 : undefined,
      minHelpWantedIssues: input.requireHelpWanted ? 1 : undefined,
      excludeForks: true
    });

    // Over-fetch when post-filtering so the caller still gets close to `limit` results.
    const perPage = input.requireContributingGuide ? Math.min(input.limit * 2, 50) : input.limit;
    let repositories = await github.searchRepositories(query, { perPage, sort: input.sort });

    if (input.requireContributingGuide) {
      const checks = await Promise.all(repositories.map(repository => hasContributingGuide(github, repository)));
      repositories = repositories.filter((_, i) => checks[i]);
    }
    repositories = repositories.slice(0, input.limit);

    return { query, count: repositories.length, repositories: repositories.map(summarizeRepository) };
  }
});
