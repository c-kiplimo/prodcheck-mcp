# prodcheck-mcp 🔍

> MCP server for intelligent GitHub repository analysis - discover contributor-friendly projects, evaluate production readiness, and accelerate your open source journey.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-green)](https://nodejs.org/)
[![MCP](https://img.shields.io/badge/MCP-1.0-purple)](https://modelcontextprotocol.io/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

## Overview

**prodcheck-mcp** is a Model Context Protocol (MCP) server that provides AI assistants like Claude with powerful GitHub repository analysis capabilities through 9 specialized tools.

### What Can It Do?

- 🎯 **Find Projects** - Discover beginner-friendly repos matching your interests
- ⭐ **Analyze Friendliness** - Score repos on contributor-friendliness (0-100)
- ✅ **Check Production Readiness** - Evaluate production-worthiness across 8 dimensions
- 📈 **Track Trending** - Find currently trending projects
- 🔗 **Discover Similar** - Find related projects to learn from
- 📚 **Learning Paths** - Identify best repos for learning specific technologies
- 🐛 **Good First Issues** - Find beginner-friendly tasks to contribute
- 💡 **Contribution Insights** - Analyze contribution opportunities
- ⚖️ **Compare Repos** - Side-by-side comparison of multiple projects

---

## Quick Start

### Prerequisites

- **Node.js 20+** ([Download](https://nodejs.org/))
- **GitHub Personal Access Token** ([Generate](https://github.com/settings/tokens))
  - Required scopes: `public_repo`, `read:org`, `read:user`

### Installation

```bash
# Install globally
npm install -g prodcheck-mcp

# Or use with npx (no installation)
npx prodcheck-mcp
```

### Configuration

1. Create `.env` file:
```bash
GITHUB_TOKEN=ghp_your_github_token_here
```

2. Add to Claude Desktop `config.json`:

**macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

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

3. Restart Claude Desktop

---

## Features

### 1. Find Projects to Contribute To

Discover beginner-friendly open source projects:

```typescript
// Example usage in Claude:
"Find TypeScript projects with good first issues between 100-1000 stars"

// Returns:
{
  repositories: [
    {
      fullName: "microsoft/vscode",
      description: "Visual Studio Code",
      language: "TypeScript",
      stars: 150000,
      openIssues: 5000,
      hasGoodFirstIssues: true
    }
    // ... more repos
  ]
}
```

**Filters:**
- Languages (TypeScript, Python, Go, etc.)
- GitHub topics (machine-learning, web, cli, etc.)
- Star range (min/max)
- Good first issues presence
- CONTRIBUTING.md presence
- Recent activity (last 30 days)

### 2. Analyze Contributor Friendliness

Score repositories on how welcoming they are to contributors:

```typescript
// Example:
"Analyze contributor friendliness of facebook/react"

// Returns score breakdown:
{
  overallScore: 96,
  breakdown: {
    documentation: 100,      // README, CONTRIBUTING, CODE_OF_CONDUCT
    issueManagement: 90,     // Issue templates, good first issues
    communityEngagement: 100, // Active discussions, stars
    codeQuality: 95,         // Linting, PR templates
    maintainerResponsiveness: 90
  },
  indicators: {
    hasContributing: true,
    hasCodeOfConduct: true,
    hasGoodFirstIssues: true,
    recentActivity: true
  },
  recommendations: [
    "Great job! This repository is very contributor-friendly."
  ]
}
```

### 3. Check Production Readiness

Evaluate if a repository is production-ready:

```typescript
// Example:
"Check production readiness of vercel/next.js"

// Returns comprehensive scoring:
{
  overallScore: 92,
  breakdown: {
    codeQuality: 100,      // Linting, type checking
    testing: 100,          // Test suite, coverage
    documentation: 95,     // Docs, changelog, API docs
    cicd: 100,            // GitHub Actions, automation
    security: 90,         // Security scanning, license
    maintenance: 100,     // Recent commits, active
    dependencies: 100,    // Lock files, management
    errorHandling: 85     // Logging, monitoring
  },
  risks: [],
  recommendations: [
    "Excellent! This repository follows production-ready best practices."
  ]
}
```

### 4. Find Trending Projects

Discover currently trending repositories:

```typescript
// Example:
"Show me trending Python projects this week"

// Returns:
{
  projects: [
    {
      repository: { ... },
      trendingScore: 95,
      growthMetrics: {
        starGrowth: 150,  // stars/day
        forkGrowth: 20
      },
      reason: "Gaining 150 stars/day"
    }
  ]
}
```

### 5. Find Similar Projects

Discover related repositories:

```typescript
// Example:
"Find projects similar to microsoft/TypeScript"

// Returns repos with same language, topics, and size
```

### 6. Get Project Learning Path

Analyze educational value:

```typescript
// Example:
"Analyze learning value of airbnb/javascript"

// Returns:
{
  learningScore: 88,
  suitability: {
    codeReadability: 90,
    documentation: 95,
    exampleQuality: 85,
    testCoverage: 80,
    architecture: 85
  },
  keyLearnings: [
    "JavaScript development practices and patterns",
    "Style guide implementation",
    "ESLint configuration",
    "Best practices documentation"
  ]
}
```

### 7. Find Good First Issues

Find beginner-friendly tasks:

```typescript
// Example:
"Find good first issues in TypeScript and React projects"

// Returns list of issues labeled "good first issue"
```

### 8. Get Contribution Insights

Analyze contribution opportunities:

```typescript
// Example:
"Get contribution insights for tensorflow/tensorflow"

// Returns:
{
  metrics: {
    avgTimeToCloseIssue: 14,  // days
    avgTimeToMergePR: 7,
    issueResolutionRate: 0.75,
    prMergeRate: 0.82
  },
  opportunities: [
    {
      type: "documentation",
      count: 45,
      description: "Help improve project documentation"
    }
  ],
  recommendations: [
    "This project is actively maintained - contributions will get attention"
  ]
}
```

### 9. Compare Repositories

Side-by-side comparison:

```typescript
// Example:
"Compare react, vue, and angular"

// Returns rankings and detailed metrics
```

---

## Architecture

```
┌─────────────────────────────────────┐
│   AI Assistant (Claude, etc.)       │
└───────────────┬─────────────────────┘
                │ MCP Protocol (stdio)
                ▼
┌─────────────────────────────────────┐
│      prodcheck-mcp Server            │
│                                      │
│  ┌─────────┐  ┌──────────────────┐ │
│  │ 9 Tools │  │ Services:        │ │
│  │         │  │ - GitHubClient   │ │
│  │         │  │ - Analyzers      │ │
│  │         │  │ - Scorers        │ │
│  │         │  │ - Cache          │ │
│  └─────────┘  └──────────────────┘ │
└───────────────┬─────────────────────┘
                │ GitHub API
                ▼
┌─────────────────────────────────────┐
│        GitHub REST/GraphQL API       │
└─────────────────────────────────────┘
```

### Key Components

- **9 MCP Tools** - Exposed functions for AI assistants
- **GitHubClient** - API wrapper with caching and rate limiting
- **ContributorAnalyzer** - Scores contributor-friendliness (5 dimensions)
- **ProductionScorer** - Evaluates production readiness (8 dimensions)
- **LearningAnalyzer** - Assesses educational value
- **CacheService** - In-memory caching (1hr TTL)

**See [SOLUTION_ARCHITECTURE.md](docs/SOLUTION_ARCHITECTURE.md) for detailed technical documentation.**

---

## Development

### Setup

```bash
# Clone repository
git clone https://github.com/c-kiplimo/prodcheck-mcp.git
cd prodcheck-mcp

# Install dependencies
npm install

# Create .env file
cp .env.example .env
# Edit .env and add your GITHUB_TOKEN

# Build
npm run build

# Run
node dist/index.js
```

### Project Structure

```
prodcheck-mcp/
├── src/
│   ├── index.ts                 # MCP server entry point
│   ├── types.ts                 # TypeScript type definitions
│   ├── schemas.ts               # Zod validation schemas
│   ├── tools/                   # 9 MCP tool implementations
│   │   ├── find-projects-to-contribute.ts
│   │   ├── analyze-contributor-friendliness.ts
│   │   ├── check-production-readiness.ts
│   │   ├── find-trending-projects.ts
│   │   ├── find-similar-projects.ts
│   │   ├── get-project-learning-path.ts
│   │   ├── find-good-first-issues.ts
│   │   ├── get-contribution-insights.ts
│   │   └── compare-repositories.ts
│   └── services/                # Core business logic
│       ├── github-client.ts     # GitHub API wrapper
│       ├── contributor-analyzer.ts
│       ├── production-scorer.ts
│       ├── learning-analyzer.ts
│       └── cache-service.ts
├── docs/
│   └── SOLUTION_ARCHITECTURE.md # Detailed technical docs
├── package.json
├── tsconfig.json
├── .env.example
└── README.md
```

### Scripts

```bash
npm run build        # Compile TypeScript to dist/
npm run watch        # Watch mode for development
npm run lint         # Run ESLint
npm run lint:fix     # Fix linting issues
npm run format       # Format code with Prettier
npm test             # Run tests
```

---

## Use Cases

### For Open Source Contributors

**Finding Your First Contribution:**
```
You: "I want to contribute to TypeScript projects related to web development.
      Find beginner-friendly projects with good first issues."

Claude: [Uses find_projects_to_contribute_to + analyze_contributor_friendliness]
        "Here are 5 welcoming projects with scores 85-95/100..."
```

**Choosing Between Projects:**
```
You: "Compare Next.js, Gatsby, and Remix for contribution"

Claude: [Uses compare_repositories]
        "Next.js scores highest on contributor friendliness (92),
         but Gatsby has more good first issues (45 vs 12)..."
```

### For Learning

**Building a Learning Path:**
```
You: "I want to learn React. Find me projects to study in order."

Claude: [Uses get_project_learning_path + find_similar_projects]
        "Start with: 1) facebook/react (learning score: 85)
                    2) vercel/next.js (score: 78)
                    3) remix-run/remix (score: 72)..."
```

### For Technical Evaluation

**Evaluating Dependencies:**
```
You: "We're choosing between axios and fetch-mock. Check production readiness."

Claude: [Uses check_production_readiness]
        "axios: 94/100 (excellent testing, CI/CD, security)
         fetch-mock: 78/100 (good, but lacks security scanning)..."
```

---

## API Rate Limits

GitHub API limits:
- **Authenticated:** 5,000 requests/hour
- **Search:** 30 requests/minute

**Mitigation:**
- ✅ Aggressive caching (1 hour TTL)
- ✅ Automatic throttling and retries
- ✅ Parallel request batching
- ✅ Smart cache key strategies

**Monitoring:**
Use `getRateLimit()` to check remaining quota.

---

## Contributing

Contributions welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md).

### Areas for Contribution

- [ ] Add GraphQL support for faster queries
- [ ] Implement persistent caching (Redis)
- [ ] Add support for GitLab, Bitbucket
- [ ] ML-based scoring models
- [ ] Historical trending analysis
- [ ] Webhook support for real-time updates

---

## Roadmap

### v1.0 (Current)
- ✅ 9 core MCP tools
- ✅ GitHub REST API integration
- ✅ In-memory caching
- ✅ TypeScript with strict mode
- ✅ Comprehensive scoring algorithms

### v1.1 (Planned)
- [ ] GraphQL API integration
- [ ] Persistent caching layer
- [ ] Advanced analytics
- [ ] Historical data tracking

### v2.0 (Future)
- [ ] Multi-platform support (GitLab, Bitbucket)
- [ ] ML-powered recommendations
- [ ] Real-time webhook updates
- [ ] Team collaboration features

---

## License

MIT © [c-kiplimo](https://github.com/c-kiplimo)

---

## Acknowledgments

- Built with [Model Context Protocol](https://modelcontextprotocol.io/)
- Powered by [GitHub API](https://docs.github.com/en/rest)
- Uses [Octokit](https://github.com/octokit/octokit.js) for GitHub integration

---

## Support

- **Issues:** [GitHub Issues](https://github.com/c-kiplimo/prodcheck-mcp/issues)
- **Discussions:** [GitHub Discussions](https://github.com/c-kiplimo/prodcheck-mcp/discussions)

---

**Star this repo ⭐ if you find it useful!**
