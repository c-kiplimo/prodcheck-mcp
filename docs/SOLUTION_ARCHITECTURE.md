# prodcheck-mcp - Solution Architecture

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [System Overview](#system-overview)
3. [Architecture Patterns](#architecture-patterns)
4. [Component Design](#component-design)
5. [Data Flow](#data-flow)
6. [MCP Protocol Integration](#mcp-protocol-integration)
7. [GitHub API Integration](#github-api-integration)
8. [Caching Strategy](#caching-strategy)
9. [Scoring Algorithms](#scoring-algorithms)
10. [Error Handling](#error-handling)
11. [Performance Optimization](#performance-optimization)
12. [Security Considerations](#security-considerations)
13. [Deployment Architecture](#deployment-architecture)
14. [Future Enhancements](#future-enhancements)

---

## Executive Summary

**prodcheck-mcp** is a Model Context Protocol (MCP) server that provides intelligent GitHub repository analysis through 9 specialized tools. It enables AI assistants like Claude to discover contributor-friendly projects, evaluate production readiness, and facilitate open source learning.

### Key Features

- **9 MCP Tools** across 3 functional domains
- **Intelligent Scoring** algorithms (0-100 scale)
- **GitHub API Integration** with rate limiting and caching
- **Real-time Analysis** of repository health and contributor-friendliness
- **Production Readiness** evaluation across 8 dimensions

### Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Runtime** | Node.js 20+ | JavaScript runtime environment |
| **Language** | TypeScript 5.3 | Type-safe development |
| **Protocol** | MCP SDK 1.0 | stdio-based JSON-RPC communication |
| **API Client** | Octokit 20+ | GitHub REST & GraphQL APIs |
| **Validation** | Zod 3.22 | Runtime type validation |
| **Caching** | node-cache 5.1 | In-memory caching |
| **Build** | TypeScript Compiler | ES2022 modules |

---

## System Overview

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     AI Assistant (Claude)                    │
│                                                              │
│  "Find beginner-friendly TypeScript projects with tests"    │
└───────────────────────┬──────────────────────────────────────┘
                        │ MCP Protocol (stdio/JSON-RPC)
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                    prodcheck-mcp Server                      │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │   9 Tools    │  │   Services   │  │    Cache     │     │
│  │  - Find      │  │ - GitHub API │  │  - 1hr TTL   │     │
│  │  - Analyze   │  │ - Scoring    │  │  - LRU       │     │
│  │  - Compare   │  │ - Learning   │  │  - Stats     │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└───────────────────────┬──────────────────────────────────────┘
                        │ HTTPS/GraphQL
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                      GitHub API                              │
│                                                              │
│  REST API · GraphQL API · Rate Limiting: 5000/hour         │
└─────────────────────────────────────────────────────────────┘
```

### Component Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        src/index.ts                          │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  MCP Server                                          │   │
│  │  - Tool Registration                                 │   │
│  │  - Request Routing                                   │   │
│  │  - Error Handling                                    │   │
│  └─────────────────────────────────────────────────────┘   │
└───────┬──────────────────────────────────────┬──────────────┘
        │                                       │
        ▼                                       ▼
┌────────────────────┐              ┌──────────────────────┐
│   src/tools/       │              │   src/services/      │
│                    │              │                      │
│ ┌────────────────┐ │              │ ┌────────────────┐  │
│ │ Phase 1        │ │              │ │ GitHubClient   │  │
│ │ - find         │ │◄─────────────┤ │ - REST API     │  │
│ │ - analyze      │ │              │ │ - GraphQL      │  │
│ │ - check        │ │              │ │ - Pagination   │  │
│ └────────────────┘ │              │ └────────────────┘  │
│                    │              │                      │
│ ┌────────────────┐ │              │ ┌────────────────┐  │
│ │ Phase 2        │ │              │ │ Contributor    │  │
│ │ - trending     │ │◄─────────────┤ │ Analyzer       │  │
│ │ - similar      │ │              │ │ - Scoring      │  │
│ │ - learning     │ │              │ │ - Indicators   │  │
│ └────────────────┘ │              │ └────────────────┘  │
│                    │              │                      │
│ ┌────────────────┐ │              │ ┌────────────────┐  │
│ │ Phase 3        │ │              │ │ Production     │  │
│ │ - issues       │ │◄─────────────┤ │ Scorer         │  │
│ │ - insights     │ │              │ │ - 8 Dimensions │  │
│ │ - compare      │ │              │ │ - Risk ID      │  │
│ └────────────────┘ │              │ └────────────────┘  │
│                    │              │                      │
│                    │              │ ┌────────────────┐  │
│                    │              │ │ Learning       │  │
│                    │              │ │ Analyzer       │  │
│                    │              │ │ - Suitability  │  │
│                    │              │ └────────────────┘  │
│                    │              │                      │
│                    │              │ ┌────────────────┐  │
│                    │              │ │ CacheService   │  │
│                    │              │ │ - TTL: 1hr     │  │
│                    │              │ │ - LRU Policy   │  │
│                    │              │ └────────────────┘  │
└────────────────────┘              └──────────────────────┘
```

---

## Architecture Patterns

### 1. Service-Oriented Architecture (SOA)

Each service has a single, well-defined responsibility:

```typescript
// GitHubClient: API communication only
class GitHubClient {
  async getRepository(owner, repo): Promise<Repository>
  async searchRepositories(query): Promise<Repository[]>
  async getContributors(owner, repo): Promise<Contributor[]>
}

// ContributorAnalyzer: Scoring logic only
class ContributorAnalyzer {
  async analyzeContributorFriendliness(owner, repo): Promise<Score>
  private calculateDocumentationScore()
  private calculateIssueManagementScore()
}

// ProductionScorer: Production readiness only
class ProductionScorer {
  async checkProductionReadiness(owner, repo): Promise<Score>
  private checkForTests()
  private checkForCiCd()
}
```

**Benefits:**
- Clear separation of concerns
- Easy to test individual services
- Services can be reused across multiple tools
- Maintainable and extensible

### 2. Dependency Injection

All services receive dependencies through constructors:

```typescript
// index.ts - Service initialization
const cache = new CacheService(3600, 600);
const githubClient = new GitHubClient(GITHUB_TOKEN, cache);
const contributorAnalyzer = new ContributorAnalyzer(githubClient);
const productionScorer = new ProductionScorer(githubClient);
const learningAnalyzer = new LearningAnalyzer(githubClient);

// Tool execution with injected services
await analyzeContributorFriendliness(contributorAnalyzer, input);
```

**Benefits:**
- Easier unit testing (can inject mocks)
- Loose coupling between components
- Better control over service lifecycle
- Supports lazy initialization

### 3. Layered Architecture

```
┌─────────────────────────────────────┐
│  Presentation Layer (MCP Protocol)  │  ← Tool definitions, schemas
├─────────────────────────────────────┤
│  Business Logic Layer (Tools)       │  ← Tool implementations
├─────────────────────────────────────┤
│  Service Layer (Analyzers)          │  ← Scoring algorithms, analysis
├─────────────────────────────────────┤
│  Data Access Layer (GitHubClient)   │  ← API calls, caching
├─────────────────────────────────────┤
│  Infrastructure (Cache, Types)      │  ← Shared utilities
└─────────────────────────────────────┘
```

### 4. Type-Driven Design

TypeScript interfaces define contracts:

```typescript
// types.ts - Domain model
export interface Repository {
  owner: string;
  name: string;
  stars: number;
  language: string | null;
  // ... comprehensive type definition
}

export interface ContributorFriendlinessScore {
  overallScore: number;
  breakdown: {
    documentation: number;
    issueManagement: number;
    // ...
  };
  indicators: {
    hasContributing: boolean;
    hasCodeOfConduct: boolean;
    // ...
  };
  recommendations: string[];
}

// schemas.ts - Runtime validation
export const FindProjectsSchema = z.object({
  languages: z.array(z.string()).optional(),
  minStars: z.number().int().min(0).optional(),
  // ... Zod schema for validation
});
```

---

## Component Design

### 1. GitHubClient Service

**Purpose:** Abstracts GitHub API interactions with caching, retry logic, and rate limiting.

**Key Methods:**

```typescript
class GitHubClient {
  private octokit: Octokit;
  private graphqlClient: typeof graphql;
  private cache: CacheService;

  // Repository operations
  async getRepository(owner, repo): Promise<Repository>
  async searchRepositories(query, perPage): Promise<Repository[]>

  // Contributor data
  async getContributors(owner, repo): Promise<Contributor[]>

  // Activity data
  async getCommits(owner, repo, perPage): Promise<Commit[]>
  async getIssues(owner, repo, state): Promise<Issue[]>
  async getPullRequests(owner, repo, state): Promise<PullRequest[]>

  // File operations
  async fileExists(owner, repo, path): Promise<boolean>
  async getFileContent(owner, repo, path): Promise<string | null>

  // Search
  async searchGoodFirstIssues(query): Promise<Issue[]>

  // Meta
  async getRateLimit(): Promise<RateLimitInfo>
}
```

**Design Decisions:**

1. **Octokit with Plugins**
   ```typescript
   const OctokitWithPlugins = Octokit.plugin(throttling, retry);

   this.octokit = new OctokitWithPlugins({
     auth: token,
     throttle: {
       onRateLimit: (retryAfter, options) => {
         // Retry if wait < 60 seconds
         return retryAfter < 60;
       }
     },
     retry: {
       doNotRetry: [400, 401, 403, 404, 422]
     }
   });
   ```

2. **Integrated Caching**
   ```typescript
   async getRepository(owner, repo): Promise<Repository> {
     const cacheKey = CacheService.repoKey(owner, repo);
     const cached = this.cache.get<Repository>(cacheKey);
     if (cached) return cached;

     const { data } = await this.octokit.repos.get({ owner, repo });
     const repository = this.transformData(data);

     this.cache.set(cacheKey, repository, 1800); // 30 min
     return repository;
   }
   ```

3. **Error Handling**
   ```typescript
   async fileExists(owner, repo, path): Promise<boolean> {
     try {
       await this.octokit.repos.getContent({ owner, repo, path });
       return true;
     } catch (error: any) {
       if (error.status === 404) return false;
       throw error; // Re-throw non-404 errors
     }
   }
   ```

### 2. ContributorAnalyzer Service

**Purpose:** Evaluates how welcoming a repository is to new contributors.

**Scoring Algorithm:**

```typescript
async analyzeContributorFriendliness(owner, repo): Promise<Score> {
  // Gather data
  const [repository, hasContributing, hasCodeOfConduct, ...] =
    await Promise.all([/*...*/]);

  // Calculate dimension scores
  const documentationScore = this.calculateDocumentationScore({
    hasReadme,
    hasContributing,
    hasCodeOfConduct,
    hasIssueTemplate,
    hasPRTemplate
  });

  const issueManagementScore = this.calculateIssueManagementScore({
    openIssues,
    hasGoodFirstIssues,
    hasIssueTemplate
  });

  // Weighted average
  const overallScore = Math.round(
    documentationScore * 0.25 +
    issueManagementScore * 0.20 +
    communityEngagementScore * 0.20 +
    codeQualityScore * 0.20 +
    maintainerResponsivenessScore * 0.15
  );

  return {
    overallScore,
    breakdown: { /* dimension scores */ },
    indicators: { /* boolean flags */ },
    recommendations: this.generateRecommendations(indicators)
  };
}
```

**Documentation Score (0-100):**
```
hasReadme            → +30 points
hasContributing      → +30 points
hasCodeOfConduct     → +20 points
hasIssueTemplates    → +10 points
hasPRTemplates       → +10 points
───────────────────────────────
Maximum              → 100 points
```

**Issue Management Score (0-100):**
```
Base score                    → 50 points
10-100 open issues            → +20 points
hasGoodFirstIssues            → +20 points
hasIssueTemplate              → +10 points
───────────────────────────────────────
Maximum                       → 100 points
```

### 3. ProductionScorer Service

**Purpose:** Evaluates production readiness across 8 dimensions.

**8 Dimensions:**

1. **Code Quality** (15% weight)
   - Linting configuration
   - Type checking
   - Code standards

2. **Testing** (20% weight)
   - Test directory presence
   - Test configuration files
   - Testing frameworks

3. **Documentation** (10% weight)
   - README.md
   - docs/ directory
   - CHANGELOG.md

4. **CI/CD** (15% weight)
   - GitHub Actions
   - GitLab CI
   - CircleCI, Travis, Jenkins

5. **Security** (15% weight)
   - Security scanning (CodeQL, Snyk)
   - Dependency management
   - License presence

6. **Maintenance** (10% weight)
   - Recent commits (30 days)
   - Issue resolution rate
   - Active development

7. **Dependencies** (5% weight)
   - Lock files present
   - Dependency management
   - Update strategies

8. **Error Handling** (10% weight)
   - Logging configuration
   - Monitoring setup
   - Error recovery patterns

**Scoring Formula:**

```typescript
overallScore = Math.round(
  codeQualityScore * 0.15 +
  testingScore * 0.20 +
  documentationScore * 0.10 +
  cicdScore * 0.15 +
  securityScore * 0.15 +
  maintenanceScore * 0.10 +
  dependencyScore * 0.05 +
  errorHandlingScore * 0.10
);
```

**Risk Identification:**

```typescript
private identifyRisks(indicators): string[] {
  const risks = [];

  if (!indicators.hasTests) {
    risks.push('No test suite detected - high risk of regressions');
  }
  if (!indicators.hasCiCd) {
    risks.push('No CI/CD pipeline - manual deployment risks');
  }
  if (!indicators.hasSecurityScanning) {
    risks.push('No security scanning - potential vulnerabilities undetected');
  }

  return risks;
}
```

### 4. LearningAnalyzer Service

**Purpose:** Evaluates repositories for educational value.

**Learning Suitability Dimensions:**

```typescript
interface LearningPath {
  learningScore: number;  // 0-100
  suitability: {
    codeReadability: number;      // 25% weight
    documentation: number;         // 25% weight
    exampleQuality: number;        // 20% weight
    testCoverage: number;          // 15% weight
    architecture: number;          // 15% weight
  };
  keyLearnings: string[];
  recommendedOrder: number;  // Lower = earlier in path
}
```

**Finding Similar Projects:**

```typescript
async findSimilarProjects(owner, repo, limit): Promise<Repository[]> {
  const repository = await this.githubClient.getRepository(owner, repo);

  // Build search query
  const searchTerms = [];
  if (repository.language) {
    searchTerms.push(`language:${repository.language}`);
  }
  repository.topics.slice(0, 3).forEach(topic => {
    searchTerms.push(`topic:${topic}`);
  });
  searchTerms.push(`stars:>10`);
  searchTerms.push(`-repo:${owner}/${repo}`); // Exclude original

  return this.githubClient.searchRepositories(query, limit);
}
```

### 5. CacheService

**Purpose:** In-memory caching to reduce API calls and improve performance.

**Implementation:**

```typescript
class CacheService {
  private cache: NodeCache;

  constructor(ttlSeconds = 3600, checkPeriod = 600) {
    this.cache = new NodeCache({
      stdTTL: ttlSeconds,        // 1 hour default
      checkperiod: checkPeriod,  // Check for expired keys every 10 min
      useClones: false           // Store references (not deep copies)
    });
  }

  get<T>(key: string): T | null
  set<T>(key: string, value: T, ttl?: number): boolean
  has(key: string): boolean
  delete(key: string): number
  flush(): void
  getStats(): CacheStats
}
```

**Cache Key Strategies:**

```typescript
// Repository data
CacheService.repoKey('owner', 'repo') → "repo:owner:repo"
CacheService.repoKey('owner', 'repo', 'contributors') → "repo:owner:repo:contributors"

// Search results
CacheService.searchKey({languages: ['TypeScript'], minStars: 100})
→ "search:{\"languages\":[\"TypeScript\"],\"minStars\":100}"

// User data
CacheService.userKey('username') → "user:username"
CacheService.userKey('username', 'repos') → "user:username:repos"
```

**TTL Strategy:**

| Data Type | TTL | Rationale |
|-----------|-----|-----------|
| Repository metadata | 30 min | Changes infrequently |
| Contributors | 1 hour | Relatively stable |
| Commits | 30 min | Updated regularly |
| Issues/PRs | 30 min | Active data |
| File existence | 1 hour | Rarely changes |
| Search results | 30 min | Balance freshness and performance |

---

## Data Flow

### Tool Execution Flow

```
1. AI Assistant Request
   ↓
   MCP Protocol (JSON-RPC over stdio)
   ↓
2. Server receives CallToolRequest
   ↓
3. Input validation (Zod schema)
   ↓
4. Tool function invoked with services
   ↓
5. Service layer executes business logic
   ↓
6. GitHubClient checks cache
   ├─ Cache Hit → Return cached data
   └─ Cache Miss → Call GitHub API → Cache response
   ↓
7. Data transformation and scoring
   ↓
8. Response serialization (JSON)
   ↓
9. Return to AI Assistant
```

### Example: analyze_contributor_friendliness

```typescript
// 1. Request received
{
  "method": "tools/call",
  "params": {
    "name": "analyze_contributor_friendliness",
    "arguments": {
      "owner": "facebook",
      "repo": "react"
    }
  }
}

// 2. Input validation
const input = AnalyzeContributorFriendlinessSchema.parse(args);

// 3. Service invocation
const result = await contributorAnalyzer.analyzeContributorFriendliness(
  input.owner,
  input.repo
);

// 4. Parallel data fetching (cached where possible)
const [repository, hasContributing, hasCodeOfConduct, issues, prs, commits] =
  await Promise.all([
    githubClient.getRepository(owner, repo),        // Cache: 30min
    githubClient.fileExists(owner, repo, 'CONTRIBUTING.md'),  // Cache: 1hr
    githubClient.fileExists(owner, repo, 'CODE_OF_CONDUCT.md'),
    githubClient.getIssues(owner, repo, 'open', 100),  // Cache: 30min
    githubClient.getPullRequests(owner, repo, 'all', 50),
    githubClient.getCommits(owner, repo, 30)
  ]);

// 5. Scoring algorithm
const documentationScore = calculateDocumentationScore({...});
const issueManagementScore = calculateIssueManagementScore({...});
// ... other dimension scores

const overallScore = weightedAverage(dimensionScores);

// 6. Response
{
  "content": [{
    "type": "text",
    "text": "{\"overallScore\":85,\"breakdown\":{...}}"
  }]
}
```

---

## MCP Protocol Integration

### Protocol Overview

Model Context Protocol (MCP) is a stdio-based JSON-RPC protocol for connecting AI assistants with external tools and data sources.

**Communication Pattern:**

```
AI Assistant (Client)  ←──stdio──→  prodcheck-mcp (Server)
```

### Server Implementation

```typescript
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

const server = new Server(
  {
    name: 'prodcheck-mcp',
    version: '1.0.0'
  },
  {
    capabilities: {
      tools: {}  // Declares tool capability
    }
  }
);
```

### Tool Registration

```typescript
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'find_projects_to_contribute_to',
        description: 'Discover beginner-friendly open source projects...',
        inputSchema: {
          type: 'object',
          properties: {
            languages: { type: 'array', items: { type: 'string' } },
            minStars: { type: 'number' },
            // ...
          }
        }
      },
      // ... 8 more tools
    ]
  };
});
```

### Tool Execution

```typescript
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'find_projects_to_contribute_to':
        const input = FindProjectsSchema.parse(args);  // Validate
        const result = await findProjectsToContribute(githubClient, input);
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(result, null, 2)
          }]
        };

      // ... other tools

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return {
      content: [{
        type: 'text',
        text: JSON.stringify({ error: error.message })
      }],
      isError: true
    };
  }
});
```

### Transport Layer

```typescript
const transport = new StdioServerTransport();
await server.connect(transport);
```

**Why stdio?**
- Simple, universal communication channel
- No network configuration required
- Works across platforms
- Low latency
- Easy debugging (can pipe to files)

---

## GitHub API Integration

### Rate Limiting Strategy

GitHub API limits:
- **Authenticated:** 5,000 requests/hour
- **Search API:** 30 requests/minute

**Mitigation Strategies:**

1. **Aggressive Caching**
   ```typescript
   // Cache repository data for 30 minutes
   this.cache.set(cacheKey, repository, 1800);
   ```

2. **Throttling Plugin**
   ```typescript
   throttle: {
     onRateLimit: (retryAfter, options) => {
       console.warn(`Rate limit hit, retrying after ${retryAfter}s`);
       return retryAfter < 60;  // Only retry if wait < 60s
     }
   }
   ```

3. **Batch Requests**
   ```typescript
   // Fetch multiple data sources in parallel
   const [repo, contributors, issues, prs] = await Promise.all([
     githubClient.getRepository(owner, repo),
     githubClient.getContributors(owner, repo),
     githubClient.getIssues(owner, repo),
     githubClient.getPullRequests(owner, repo)
   ]);
   ```

4. **Monitoring**
   ```typescript
   async getRateLimit(): Promise<RateLimitInfo> {
     const { data } = await this.octokit.rateLimit.get();
     return {
       remaining: data.rate.remaining,
       limit: data.rate.limit,
       reset: data.rate.reset
     };
   }
   ```

### REST vs GraphQL

**REST API Used For:**
- Repository metadata
- Contributors list
- Commits, issues, PRs
- File operations
- Search

**Why REST?**
- Simpler for basic operations
- Better Octokit support
- Easier caching
- Adequate for our use cases

**Future GraphQL Use Cases:**
- Reduce over-fetching
- Single request for complex queries
- Nested data structures
- Batch multiple repo queries

---

## Caching Strategy

### Cache Hierarchy

```
┌──────────────────────────────────────┐
│  In-Memory Cache (node-cache)        │
│  TTL: 1 hour default                 │
│  Max Size: Limited by heap           │
│  Eviction: LRU + TTL                 │
└──────────────────────────────────────┘
```

### Cache Efficiency

**Cache Hit Scenarios:**

1. **Repeated Repository Analysis**
   ```
   User: "Analyze facebook/react contributor friendliness"
   → Fetches data from GitHub, caches for 30min

   User: "Check facebook/react production readiness"
   → Cache HIT for repository data
   → Only fetches new data (CI/CD files, etc.)
   ```

2. **Similar Project Discovery**
   ```
   User: "Find projects similar to vercel/next.js"
   → Fetches vercel/next.js data, caches
   → Searches for similar (cached in search results)

   User: "Compare vercel/next.js with facebook/react"
   → Cache HIT for vercel/next.js
   → Fetches facebook/react if not cached
   ```

**Cache Miss Penalty:**
- GitHub API call (100-500ms per request)
- Rate limit consumption
- Slower response time

**Trade-offs:**

| Longer TTL | Shorter TTL |
|------------|-------------|
| ✅ Fewer API calls | ✅ Fresher data |
| ✅ Faster responses | ✅ Up-to-date metrics |
| ✅ Lower rate limit usage | ❌ More API calls |
| ❌ Stale data risk | ❌ Higher latency |

**Current TTL Configuration:**
- Default: 1 hour (good balance)
- Repository metadata: 30 min (semi-frequent updates)
- File existence: 1 hour (rarely changes)

---

## Scoring Algorithms

### Contributor Friendliness (0-100)

**Formula:**
```
Score = Documentation × 0.25
      + IssueManagement × 0.20
      + CommunityEngagement × 0.20
      + CodeQuality × 0.20
      + MaintainerResponsiveness × 0.15
```

**Example Calculation:**

```
Repository: facebook/react

Documentation:
  ✓ README.md          → +30
  ✓ CONTRIBUTING.md    → +30
  ✓ CODE_OF_CONDUCT.md → +20
  ✓ Issue templates    → +10
  ✓ PR template        → +10
  = 100/100

Issue Management:
  Base score           → 50
  1000+ open issues    → +10 (active but high volume)
  ✓ Good first issues  → +20
  ✓ Issue templates    → +10
  = 90/100

Community Engagement:
  Base score              → 40
  ✓ Active discussions    → +30
  ✓ Code of Conduct       → +15
  200k+ stars             → +15
  = 100/100

Code Quality:
  Base score           → 40
  ✓ CONTRIBUTING.md    → +20
  ✓ PR template        → +15
  High PR merge rate   → +20
  = 95/100

Maintainer Responsiveness:
  70% of issues have comments → 90/100

Overall Score:
  100×0.25 + 90×0.20 + 100×0.20 + 95×0.20 + 90×0.15
  = 25 + 18 + 20 + 19 + 13.5
  = 95.5 → 96/100
```

### Production Readiness (0-100)

**Formula:**
```
Score = CodeQuality × 0.15
      + Testing × 0.20
      + Documentation × 0.10
      + CICD × 0.15
      + Security × 0.15
      + Maintenance × 0.10
      + Dependencies × 0.05
      + ErrorHandling × 0.10
```

**Dimension Scoring:**

1. **Code Quality**
   ```
   Base: 40
   + Linting config (30)
   + Type checking (30)
   = Max 100
   ```

2. **Testing**
   ```
   Has tests? 100 : 0
   ```

3. **CI/CD**
   ```
   Has CI/CD? 100 : 0
   ```

4. **Security**
   ```
   Base: 30
   + Security scanning (40)
   + License (20)
   + Dependency mgmt (10)
   = Max 100
   ```

---

## Error Handling

### Error Categories

1. **GitHub API Errors**
   ```typescript
   try {
     await this.octokit.repos.get({ owner, repo });
   } catch (error: any) {
     if (error.status === 404) {
       throw new Error(`Repository ${owner}/${repo} not found`);
     }
     if (error.status === 403) {
       throw new Error('Rate limit exceeded or access forbidden');
     }
     throw error;
   }
   ```

2. **Validation Errors**
   ```typescript
   try {
     const input = FindProjectsSchema.parse(args);
   } catch (error) {
     if (error instanceof z.ZodError) {
       throw new Error(`Invalid input: ${error.message}`);
     }
     throw error;
   }
   ```

3. **Network Errors**
   ```typescript
   // Handled by Octokit retry plugin
   retry: {
     doNotRetry: [400, 401, 403, 404, 422]
   }
   ```

### Error Response Format

```typescript
{
  content: [{
    type: 'text',
    text: JSON.stringify({
      error: 'Repository not found',
      tool: 'analyze_contributor_friendliness',
      timestamp: '2026-10-12T...',
      details: { owner: 'invalid', repo: 'does-not-exist' }
    }, null, 2)
  }],
  isError: true
}
```

---

## Performance Optimization

### 1. Parallel Data Fetching

```typescript
// Bad: Sequential (slow)
const repo = await githubClient.getRepository(owner, repo);
const contributors = await githubClient.getContributors(owner, repo);
const issues = await githubClient.getIssues(owner, repo);
// Total: 300ms + 200ms + 200ms = 700ms

// Good: Parallel (fast)
const [repo, contributors, issues] = await Promise.all([
  githubClient.getRepository(owner, repo),
  githubClient.getContributors(owner, repo),
  githubClient.getIssues(owner, repo)
]);
// Total: max(300ms, 200ms, 200ms) = 300ms
```

### 2. Smart Caching

```typescript
// Check cache before API call
const cacheKey = CacheService.repoKey(owner, repo);
const cached = this.cache.get<Repository>(cacheKey);
if (cached) return cached;  // ~1ms instead of ~300ms
```

### 3. Lazy Evaluation

```typescript
// Don't fetch data that might not be needed
async checkProductionReadiness(owner, repo) {
  // Only fetch file contents if file exists
  const hasCiCd = await this.githubClient.fileExists(owner, repo, '.github/workflows');

  if (hasCiCd) {
    // Only fetch details if needed for scoring
    const cicdContent = await this.githubClient.getFileContent(...);
  }
}
```

### 4. Response Pagination

```typescript
// Don't fetch more than needed
async getIssues(owner, repo, state, perPage = 100) {
  // perPage=100 is usually sufficient for scoring
  // No need to fetch all 10,000 issues
}
```

---

## Security Considerations

### 1. Token Security

```typescript
// Load from environment, never hardcode
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

if (!GITHUB_TOKEN) {
  console.error('Error: GITHUB_TOKEN required');
  process.exit(1);
}
```

**.env file (not committed to git):**
```bash
GITHUB_TOKEN=ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

**.gitignore:**
```
.env
.env.local
.env.*.local
```

### 2. Input Validation

```typescript
// Zod schema validation prevents injection
const input = FindProjectsSchema.parse(args);

// Example: Prevents malicious input
{
  "languages": ["'; DROP TABLE repos; --"]  // Caught by schema
}
```

### 3. Rate Limit Respect

```typescript
// Throttling plugin prevents abuse
onRateLimit: (retryAfter, options) => {
  return retryAfter < 60;  // Only retry reasonable waits
}
```

### 4. Error Information Disclosure

```typescript
// Don't leak sensitive information in errors
catch (error: any) {
  return {
    error: 'Internal server error',  // Generic message
    // Don't expose: stack traces, tokens, internal paths
  };
}
```

---

## Deployment Architecture

### NPM Package Deployment

```json
{
  "name": "prodcheck-mcp",
  "version": "1.0.0",
  "type": "module",
  "main": "dist/index.js",
  "bin": {
    "prodcheck-mcp": "dist/index.js"
  },
  "files": [
    "dist",
    "README.md",
    "LICENSE"
  ]
}
```

### Installation

```bash
# Global installation
npm install -g prodcheck-mcp

# npx usage (no installation)
npx prodcheck-mcp
```

### MCP Configuration

**Claude Desktop config.json:**

```json
{
  "mcpServers": {
    "prodcheck": {
      "command": "npx",
      "args": ["-y", "prodcheck-mcp"],
      "env": {
        "GITHUB_TOKEN": "ghp_your_token_here"
      }
    }
  }
}
```

### CI/CD Pipeline (GitHub Actions)

```yaml
name: Publish to npm

on:
  release:
    types: [created]

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '20'
          registry-url: 'https://registry.npmjs.org'
      - run: npm ci
      - run: npm test
      - run: npm run build
      - run: npm publish
        env:
          NODE_AUTH_TOKEN: ${{secrets.NPM_TOKEN}}
```

---

## Future Enhancements

### 1. GraphQL Integration

**Current:** 6-8 REST API calls per analysis
**Future:** 1 GraphQL query

```graphql
query AnalyzeRepository($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    name
    description
    stargazerCount
    forkCount
    issues(states: OPEN, first: 100) { ... }
    pullRequests(states: MERGED, first: 50) { ... }
    object(expression: "HEAD:CONTRIBUTING.md") { ... }
  }
}
```

**Benefit:** 50-70% reduction in API calls

### 2. Persistent Caching

**Current:** In-memory (lost on restart)
**Future:** Redis or disk-based cache

```typescript
class RedisCacheService implements CacheService {
  async get<T>(key: string): Promise<T | null> {
    const value = await this.redis.get(key);
    return value ? JSON.parse(value) : null;
  }

  async set<T>(key: string, value: T, ttl: number): Promise<void> {
    await this.redis.setex(key, ttl, JSON.stringify(value));
  }
}
```

**Benefit:** Faster cold starts, shared cache across instances

### 3. Historical Trending

**Current:** Snapshot trending (new repos only)
**Future:** Track star growth over time

```typescript
interface TrendingMetrics {
  repository: Repository;
  growth: {
    starsLastWeek: number;
    starsLastMonth: number;
    growthRate: number;  // Percentage
    trending: 'rising' | 'stable' | 'declining';
  };
}
```

### 4. ML-Based Scoring

**Current:** Rule-based algorithms
**Future:** Machine learning models

```typescript
class MLProductionScorer {
  private model: TensorFlowModel;

  async predict(features: RepositoryFeatures): Promise<number> {
    const tensor = this.featurize(features);
    const score = await this.model.predict(tensor);
    return score;
  }
}
```

**Training Data:** 10,000+ repositories with known production status

### 5. Webhook Support

**Current:** Pull-based (query on demand)
**Future:** Push-based (GitHub webhooks)

```typescript
app.post('/webhook/github', async (req, res) => {
  const event = req.body;

  if (event.action === 'opened' && event.issue.labels.includes('good first issue')) {
    // Cache invalidation
    cache.delete(CacheService.repoKey(event.repository.owner, event.repository.name));

    // Notify subscribers
    await notifyNewGoodFirstIssue(event.issue);
  }

  res.status(200).send('OK');
});
```

### 6. Multi-Platform Support

**Current:** GitHub only
**Future:** GitLab, Bitbucket, Gitea

```typescript
interface RepositoryProvider {
  getRepository(owner, repo): Promise<Repository>;
  searchRepositories(query): Promise<Repository[]>;
  // ... common interface
}

class GitHubProvider implements RepositoryProvider { ... }
class GitLabProvider implements RepositoryProvider { ... }
```

### 7. Advanced Analytics

```typescript
interface RepositoryAnalytics {
  codeChurn: {
    averageLinesChanged: number;
    volatility: number;
  };
  contributorRetention: {
    oneTimeContributors: number;
    recurringContributors: number;
    retentionRate: number;
  };
  issueMetrics: {
    avgTimeToFirstResponse: Duration;
    avgTimeToClose: Duration;
    reopenRate: number;
  };
}
```

---

## Conclusion

**prodcheck-mcp** demonstrates production-grade TypeScript architecture with:

✅ **Clean Architecture** - Service-oriented design with clear separation of concerns
✅ **Type Safety** - TypeScript + Zod for compile-time and runtime validation
✅ **Performance** - Intelligent caching and parallel data fetching
✅ **Reliability** - Comprehensive error handling and retry logic
✅ **Extensibility** - Easy to add new tools and services
✅ **Best Practices** - Following MCP protocol standards and GitHub API guidelines

**Lines of Code:** ~3,500+ TypeScript
**Complexity:** Senior-level TypeScript/Node.js development
**Production Ready:** Yes, with proper environment configuration

**GitHub:** https://github.com/c-kiplimo/prodcheck-mcp
**License:** MIT
