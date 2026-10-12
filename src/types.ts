/**
 * Type definitions for prodcheck-mcp
 */

export interface Repository {
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  url: string;
  language: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  createdAt: string;
  updatedAt: string;
  pushedAt: string;
  topics: string[];
  license: string | null;
  isArchived: boolean;
  isPrivate: boolean;
}

export interface Contributor {
  login: string;
  contributions: number;
  avatarUrl: string;
  profileUrl: string;
  type: string;
}

export interface Issue {
  number: number;
  title: string;
  state: string;
  labels: string[];
  createdAt: string;
  updatedAt: string;
  url: string;
  body: string | null;
  author: string;
  comments: number;
  assignees: string[];
}

export interface PullRequest {
  number: number;
  title: string;
  state: string;
  createdAt: string;
  mergedAt: string | null;
  closedAt: string | null;
  url: string;
  author: string;
  additions: number;
  deletions: number;
  changedFiles: number;
}

export interface Commit {
  sha: string;
  message: string;
  author: string;
  date: string;
  url: string;
}

export interface ContributorFriendlinessScore {
  overallScore: number;
  breakdown: {
    documentation: number;
    issueManagement: number;
    communityEngagement: number;
    codeQuality: number;
    maintainerResponsiveness: number;
  };
  indicators: {
    hasContributing: boolean;
    hasCodeOfConduct: boolean;
    hasReadme: boolean;
    hasLicense: boolean;
    hasIssueTemplates: boolean;
    hasPRTemplates: boolean;
    hasGoodFirstIssues: boolean;
    hasActiveDiscussions: boolean;
    recentActivity: boolean;
    responsiveMaintainers: boolean;
  };
  recommendations: string[];
}

export interface ProductionReadinessScore {
  overallScore: number;
  breakdown: {
    codeQuality: number;
    testing: number;
    documentation: number;
    cicd: number;
    security: number;
    maintenance: number;
    dependencies: number;
    errorHandling: number;
  };
  indicators: {
    hasTests: boolean;
    hasCiCd: boolean;
    hasLinting: boolean;
    hasTypeChecking: boolean;
    hasSecurityScanning: boolean;
    hasDependencyManagement: boolean;
    hasErrorHandling: boolean;
    hasLogging: boolean;
    hasMonitoring: boolean;
    hasDocumentation: boolean;
    hasChangelog: boolean;
    hasVersioning: boolean;
    hasLicense: boolean;
    recentCommits: boolean;
    activeIssueResolution: boolean;
  };
  risks: string[];
  recommendations: string[];
}

export interface ProjectMetrics {
  repository: Repository;
  contributors: Contributor[];
  recentCommits: Commit[];
  openIssues: Issue[];
  recentPullRequests: PullRequest[];
  stats: {
    totalContributors: number;
    totalCommits: number;
    totalIssues: number;
    totalPullRequests: number;
    avgTimeToCloseIssue: number | null;
    avgTimeToMergePR: number | null;
    commitFrequency: number;
    issueResolutionRate: number;
    prMergeRate: number;
  };
}

export interface SearchCriteria {
  languages?: string[];
  topics?: string[];
  minStars?: number;
  maxStars?: number;
  hasGoodFirstIssues?: boolean;
  hasContributing?: boolean;
  recentActivity?: boolean;
  excludeArchived?: boolean;
}

export interface TrendingProject {
  repository: Repository;
  trendingScore: number;
  growthMetrics: {
    starGrowth: number;
    forkGrowth: number;
    contributorGrowth: number;
  };
  reason: string;
}

export interface LearningPath {
  repository: Repository;
  learningScore: number;
  suitability: {
    codeReadability: number;
    documentation: number;
    exampleQuality: number;
    testCoverage: number;
    architecture: number;
  };
  keyLearnings: string[];
  recommendedOrder: number;
}

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

export interface RateLimitInfo {
  remaining: number;
  limit: number;
  reset: number;
  used: number;
}

export interface GitHubClientConfig {
  token: string;
  userAgent?: string;
  timeout?: number;
}

export interface MCPToolContext {
  githubClient: any;
  cache: any;
}
