/**
 * Learning Analyzer Service
 * Evaluates repositories for learning purposes
 */

import { GitHubClient } from './github-client.js';
import { LearningPath, Repository } from '../types.js';

export class LearningAnalyzer {
  private githubClient: GitHubClient;

  constructor(githubClient: GitHubClient) {
    this.githubClient = githubClient;
  }

  /**
   * Analyze a repository for learning suitability
   */
  async analyzeLearningPath(owner: string, repo: string): Promise<LearningPath> {
    const [
      repository,
      hasReadme,
      hasExamples,
      hasDocs,
      hasTests,
      commits
    ] = await Promise.all([
      this.githubClient.getRepository(owner, repo),
      this.githubClient.fileExists(owner, repo, 'README.md'),
      this.checkForExamples(owner, repo),
      this.githubClient.fileExists(owner, repo, 'docs'),
      this.checkForTests(owner, repo),
      this.githubClient.getCommits(owner, repo, 50)
    ]);

    // Calculate suitability scores
    const codeReadability = await this.assessCodeReadability(owner, repo, repository);
    const documentation = this.assessDocumentation(hasReadme, hasDocs, hasExamples);
    const exampleQuality = hasExamples ? 85 : 30;
    const testCoverage = hasTests ? 80 : 20;
    const architecture = this.assessArchitecture(repository, commits.length);

    const learningScore = Math.round(
      codeReadability * 0.25 +
      documentation * 0.25 +
      exampleQuality * 0.20 +
      testCoverage * 0.15 +
      architecture * 0.15
    );

    const keyLearnings = await this.identifyKeyLearnings(owner, repo, repository);

    return {
      repository,
      learningScore,
      suitability: {
        codeReadability,
        documentation,
        exampleQuality,
        testCoverage,
        architecture
      },
      keyLearnings,
      recommendedOrder: this.calculateRecommendedOrder(learningScore, repository)
    };
  }

  /**
   * Find similar repositories for learning
   */
  async findSimilarProjects(owner: string, repo: string, limit: number = 10): Promise<Repository[]> {
    const repository = await this.githubClient.getRepository(owner, repo);

    // Build search query based on repository characteristics
    const searchTerms: string[] = [];

    if (repository.language) {
      searchTerms.push(`language:${repository.language}`);
    }

    repository.topics.slice(0, 3).forEach(topic => {
      searchTerms.push(`topic:${topic}`);
    });

    searchTerms.push(`stars:>10`);
    searchTerms.push(`-repo:${owner}/${repo}`); // Exclude the original repo

    const query = searchTerms.join(' ');
    return this.githubClient.searchRepositories(query, limit);
  }

  private async checkForExamples(owner: string, repo: string): Promise<boolean> {
    const examplePatterns = [
      'examples',
      'example',
      'samples',
      'demo',
      'demos'
    ];

    for (const pattern of examplePatterns) {
      const exists = await this.githubClient.fileExists(owner, repo, pattern);
      if (exists) return true;
    }

    return false;
  }

  private async checkForTests(owner: string, repo: string): Promise<boolean> {
    const testPatterns = [
      'test',
      'tests',
      '__tests__',
      'spec'
    ];

    for (const pattern of testPatterns) {
      const exists = await this.githubClient.fileExists(owner, repo, pattern);
      if (exists) return true;
    }

    return false;
  }

  private async assessCodeReadability(owner: string, repo: string, repository: Repository): Promise<number> {
    let score = 50; // Base score

    // Popular languages tend to have more learning resources
    const popularLanguages = ['JavaScript', 'TypeScript', 'Python', 'Java', 'Go', 'Rust'];
    if (repository.language && popularLanguages.includes(repository.language)) {
      score += 20;
    }

    // Well-structured projects are more readable
    const hasPackageJson = await this.githubClient.fileExists(owner, repo, 'package.json');
    const hasSrcDir = await this.githubClient.fileExists(owner, repo, 'src');

    if (hasPackageJson || hasSrcDir) {
      score += 15;
    }

    // Check for linting (indicates code quality standards)
    const hasLinting = await this.githubClient.fileExists(owner, repo, '.eslintrc.js') ||
                       await this.githubClient.fileExists(owner, repo, '.eslintrc.json');

    if (hasLinting) {
      score += 15;
    }

    return Math.min(score, 100);
  }

  private assessDocumentation(hasReadme: boolean, hasDocs: boolean, hasExamples: boolean): number {
    let score = 0;

    if (hasReadme) score += 40;
    if (hasDocs) score += 40;
    if (hasExamples) score += 20;

    return score;
  }

  private assessArchitecture(repository: Repository, commitCount: number): number {
    let score = 50;

    // Mature projects tend to have better architecture
    const age = Date.now() - new Date(repository.createdAt).getTime();
    const ageInMonths = age / (1000 * 60 * 60 * 24 * 30);

    if (ageInMonths > 12) score += 20;
    else if (ageInMonths > 6) score += 10;

    // Active development indicates evolving architecture
    if (commitCount > 100) score += 15;
    else if (commitCount > 50) score += 10;

    // Community validation
    if (repository.stars > 1000) score += 15;
    else if (repository.stars > 100) score += 10;

    return Math.min(score, 100);
  }

  private async identifyKeyLearnings(owner: string, repo: string, repository: Repository): Promise<string[]> {
    const learnings: string[] = [];

    // Based on language
    if (repository.language) {
      learnings.push(`${repository.language} development practices and patterns`);
    }

    // Based on topics
    repository.topics.slice(0, 5).forEach(topic => {
      learnings.push(`${topic.replace(/-/g, ' ')} implementation`);
    });

    // Check for common architectural patterns
    const hasTests = await this.checkForTests(owner, repo);
    if (hasTests) {
      learnings.push('Test-driven development and testing strategies');
    }

    const hasCiCd = await this.githubClient.fileExists(owner, repo, '.github/workflows');
    if (hasCiCd) {
      learnings.push('CI/CD pipeline configuration and automation');
    }

    const hasDocker = await this.githubClient.fileExists(owner, repo, 'Dockerfile');
    if (hasDocker) {
      learnings.push('Docker containerization and deployment');
    }

    return learnings;
  }

  private calculateRecommendedOrder(learningScore: number, repository: Repository): number {
    // Lower score = earlier in learning path
    let order = 100 - learningScore;

    // Adjust based on complexity indicators
    if (repository.stars > 10000) order += 20; // Very popular might be complex
    if (repository.language === 'Assembly' || repository.language === 'C++') order += 15;

    return order;
  }
}
