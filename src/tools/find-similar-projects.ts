/**
 * MCP Tool: find_similar_projects
 * Find repositories similar to a given project
 */

import { FindSimilarProjectsInput } from '../schemas.js';
import { LearningAnalyzer } from '../services/learning-analyzer.js';
import { Repository } from '../types.js';

export async function findSimilarProjects(
  learningAnalyzer: LearningAnalyzer,
  input: FindSimilarProjectsInput
): Promise<{similar: Repository[]; basedOn: string}> {
  const similar = await learningAnalyzer.findSimilarProjects(
    input.owner,
    input.repo,
    input.limit
  );

  return {
    similar,
    basedOn: `${input.owner}/${input.repo}`
  };
}

/**
 * Get tool metadata for MCP server
 */
export const findSimilarProjectsTool = {
  name: 'find_similar_projects',
  description: `Find GitHub repositories similar to a given project.

    Discovers repositories with:
    - Same programming language
    - Similar topics and tags
    - Comparable size and activity
    - Related problem domains

    Useful for:
    - Finding alternative implementations
    - Comparing different approaches
    - Discovering related learning resources
    - Exploring ecosystem of related projects

    Returns list of similar repositories with full metadata.`,
  inputSchema: {
    type: 'object',
    properties: {
      owner: {
        type: 'string',
        description: 'Repository owner username or organization'
      },
      repo: {
        type: 'string',
        description: 'Repository name'
      },
      limit: {
        type: 'number',
        description: 'Maximum number of similar projects (default: 10, max: 50)',
        default: 10
      }
    },
    required: ['owner', 'repo']
  }
};
