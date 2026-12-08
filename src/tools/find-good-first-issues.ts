import { z } from 'zod';
import { daysBetween } from '../analysis/scoring.js';
import { BEGINNER_LABELS, HELP_WANTED_LABELS, buildIssueQuery, buildRepoQuery, isoDateDaysAgo } from '../search/query.js';
import { defineTool, languagesSchema, topicsSchema } from './shared.js';

const MAX_TOPIC_REPOSITORIES = 10;

export const findGoodFirstIssuesTool = defineTool({
  name: 'find_good_first_issues',
  title: 'Find good first issues',
  description: `Find open, beginner-friendly issues across GitHub.

Matches common beginner labels ("good first issue", "good-first-issue", "beginner", "easy"), optionally "help wanted" too.
By default skips assigned issues and issues untouched for 90 days.

GitHub's issue search cannot filter by topic, so with topics the tool first finds up to ${MAX_TOPIC_REPOSITORIES}
matching repositories that have beginner issues, then searches issues within them.`,
  inputSchema: {
    languages: languagesSchema,
    topics: topicsSchema,
    repositories: z
      .array(
        z
          .string()
          .trim()
          .regex(/^[\w.-]+\/[\w.-]+$/, 'Use the form "owner/repo"')
      )
      .max(10)
      .optional()
      .describe('Limit the search to these repositories, e.g. ["vitejs/vite"]'),
    includeHelpWanted: z.boolean().default(false).describe('Also match "help wanted" issues'),
    unassignedOnly: z.boolean().default(true).describe('Skip issues someone is already assigned to'),
    updatedWithinDays: z.number().int().min(1).max(365).default(90).describe('Skip issues not updated within this many days'),
    limit: z.number().int().min(1).max(50).default(20).describe('Maximum results (1-50)')
  },
  async handler(input, { github, now }) {
    const today = now();
    let repositories = input.repositories ?? [];
    let resolvedFromTopics: string[] | undefined;

    if (input.topics && input.topics.length > 0 && repositories.length === 0) {
      const repoQuery = buildRepoQuery({ topics: input.topics, languages: input.languages, minGoodFirstIssues: 1 });
      const matches = await github.searchRepositories(repoQuery, { perPage: MAX_TOPIC_REPOSITORIES, sort: 'stars' });
      resolvedFromTopics = matches.map(r => r.fullName);
      if (resolvedFromTopics.length === 0) {
        return {
          query: repoQuery,
          count: 0,
          issues: [],
          note: 'No repositories with these topics have open beginner issues. Try fewer or broader topics.'
        };
      }
      repositories = resolvedFromTopics;
    }

    const query = buildIssueQuery({
      labels: input.includeHelpWanted ? [...BEGINNER_LABELS, ...HELP_WANTED_LABELS] : BEGINNER_LABELS,
      // With explicit repositories the language filter is redundant and can hide matches.
      languages: repositories.length > 0 ? [] : input.languages,
      repositories,
      unassignedOnly: input.unassignedOnly,
      updatedAfter: isoDateDaysAgo(input.updatedWithinDays, today)
    });
    const issues = await github.searchIssues(query, { perPage: input.limit, sort: 'updated' });

    return {
      query,
      ...(resolvedFromTopics ? { searchedRepositories: resolvedFromTopics } : {}),
      count: issues.length,
      issues: issues.map(issue => ({
        repository: issue.repository,
        number: issue.number,
        title: issue.title,
        url: issue.url,
        labels: issue.labels,
        comments: issue.comments,
        assignees: issue.assignees,
        createdAt: issue.createdAt,
        daysSinceUpdate: daysBetween(issue.updatedAt, today)
      }))
    };
  }
});
