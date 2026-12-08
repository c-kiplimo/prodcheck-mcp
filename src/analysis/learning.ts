/**
 * Learning value: how good is this repository as material to read and learn from,
 * and where should a reader start?
 */

import type { Commit, GitHubApi, Repository } from '../github/types.js';
import type { Dimension, Grade } from './scoring.js';
import { band, daysBetween, toGrade, weightedScore } from './scoring.js';
import type { RepoSignals } from './signals.js';
import { detectSignals, fetchFileIndex } from './signals.js';

export type LearningDimension = 'documentation' | 'examples' | 'tests' | 'approachability' | 'maturity';
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export interface LearningReport {
  repository: string;
  url: string;
  description: string | null;
  learningScore: number;
  grade: Grade;
  difficulty: Difficulty;
  dimensions: Record<LearningDimension, Dimension>;
  keyLearnings: string[];
  whereToStart: Array<{ path: string; url: string; why: string }>;
  analyzedAt: string;
}

export interface LearningInput {
  repository: Repository;
  signals: RepoSignals;
  commits: Commit[];
  now: Date;
}

export const LEARNING_WEIGHTS: Record<LearningDimension, number> = {
  documentation: 0.3,
  examples: 0.2,
  tests: 0.15,
  approachability: 0.2,
  maturity: 0.15
};

const HARD_LANGUAGES = new Set(['C', 'C++', 'Rust', 'Assembly', 'Haskell', 'OCaml', 'Scala', 'Zig']);

export function estimateDifficulty(repository: Repository): Difficulty {
  let points = 0;
  if (repository.sizeKb >= 100_000) points += 2;
  else if (repository.sizeKb >= 20_000) points += 1;
  if (repository.language && HARD_LANGUAGES.has(repository.language)) points += 1;
  if (repository.stars >= 20_000) points += 1;
  if (points >= 3) return 'advanced';
  if (points === 2) return 'intermediate';
  return 'beginner';
}

export function scoreLearningValue(input: LearningInput): LearningReport {
  const { repository, signals: s, commits, now } = input;
  const w = LEARNING_WEIGHTS;
  const ageDays = daysBetween(repository.createdAt, now) ?? 0;
  const daysSinceLastCommit = commits.length > 0 ? daysBetween(commits[0].date, now) : null;

  const documentation: Dimension = {
    score: (s.readme.detected ? 50 : 0) + (s.docs.detected ? 50 : 0),
    weight: w.documentation,
    findings: [
      s.readme.detected ? 'README present' : 'No README',
      s.docs.detected ? `Docs: ${s.docs.evidence.join(', ')}` : 'No docs directory'
    ]
  };
  const examples: Dimension = {
    score: s.examples.detected ? 100 : 0,
    weight: w.examples,
    findings: [s.examples.detected ? `Examples: ${s.examples.evidence.join(', ')}` : 'No examples directory']
  };
  const tests: Dimension = {
    score: s.tests.detected ? 100 : 0,
    weight: w.tests,
    findings: [s.tests.detected ? `Tests show intended behaviour: ${s.tests.evidence.join(', ')}` : 'No tests to learn from']
  };
  const approachability: Dimension = {
    score: band(
      repository.sizeKb,
      [
        [5_000, 100],
        [20_000, 75],
        [100_000, 50]
      ],
      25
    ),
    weight: w.approachability,
    findings: [`Repository size: ${(repository.sizeKb / 1024).toFixed(1)} MB`]
  };
  const maturity: Dimension = {
    score:
      (ageDays >= 365 ? 40 : ageDays >= 180 ? 20 : 0) +
      (repository.stars >= 1000 ? 30 : repository.stars >= 100 ? 20 : repository.stars >= 10 ? 10 : 0) +
      (daysSinceLastCommit !== null && daysSinceLastCommit <= 90 ? 30 : 0),
    weight: w.maturity,
    findings: [
      `${Math.floor(ageDays / 30)} month(s) old, ${repository.stars} stars`,
      daysSinceLastCommit === null ? 'No commits' : `Last commit ${daysSinceLastCommit} day(s) ago`
    ]
  };

  const dimensions = { documentation, examples, tests, approachability, maturity };
  const learningScore = weightedScore(dimensions);

  return {
    repository: repository.fullName,
    url: repository.url,
    description: repository.description,
    learningScore,
    grade: toGrade(learningScore),
    difficulty: estimateDifficulty(repository),
    dimensions,
    keyLearnings: keyLearnings(repository, s),
    whereToStart: whereToStart(repository, s),
    analyzedAt: now.toISOString()
  };
}

function keyLearnings(repository: Repository, s: RepoSignals): string[] {
  const out: string[] = [];
  if (repository.language) out.push(`Idiomatic ${repository.language} in a real project`);
  for (const topic of repository.topics.slice(0, 5)) out.push(`How ${topic.replace(/-/g, ' ')} is implemented`);
  if (s.tests.detected) out.push('How the project structures and writes its tests');
  if (s.ci.detected) out.push('CI/CD pipeline configuration');
  if (s.container.detected) out.push('Containerising an application');
  if (s.typeChecking.evidence.some(e => !e.endsWith('is statically typed'))) {
    out.push('Static type checking setup');
  }
  return out;
}

function whereToStart(repository: Repository, s: RepoSignals): LearningReport['whereToStart'] {
  const link = (path: string): string => {
    const clean = path.replace(/\/$/, '');
    const kind = path.endsWith('/') ? 'tree' : 'blob';
    return `${repository.url}/${kind}/${repository.defaultBranch}/${clean}`;
  };
  const steps: LearningReport['whereToStart'] = [];
  const add = (signal: { evidence: string[] }, why: string): void => {
    // Evidence also holds notes such as "package.json: jest"; only real paths are linkable.
    const path = signal.evidence.find(e => !e.includes(' '));
    if (path) steps.push({ path, url: link(path), why });
  };
  add(s.readme, 'Overview, purpose and setup');
  add(s.docs, 'Concepts and architecture');
  add(s.examples, 'Small, runnable usage examples');
  add(s.tests, 'Expected behaviour, one case at a time');
  add(s.contributing, 'How the code is organised and how to build it');
  return steps;
}

export async function analyzeLearningValue(
  github: GitHubApi,
  owner: string,
  repo: string,
  now: Date = new Date()
): Promise<LearningReport> {
  const repository = await github.getRepository(owner, repo);
  const [index, commits] = await Promise.all([fetchFileIndex(github, owner, repo), github.listCommits(owner, repo, 30)]);
  const signals = detectSignals(index, repository);
  return scoreLearningValue({ repository, signals, commits, now });
}
