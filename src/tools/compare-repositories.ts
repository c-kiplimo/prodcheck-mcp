import { z } from 'zod';
import { analyzeContributorFriendliness } from '../analysis/contributor.js';
import { analyzeProductionReadiness } from '../analysis/production.js';
import { ToolError, toToolError } from '../errors.js';
import { defineTool, ownerSchema, repoSchema } from './shared.js';

export const compareRepositoriesTool = defineTool({
  name: 'compare_repositories',
  title: 'Compare repositories',
  description: `Compare 2 to 5 GitHub repositories side by side, for example to choose between libraries.

For each repository: stars, contributors, activity, license, production readiness and contributor friendliness.
Returns rankings for each measure and the leader in each. If one repository fails (for example it does not exist),
the others are still compared and the failure is reported next to its name.`,
  inputSchema: {
    repositories: z
      .array(z.object({ owner: ownerSchema, repo: repoSchema }))
      .min(2)
      .max(5)
      .describe('Repositories to compare, e.g. [{"owner":"vitejs","repo":"vite"},{"owner":"webpack","repo":"webpack"}]')
  },
  async handler({ repositories }, { github, now }) {
    const today = now();
    const unique = [...new Map(repositories.map(r => [`${r.owner}/${r.repo}`.toLowerCase(), r])).values()];
    if (unique.length < 2) throw new ToolError('INVALID_INPUT', 'Provide at least two different repositories.');

    const settled = await Promise.allSettled(
      unique.map(async ({ owner, repo }) => {
        const repository = await github.getRepository(owner, repo);
        const [production, contributor, contributors] = await Promise.all([
          analyzeProductionReadiness(github, owner, repo, today),
          analyzeContributorFriendliness(github, owner, repo, today),
          github.countContributors(owner, repo)
        ]);
        return {
          repository: repository.fullName,
          url: repository.url,
          language: repository.language,
          license: repository.license,
          archived: repository.isArchived,
          stars: repository.stars,
          forks: repository.forks,
          contributors,
          daysSinceLastCommit: production.activity.daysSinceLastCommit,
          latestRelease: production.activity.latestRelease?.tag ?? null,
          productionReadiness: { score: production.overallScore, grade: production.grade },
          contributorFriendliness: { score: contributor.overallScore, grade: contributor.grade },
          highRisks: production.risks.filter(r => r.severity === 'high').map(r => r.message)
        };
      })
    );

    const compared = settled.flatMap(r => (r.status === 'fulfilled' ? [r.value] : []));
    const failed = settled.flatMap((r, i) =>
      r.status === 'rejected'
        ? [{ repository: `${unique[i].owner}/${unique[i].repo}`, error: toToolError(r.reason).toJSON() }]
        : []
    );
    if (compared.length === 0) throw (settled[0] as PromiseRejectedResult).reason;

    const rank = (score: (c: (typeof compared)[number]) => number) =>
      [...compared].sort((a, b) => score(b) - score(a)).map(c => c.repository);
    const rankings = {
      productionReadiness: rank(c => c.productionReadiness.score),
      contributorFriendliness: rank(c => c.contributorFriendliness.score),
      stars: rank(c => c.stars),
      contributors: rank(c => c.contributors),
      // Most recent commit first; repositories with no commits go last.
      recentActivity: rank(c => -(c.daysSinceLastCommit ?? Number.MAX_SAFE_INTEGER))
    };

    return {
      compared,
      ...(failed.length > 0 ? { failed } : {}),
      rankings,
      leaders: Object.fromEntries(Object.entries(rankings).map(([measure, order]) => [measure, order[0]]))
    };
  }
});
