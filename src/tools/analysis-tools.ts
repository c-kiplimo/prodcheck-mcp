/**
 * Single-repository analysis tools: thin adapters over the analysis layer.
 */

import { analyzeContributorFriendliness } from '../analysis/contributor.js';
import { analyzeLearningValue } from '../analysis/learning.js';
import { analyzeProductionReadiness } from '../analysis/production.js';
import { defineTool, repoRefShape } from './shared.js';

export const checkProductionReadinessTool = defineTool({
  name: 'check_production_readiness',
  title: 'Check production readiness',
  description: `Score how safe it is to depend on a GitHub repository in production (0-100, graded A-F).

Scores eight weighted dimensions: testing, CI, code quality, security, maintenance, releases, documentation and dependencies.
Every detected signal lists the files that triggered it, so results can be checked by hand.
Also returns risks by severity and concrete recommendations.

Use it before adopting a library, or to audit your own project.`,
  inputSchema: repoRefShape,
  handler: ({ owner, repo }, { github, now }) => analyzeProductionReadiness(github, owner, repo, now())
});

export const analyzeContributorFriendlinessTool = defineTool({
  name: 'analyze_contributor_friendliness',
  title: 'Analyze contributor friendliness',
  description: `Score how welcoming a GitHub repository is to new contributors (0-100, graded A-F).

Scores five dimensions: contributor documentation, onboarding (beginner and help-wanted issues),
maintainer responsiveness (median time to merge), acceptance (merge rate of closed pull requests) and activity.
Bot pull requests are excluded so automated merges do not inflate the numbers.`,
  inputSchema: repoRefShape,
  handler: ({ owner, repo }, { github, now }) => analyzeContributorFriendliness(github, owner, repo, now())
});

export const getProjectLearningPathTool = defineTool({
  name: 'get_project_learning_path',
  title: 'Get a learning path for a repository',
  description: `Assess a GitHub repository as material to read and learn from.

Returns a learning score, an estimated difficulty (beginner, intermediate, advanced), what you can learn from it,
and an ordered list of where to start reading (README, docs, examples, tests) with direct links.`,
  inputSchema: repoRefShape,
  handler: ({ owner, repo }, { github, now }) => analyzeLearningValue(github, owner, repo, now())
});
