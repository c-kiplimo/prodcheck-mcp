/**
 * MCP Tool: check_production_readiness
 * Evaluates a repository's production readiness
 */

import { CheckProductionReadinessInput } from '../schemas.js';
import { ProductionScorer } from '../services/production-scorer.js';
import { ProductionReadinessScore } from '../types.js';

export async function checkProductionReadiness(
  productionScorer: ProductionScorer,
  input: CheckProductionReadinessInput
): Promise<ProductionReadinessScore> {
  return productionScorer.checkProductionReadiness(input.owner, input.repo);
}

/**
 * Get tool metadata for MCP server
 */
export const checkProductionReadinessTool = {
  name: 'check_production_readiness',
  description: `Evaluate a repository's production readiness with comprehensive scoring.

    This tool analyzes 8 critical dimensions:
    1. Code Quality: Linting, type checking, code standards
    2. Testing: Test suite presence, coverage, frameworks
    3. Documentation: README, docs, changelog, API documentation
    4. CI/CD: Automated pipelines, deployment automation
    5. Security: Security scanning, vulnerability management, license
    6. Maintenance: Recent commits, issue resolution, active development
    7. Dependencies: Dependency management, lock files, updates
    8. Error Handling: Logging, monitoring, error recovery

    Returns:
    - Overall production readiness score (0-100)
    - Detailed breakdown by category
    - Boolean indicators for key features
    - Identified risks and potential issues
    - Prioritized recommendations for improvement

    Use this before deploying code to production or evaluating third-party dependencies.`,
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
