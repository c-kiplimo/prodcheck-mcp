/**
 * Contributor Analyzer Service
 * Scores repository contributor-friendliness based on multiple factors
 */

import { GitHubClient } from './github-client.js';
import { ContributorFriendlinessScore } from '../types.js';

export class ContributorAnalyzer {
  private githubClient: GitHubClient;

  constructor(githubClient: GitHubClient) {
    this.githubClient = githubClient;
  }

  /**
   * Analyze contributor friendliness of a repository
   * Returns a score from 0-100 with detailed breakdown
   */
  async analyzeContributorFriendliness(owner: string, repo: string): Promise<ContributorFriendlinessScore> {
    // Gather all necessary data
    const [
      repository,
      hasContributing,
      hasCodeOfConduct,
      hasReadme,
      hasIssueTemplate,
      hasPRTemplate,
      issues,
      pullRequests,
      commits
    ] = await Promise.all([
      this.githubClient.getRepository(owner, repo),
      this.githubClient.fileExists(owner, repo, 'CONTRIBUTING.md'),
      this.githubClient.fileExists(owner, repo, 'CODE_OF_CONDUCT.md'),
      this.githubClient.fileExists(owner, repo, 'README.md'),
      this.githubClient.fileExists(owner, repo, '.github/ISSUE_TEMPLATE'),
      this.githubClient.fileExists(owner, repo, '.github/PULL_REQUEST_TEMPLATE.md'),
      this.githubClient.getIssues(owner, repo, 'open', 100),
      this.githubClient.getPullRequests(owner, repo, 'all', 50),
      this.githubClient.getCommits(owner, repo, 30)
    ]);

    // Check for good first issues
    const hasGoodFirstIssues = issues.some(issue =>
      issue.labels.some(label => label.toLowerCase().includes('good first issue'))
    );

    // Check for recent activity (within last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const recentActivity = commits.length > 0 &&
      new Date(commits[0].date) > thirtyDaysAgo;

    // Check if maintainers are responsive (avg time to first response on issues)
    const responsiveMaintainers = await this.checkMaintainerResponsiveness(issues);
    const hasActiveDiscussions = issues.filter(i => i.comments > 0).length > issues.length * 0.3;

    // Calculate individual scores
    const documentationScore = this.calculateDocumentationScore({
      hasReadme,
      hasContributing,
      hasCodeOfConduct,
      hasIssueTemplate,
      hasPRTemplate
    });

    const issueManagementScore = this.calculateIssueManagementScore({
      openIssues: repository.openIssues,
      hasGoodFirstIssues,
      hasIssueTemplate,
      totalIssues: issues.length
    });

    const communityEngagementScore = this.calculateCommunityEngagementScore({
      hasActiveDiscussions,
      hasCodeOfConduct,
      stars: repository.stars,
      forks: repository.forks
    });

    const codeQualityScore = this.calculateCodeQualityScore({
      hasContributing,
      hasPRTemplate,
      prMergeRate: this.calculatePRMergeRate(pullRequests)
    });

    const maintainerResponsivenessScore = responsiveMaintainers ? 90 : 50;

    // Calculate overall score (weighted average)
    const overallScore = Math.round(
      documentationScore * 0.25 +
      issueManagementScore * 0.20 +
      communityEngagementScore * 0.20 +
      codeQualityScore * 0.20 +
      maintainerResponsivenessScore * 0.15
    );

    // Generate recommendations
    const recommendations = this.generateRecommendations({
      hasContributing,
      hasCodeOfConduct,
      hasReadme,
      hasIssueTemplate,
      hasPRTemplate,
      hasGoodFirstIssues,
      hasActiveDiscussions,
      recentActivity,
      responsiveMaintainers,
      openIssues: repository.openIssues
    });

    return {
      overallScore,
      breakdown: {
        documentation: documentationScore,
        issueManagement: issueManagementScore,
        communityEngagement: communityEngagementScore,
        codeQuality: codeQualityScore,
        maintainerResponsiveness: maintainerResponsivenessScore
      },
      indicators: {
        hasContributing,
        hasCodeOfConduct,
        hasReadme,
        hasLicense: repository.license !== null,
        hasIssueTemplates: hasIssueTemplate,
        hasPRTemplates: hasPRTemplate,
        hasGoodFirstIssues,
        hasActiveDiscussions,
        recentActivity,
        responsiveMaintainers
      },
      recommendations
    };
  }

  private calculateDocumentationScore(indicators: {
    hasReadme: boolean;
    hasContributing: boolean;
    hasCodeOfConduct: boolean;
    hasIssueTemplate: boolean;
    hasPRTemplate: boolean;
  }): number {
    let score = 0;
    if (indicators.hasReadme) score += 30;
    if (indicators.hasContributing) score += 30;
    if (indicators.hasCodeOfConduct) score += 20;
    if (indicators.hasIssueTemplate) score += 10;
    if (indicators.hasPRTemplate) score += 10;
    return score;
  }

  private calculateIssueManagementScore(indicators: {
    openIssues: number;
    hasGoodFirstIssues: boolean;
    hasIssueTemplate: boolean;
    totalIssues: number;
  }): number {
    let score = 50; // Base score

    // More open issues is generally good (shows activity), but too many can be overwhelming
    if (indicators.openIssues > 10 && indicators.openIssues < 100) {
      score += 20;
    } else if (indicators.openIssues >= 100) {
      score += 10;
    }

    if (indicators.hasGoodFirstIssues) score += 20;
    if (indicators.hasIssueTemplate) score += 10;

    return Math.min(score, 100);
  }

  private calculateCommunityEngagementScore(indicators: {
    hasActiveDiscussions: boolean;
    hasCodeOfConduct: boolean;
    stars: number;
    forks: number;
  }): number {
    let score = 40; // Base score

    if (indicators.hasActiveDiscussions) score += 30;
    if (indicators.hasCodeOfConduct) score += 15;

    // Community size indicator
    if (indicators.stars > 1000) score += 15;
    else if (indicators.stars > 100) score += 10;
    else if (indicators.stars > 10) score += 5;

    return Math.min(score, 100);
  }

  private calculateCodeQualityScore(indicators: {
    hasContributing: boolean;
    hasPRTemplate: boolean;
    prMergeRate: number;
  }): number {
    let score = 40; // Base score

    if (indicators.hasContributing) score += 20;
    if (indicators.hasPRTemplate) score += 15;

    // High PR merge rate indicates good code review process
    score += Math.round(indicators.prMergeRate * 25);

    return Math.min(score, 100);
  }

  private calculatePRMergeRate(pullRequests: any[]): number {
    if (pullRequests.length === 0) return 0;

    const mergedPRs = pullRequests.filter(pr => pr.mergedAt !== null).length;
    return mergedPRs / pullRequests.length;
  }

  private async checkMaintainerResponsiveness(issues: any[]): Promise<boolean> {
    if (issues.length === 0) return false;

    // Check if recent issues have been commented on
    const issuesWithComments = issues.filter(i => i.comments > 0).length;
    return issuesWithComments / issues.length > 0.5;
  }

  private generateRecommendations(indicators: Record<string, any>): string[] {
    const recommendations: string[] = [];

    if (!indicators.hasContributing) {
      recommendations.push('Add a CONTRIBUTING.md file to guide new contributors');
    }
    if (!indicators.hasCodeOfConduct) {
      recommendations.push('Add a CODE_OF_CONDUCT.md to establish community guidelines');
    }
    if (!indicators.hasIssueTemplate) {
      recommendations.push('Add issue templates to standardize bug reports and feature requests');
    }
    if (!indicators.hasPRTemplate) {
      recommendations.push('Add a pull request template to ensure consistent PR submissions');
    }
    if (!indicators.hasGoodFirstIssues) {
      recommendations.push('Label some issues as "good first issue" to help newcomers get started');
    }
    if (!indicators.recentActivity) {
      recommendations.push('Increase commit frequency to show the project is actively maintained');
    }
    if (!indicators.responsiveMaintainers) {
      recommendations.push('Improve response time to issues and pull requests');
    }
    if (indicators.openIssues > 100) {
      recommendations.push('Consider triaging open issues to keep the backlog manageable');
    }

    if (recommendations.length === 0) {
      recommendations.push('Great job! This repository is very contributor-friendly.');
    }

    return recommendations;
  }
}
