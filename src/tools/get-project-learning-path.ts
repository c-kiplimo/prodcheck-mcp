/**
 * MCP Tool: get_project_learning_path
 * Analyze a repository for learning purposes
 */

import { GetProjectLearningPathInput } from '../schemas.js';
import { LearningAnalyzer } from '../services/learning-analyzer.js';
import { LearningPath } from '../types.js';

export async function getProjectLearningPath(
  learningAnalyzer: LearningAnalyzer,
  input: GetProjectLearningPathInput
): Promise<LearningPath> {
  return learningAnalyzer.analyzeLearningPath(input.owner, input.repo);
}

/**
 * Get tool metadata for MCP server
 */
export const getProjectLearningPathTool = {
  name: 'get_project_learning_path',
  description: `Analyze a repository's suitability for learning purposes.

    Evaluates a project across 5 dimensions:
    1. Code Readability: How easy is the code to understand?
    2. Documentation: Quality of docs, README, and guides
    3. Example Quality: Presence and quality of example code
    4. Test Coverage: Tests as learning resources
    5. Architecture: Project structure and design patterns

    Returns:
    - Overall learning score (0-100)
    - Detailed breakdown by dimension
    - Key learnings you can gain from this project
    - Recommended order in learning path (lower = start earlier)

    Perfect for students, developers learning new technologies, or anyone
    studying real-world codebases.`,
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
      }
    },
    required: ['owner', 'repo']
  }
};
