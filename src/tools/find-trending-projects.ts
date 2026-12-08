import { z } from 'zod';
import { daysBetween } from '../analysis/scoring.js';
import { buildRepoQuery, isoDateDaysAgo } from '../search/query.js';
import { defineTool, summarizeRepository, topicsSchema } from './shared.js';

const PERIOD_DAYS = { daily: 1, weekly: 7, monthly: 30 } as const;

export const findTrendingProjectsTool = defineTool({
  name: 'find_trending_projects',
  title: 'Find trending projects',
  description: `Discover what people are building right now, optionally within a topic or keyword area.

- scope "new" (default): repositories created in the period, ranked by stars gained per day.
- scope "active": any repository pushed to in the period, ranked by stars. Shows established projects with current work.

Examples: topics ["llm"] for what people build with LLMs; query "vector database" with language "Rust".`,
  inputSchema: {
    topics: topicsSchema,
    query: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional()
      .describe('Free-text keywords matched against repository name, description and topics, e.g. "vector database"'),
    language: z.string().trim().min(1).max(40).optional().describe('Programming language, e.g. "Python"'),
    scope: z
      .enum(['new', 'active'])
      .default('new')
      .describe('"new": repositories created in the period. "active": any repository pushed to in the period'),
    since: z.enum(['daily', 'weekly', 'monthly']).default('weekly').describe('Time period'),
    limit: z.number().int().min(1).max(50).default(10).describe('Maximum results (1-50)')
  },
  async handler(input, { github, now }) {
    const today = now();
    const since = isoDateDaysAgo(PERIOD_DAYS[input.since], today);
    const query = buildRepoQuery({
      keywords: input.query,
      languages: input.language ? [input.language] : [],
      topics: input.topics,
      minStars: 10,
      createdAfter: input.scope === 'new' ? since : undefined,
      pushedAfter: input.scope === 'active' ? since : undefined
    });
    const repositories = await github.searchRepositories(query, { perPage: input.limit });

    const projects = repositories.map(repository => {
      const ageDays = Math.max(1, daysBetween(repository.createdAt, today) ?? 1);
      const starsPerDay = Math.round((repository.stars / ageDays) * 10) / 10;
      const daysSincePush = daysBetween(repository.pushedAt, today) ?? 0;
      return {
        ...summarizeRepository(repository),
        starsPerDay,
        reason:
          input.scope === 'new'
            ? `Created ${ageDays} day(s) ago, about ${starsPerDay} stars/day`
            : `${repository.stars} stars, last pushed ${daysSincePush === 0 ? 'today' : `${daysSincePush} day(s) ago`}`
      };
    });
    if (input.scope === 'new') projects.sort((a, b) => b.starsPerDay - a.starsPerDay);

    return { scope: input.scope, period: input.since, since, query, count: projects.length, projects };
  }
});
