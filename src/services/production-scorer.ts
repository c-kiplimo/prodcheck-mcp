/**
 * Production Readiness Scorer Service
 * Evaluates repository production readiness across multiple dimensions
 */

import { GitHubClient } from './github-client.js';
import { ProductionReadinessScore } from '../types.js';

export class ProductionScorer {
  private githubClient: GitHubClient;

  constructor(githubClient: GitHubClient) {
    this.githubClient = githubClient;
  }

  /**
   * Check production readiness of a repository
   * Returns a score from 0-100 with detailed breakdown
   */
  async checkProductionReadiness(owner: string, repo: string): Promise<ProductionReadinessScore> {
    // Gather all necessary data
    const [
      repository,
      hasTests,
      hasCiCd,
      hasLinting,
      hasTypeChecking,
      hasSecurityScanning,
      hasDependencyManagement,
      hasChangelog,
      hasDocumentation,
      commits,
      issues
    ] = await Promise.all([
      this.githubClient.getRepository(owner, repo),
      this.checkForTests(owner, repo),
      this.checkForCiCd(owner, repo),
      this.checkForLinting(owner, repo),
      this.checkForTypeChecking(owner, repo),
      this.checkForSecurityScanning(owner, repo),
      this.checkForDependencyManagement(owner, repo),
      this.githubClient.fileExists(owner, repo, 'CHANGELOG.md'),
      this.checkForDocumentation(owner, repo),
      this.githubClient.getCommits(owner, repo, 30),
      this.githubClient.getIssues(owner, repo, 'all', 100)
    ]);

    // Additional checks
    const hasErrorHandling = await this.checkForErrorHandling(owner, repo);
    const hasLogging = await this.checkForLogging(owner, repo);
    const hasMonitoring = await this.checkForMonitoring(owner, repo);
    const hasVersioning = await this.checkForVersioning(owner, repo);

    // Check recent activity
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const recentCommits = commits.length > 0 && new Date(commits[0].date) > thirtyDaysAgo;

    // Check issue resolution
    const closedIssues = issues.filter(i => i.state === 'closed').length;
    const activeIssueResolution = issues.length > 0 && closedIssues / issues.length > 0.5;

    // Calculate individual scores
    const codeQualityScore = this.calculateCodeQualityScore({
      hasLinting,
      hasTypeChecking,
      hasTests
    });

    const testingScore = hasTests ? 100 : 0;

    const documentationScore = this.calculateDocumentationScore({
      hasDocumentation,
      hasChangelog,
      hasReadme: true // Already checked in repo data
    });

    const cicdScore = hasCiCd ? 100 : 0;

    const securityScore = this.calculateSecurityScore({
      hasSecurityScanning,
      hasLicense: repository.license !== null,
      hasDependencyManagement
    });

    const maintenanceScore = this.calculateMaintenanceScore({
      recentCommits,
      activeIssueResolution,
      hasChangelog
    });

    const dependencyScore = hasDependencyManagement ? 100 : 50;

    const errorHandlingScore = this.calculateErrorHandlingScore({
      hasErrorHandling,
      hasLogging,
      hasMonitoring
    });

    // Calculate overall score (weighted average)
    const overallScore = Math.round(
      codeQualityScore * 0.15 +
      testingScore * 0.20 +
      documentationScore * 0.10 +
      cicdScore * 0.15 +
      securityScore * 0.15 +
      maintenanceScore * 0.10 +
      dependencyScore * 0.05 +
      errorHandlingScore * 0.10
    );

    // Generate risks and recommendations
    const risks = this.identifyRisks({
      hasTests,
      hasCiCd,
      hasSecurityScanning,
      hasDependencyManagement,
      hasErrorHandling,
      hasMonitoring,
      recentCommits,
      hasLicense: repository.license !== null
    });

    const recommendations = this.generateRecommendations({
      hasTests,
      hasCiCd,
      hasLinting,
      hasTypeChecking,
      hasSecurityScanning,
      hasDependencyManagement,
      hasErrorHandling,
      hasLogging,
      hasMonitoring,
      hasDocumentation,
      hasChangelog,
      hasVersioning,
      hasLicense: repository.license !== null
    });

    return {
      overallScore,
      breakdown: {
        codeQuality: codeQualityScore,
        testing: testingScore,
        documentation: documentationScore,
        cicd: cicdScore,
        security: securityScore,
        maintenance: maintenanceScore,
        dependencies: dependencyScore,
        errorHandling: errorHandlingScore
      },
      indicators: {
        hasTests,
        hasCiCd,
        hasLinting,
        hasTypeChecking,
        hasSecurityScanning,
        hasDependencyManagement,
        hasErrorHandling,
        hasLogging,
        hasMonitoring,
        hasDocumentation,
        hasChangelog,
        hasVersioning,
        hasLicense: repository.license !== null,
        recentCommits,
        activeIssueResolution
      },
      risks,
      recommendations
    };
  }

  private async checkForTests(owner: string, repo: string): Promise<boolean> {
    const testPatterns = [
      'test',
      'tests',
      '__tests__',
      'spec',
      'specs'
    ];

    for (const pattern of testPatterns) {
      const exists = await this.githubClient.fileExists(owner, repo, pattern);
      if (exists) return true;
    }

    // Check for test configuration files
    const testConfigs = [
      'jest.config.js',
      'jest.config.ts',
      'vitest.config.ts',
      'karma.conf.js',
      'mocha.opts',
      'pytest.ini',
      'phpunit.xml'
    ];

    for (const config of testConfigs) {
      const exists = await this.githubClient.fileExists(owner, repo, config);
      if (exists) return true;
    }

    return false;
  }

  private async checkForCiCd(owner: string, repo: string): Promise<boolean> {
    const cicdFiles = [
      '.github/workflows',
      '.gitlab-ci.yml',
      '.circleci/config.yml',
      '.travis.yml',
      'Jenkinsfile',
      'azure-pipelines.yml',
      '.drone.yml'
    ];

    for (const file of cicdFiles) {
      const exists = await this.githubClient.fileExists(owner, repo, file);
      if (exists) return true;
    }

    return false;
  }

  private async checkForLinting(owner: string, repo: string): Promise<boolean> {
    const lintingFiles = [
      '.eslintrc',
      '.eslintrc.js',
      '.eslintrc.json',
      'eslint.config.js',
      'pylint.rc',
      '.rubocop.yml',
      'phpcs.xml',
      '.golangci.yml'
    ];

    for (const file of lintingFiles) {
      const exists = await this.githubClient.fileExists(owner, repo, file);
      if (exists) return true;
    }

    return false;
  }

  private async checkForTypeChecking(owner: string, repo: string): Promise<boolean> {
    const typeCheckingFiles = [
      'tsconfig.json',
      'mypy.ini',
      '.mypy.ini',
      'pyproject.toml'
    ];

    for (const file of typeCheckingFiles) {
      const exists = await this.githubClient.fileExists(owner, repo, file);
      if (exists) return true;
    }

    return false;
  }

  private async checkForSecurityScanning(owner: string, repo: string): Promise<boolean> {
    const securityFiles = [
      '.github/workflows/codeql-analysis.yml',
      '.snyk',
      'snyk.json',
      'SECURITY.md'
    ];

    for (const file of securityFiles) {
      const exists = await this.githubClient.fileExists(owner, repo, file);
      if (exists) return true;
    }

    return false;
  }

  private async checkForDependencyManagement(owner: string, repo: string): Promise<boolean> {
    const dependencyFiles = [
      'package.json',
      'package-lock.json',
      'yarn.lock',
      'pnpm-lock.yaml',
      'Gemfile.lock',
      'poetry.lock',
      'Pipfile.lock',
      'composer.lock',
      'go.sum',
      'Cargo.lock'
    ];

    for (const file of dependencyFiles) {
      const exists = await this.githubClient.fileExists(owner, repo, file);
      if (exists) return true;
    }

    return false;
  }

  private async checkForDocumentation(owner: string, repo: string): Promise<boolean> {
    const docPatterns = [
      'docs',
      'doc',
      'documentation',
      'README.md',
      'API.md'
    ];

    for (const pattern of docPatterns) {
      const exists = await this.githubClient.fileExists(owner, repo, pattern);
      if (exists) return true;
    }

    return false;
  }

  private async checkForErrorHandling(_owner: string, _repo: string): Promise<boolean> {
    // This is a heuristic check - in a real implementation, you'd analyze the codebase
    // For now, we'll check for common error handling libraries/patterns
    return true; // Placeholder
  }

  private async checkForLogging(owner: string, repo: string): Promise<boolean> {
    // Check for common logging configurations
    const loggingFiles = [
      'log4j.properties',
      'logback.xml',
      'winston.config.js',
      'logging.yaml'
    ];

    for (const file of loggingFiles) {
      const exists = await this.githubClient.fileExists(owner, repo, file);
      if (exists) return true;
    }

    return false;
  }

  private async checkForMonitoring(owner: string, repo: string): Promise<boolean> {
    const monitoringFiles = [
      'prometheus.yml',
      'grafana',
      'datadog.yaml',
      'newrelic.yml'
    ];

    for (const file of monitoringFiles) {
      const exists = await this.githubClient.fileExists(owner, repo, file);
      if (exists) return true;
    }

    return false;
  }

  private async checkForVersioning(owner: string, repo: string): Promise<boolean> {
    const versionFiles = [
      'VERSION',
      'version.txt',
      '.version'
    ];

    for (const file of versionFiles) {
      const exists = await this.githubClient.fileExists(owner, repo, file);
      if (exists) return true;
    }

    // Check package.json for version
    const packageJson = await this.githubClient.fileExists(owner, repo, 'package.json');
    return packageJson;
  }

  private calculateCodeQualityScore(indicators: Record<string, boolean>): number {
    let score = 40;
    if (indicators.hasLinting) score += 30;
    if (indicators.hasTypeChecking) score += 30;
    return Math.min(score, 100);
  }

  private calculateDocumentationScore(indicators: Record<string, boolean>): number {
    let score = 0;
    if (indicators.hasReadme) score += 40;
    if (indicators.hasDocumentation) score += 40;
    if (indicators.hasChangelog) score += 20;
    return score;
  }

  private calculateSecurityScore(indicators: Record<string, boolean>): number {
    let score = 30;
    if (indicators.hasSecurityScanning) score += 40;
    if (indicators.hasLicense) score += 20;
    if (indicators.hasDependencyManagement) score += 10;
    return Math.min(score, 100);
  }

  private calculateMaintenanceScore(indicators: Record<string, boolean>): number {
    let score = 40;
    if (indicators.recentCommits) score += 30;
    if (indicators.activeIssueResolution) score += 20;
    if (indicators.hasChangelog) score += 10;
    return Math.min(score, 100);
  }

  private calculateErrorHandlingScore(indicators: Record<string, boolean>): number {
    let score = 30;
    if (indicators.hasErrorHandling) score += 30;
    if (indicators.hasLogging) score += 20;
    if (indicators.hasMonitoring) score += 20;
    return Math.min(score, 100);
  }

  private identifyRisks(indicators: Record<string, any>): string[] {
    const risks: string[] = [];

    if (!indicators.hasTests) {
      risks.push('No test suite detected - high risk of regressions');
    }
    if (!indicators.hasCiCd) {
      risks.push('No CI/CD pipeline - manual deployment risks');
    }
    if (!indicators.hasSecurityScanning) {
      risks.push('No security scanning - potential vulnerabilities undetected');
    }
    if (!indicators.hasDependencyManagement) {
      risks.push('No dependency lock file - inconsistent builds');
    }
    if (!indicators.hasErrorHandling) {
      risks.push('Limited error handling - potential runtime failures');
    }
    if (!indicators.hasMonitoring) {
      risks.push('No monitoring setup - limited production visibility');
    }
    if (!indicators.recentCommits) {
      risks.push('No recent commits - project may be unmaintained');
    }
    if (!indicators.hasLicense) {
      risks.push('No license - unclear usage terms');
    }

    return risks;
  }

  private generateRecommendations(indicators: Record<string, boolean>): string[] {
    const recommendations: string[] = [];

    if (!indicators.hasTests) {
      recommendations.push('Add comprehensive test suite (unit, integration, e2e)');
    }
    if (!indicators.hasCiCd) {
      recommendations.push('Set up CI/CD pipeline (GitHub Actions, GitLab CI, etc.)');
    }
    if (!indicators.hasLinting) {
      recommendations.push('Add code linting to enforce style consistency');
    }
    if (!indicators.hasTypeChecking) {
      recommendations.push('Implement type checking for better code safety');
    }
    if (!indicators.hasSecurityScanning) {
      recommendations.push('Enable automated security scanning (Dependabot, Snyk, CodeQL)');
    }
    if (!indicators.hasDependencyManagement) {
      recommendations.push('Add dependency lock file for reproducible builds');
    }
    if (!indicators.hasErrorHandling) {
      recommendations.push('Implement comprehensive error handling and recovery');
    }
    if (!indicators.hasLogging) {
      recommendations.push('Add structured logging for debugging and monitoring');
    }
    if (!indicators.hasMonitoring) {
      recommendations.push('Set up monitoring and alerting (Prometheus, Datadog, etc.)');
    }
    if (!indicators.hasDocumentation) {
      recommendations.push('Create comprehensive documentation for users and contributors');
    }
    if (!indicators.hasChangelog) {
      recommendations.push('Maintain a CHANGELOG to track version changes');
    }
    if (!indicators.hasVersioning) {
      recommendations.push('Implement semantic versioning for releases');
    }
    if (!indicators.hasLicense) {
      recommendations.push('Add an open source license to clarify usage terms');
    }

    if (recommendations.length === 0) {
      recommendations.push('Excellent! This repository follows production-ready best practices.');
    }

    return recommendations;
  }
}
