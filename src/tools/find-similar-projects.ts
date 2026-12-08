import { z } from 'zod';
import type { Repository } from '../github/types.js';
import { buildRepoQuery, sanitizeKeywords } from '../search/query.js';
import { defineTool, repoRefShape, summarizeRepository } from './shared.js';

export const findSimilarProjectsTool = defineTool({
  name: 'find_similar_projects',
  title: 'Find similar projects',
  description: `Find alternatives to, and projects related to, a GitHub repository.

Matches on the repository's language and topics, widening the search when too few results come back.
Excludes the repository itself and forks. Useful for comparing approaches or finding alternatives.`,
  inputSchema: {
    ...repoRefShape,
    limit: z.number().int().min(1).max(30).default(10).describe('Maximum results (1-30)')
  },
  async handler({ owner, repo, limit }, { github }) {
    const source = await github.getRepository(owner, repo);
    const languages = source.language ? [source.language] : [];
    const topics = source.topics;

    // From most to least specific. Stop as soon as there are enough results.
    const attempts: string[] = [];
    if (topics.length >= 2)
      attempts.push(buildRepoQuery({ languages, topics: topics.slice(0, 2), minStars: 10, excludeForks: true }));
    if (topics.length >= 1)
      attempts.push(buildRepoQuery({ languages, topics: topics.slice(0, 1), minStars: 10, excludeForks: true }));
    if (topics.length === 0) {
      const keywords = sanitizeKeywords(source.name.replace(/[-_.]+/g, ' '));
      if (keywords) attempts.push(buildRepoQuery({ keywords, languages, minStars: 10, excludeForks: true }));
    }

    const found = new Map<string, Repository>();
    const queries: string[] = [];
    for (const query of attempts) {
      if (found.size >= limit) break;
      queries.push(query);
      const results = await github.searchRepositories(query, { perPage: Math.min(limit + 1, 50) });
      for (const candidate of results) {
        if (candidate.fullName.toLowerCase() !== source.fullName.toLowerCase() && !found.has(candidate.fullName)) {
          found.set(candidate.fullName, candidate);
        }
      }
    }

    const similar = [...found.values()].slice(0, limit);
    return {
      basedOn: { repository: source.fullName, language: source.language, topics: topics.slice(0, 2) },
      queries,
      count: similar.length,
      similar: similar.map(summarizeRepository),
      ...(similar.length === 0
        ? { note: 'No similar repositories found. The repository may have no topics or an uncommon language.' }
        : {})
    };
  }
});
