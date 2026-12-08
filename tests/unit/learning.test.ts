import { describe, expect, it } from 'vitest';
import type { LearningInput } from '../../src/analysis/learning.js';
import { LEARNING_WEIGHTS, analyzeLearningValue, estimateDifficulty, scoreLearningValue } from '../../src/analysis/learning.js';
import { FakeGitHub } from '../helpers/fake-github.js';
import { NOW, commitDaysAgo, daysAgo, dir, makeRepo } from '../helpers/fixtures.js';
import { noSignals, withSignals } from '../helpers/signals.js';

const input = (overrides: Partial<LearningInput> = {}): LearningInput => ({
  repository: makeRepo(),
  signals: noSignals(),
  commits: [commitDaysAgo(5)],
  now: NOW,
  ...overrides
});

describe('scoreLearningValue', () => {
  it('[LRN-001] reports five dimensions with weights summing to 1', () => {
    const report = scoreLearningValue(input());
    expect(Object.keys(report.dimensions).sort()).toEqual(['approachability', 'documentation', 'examples', 'maturity', 'tests']);
    expect(Object.values(LEARNING_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    const expected = Math.round(Object.values(report.dimensions).reduce((sum, d) => sum + d.score * d.weight, 0));
    expect(report.learningScore).toBe(expected);
  });

  it.each([
    [4_000, 100],
    [15_000, 75],
    [90_000, 50],
    [200_000, 25]
  ])('[LRN-001] scores a %i KB repository %i for approachability', (sizeKb, score) => {
    expect(scoreLearningValue(input({ repository: makeRepo({ sizeKb }) })).dimensions.approachability.score).toBe(score);
  });

  it('[LRN-001] scores maturity from age, stars and recent commits', () => {
    expect(scoreLearningValue(input()).dimensions.maturity.score).toBe(40 + 20 + 30);
    const young = makeRepo({ createdAt: daysAgo(200), stars: 5_000 });
    expect(scoreLearningValue(input({ repository: young, commits: [] })).dimensions.maturity.score).toBe(20 + 30);
    const tiny = makeRepo({ createdAt: daysAgo(10), stars: 15 });
    expect(scoreLearningValue(input({ repository: tiny, commits: [commitDaysAgo(100)] })).dimensions.maturity.score).toBe(10);
    expect(
      scoreLearningValue(input({ repository: makeRepo({ stars: 0, createdAt: daysAgo(1) }) })).dimensions.maturity.score
    ).toBe(30);
  });

  it.each([
    [{ sizeKb: 1_000, language: 'Python', stars: 100 }, 'beginner'],
    [{ sizeKb: 30_000, language: 'Rust', stars: 100 }, 'intermediate'],
    [{ sizeKb: 150_000, language: 'Python', stars: 100 }, 'intermediate'],
    [{ sizeKb: 150_000, language: 'C++', stars: 100 }, 'advanced'],
    [{ sizeKb: 30_000, language: 'Go', stars: 50_000 }, 'intermediate'],
    [{ sizeKb: 1_000, language: null, stars: 50_000 }, 'beginner']
  ] as const)('[LRN-002] estimates %j as %s', (overrides, difficulty) => {
    expect(estimateDifficulty(makeRepo(overrides))).toBe(difficulty);
  });

  it('[LRN-003] lists where to start in order with tree and blob links, skipping non-path evidence', () => {
    const report = scoreLearningValue(
      input({
        signals: withSignals({
          contributing: '.github/CONTRIBUTING.md',
          tests: ['package.json: vitest', 'test/'],
          examples: 'examples/',
          readme: 'README.md',
          docs: ['mkdocs.yml']
        })
      })
    );
    expect(report.whereToStart.map(s => s.path)).toEqual([
      'README.md',
      'mkdocs.yml',
      'examples/',
      'test/',
      '.github/CONTRIBUTING.md'
    ]);
    expect(report.whereToStart[0].url).toBe('https://github.com/acme/widget/blob/main/README.md');
    expect(report.whereToStart[2].url).toBe('https://github.com/acme/widget/tree/main/examples');
    expect(report.whereToStart.every(s => s.why.length > 0)).toBe(true);

    const onlyNotes = scoreLearningValue(input({ signals: withSignals({ tests: 'package.json: jest' }) }));
    expect(onlyNotes.whereToStart).toEqual([]);
  });

  it('[LRN-004] names the language, topics and practices shown', () => {
    const report = scoreLearningValue(
      input({
        repository: makeRepo({ topics: ['a', 'b', 'c', 'd', 'e', 'f-g'] }),
        signals: withSignals({ tests: 'test/', ci: 'ci.yml', container: 'Dockerfile', typeChecking: 'tsconfig.json' })
      })
    );
    expect(report.keyLearnings).toEqual([
      'Idiomatic TypeScript in a real project',
      'How a is implemented',
      'How b is implemented',
      'How c is implemented',
      'How d is implemented',
      'How e is implemented',
      'How the project structures and writes its tests',
      'CI/CD pipeline configuration',
      'Containerising an application',
      'Static type checking setup'
    ]);
    const typedOnly = scoreLearningValue(
      input({
        repository: makeRepo({ language: null, topics: [] }),
        signals: withSignals({ typeChecking: 'Rust is statically typed' })
      })
    );
    expect(typedOnly.keyLearnings).toEqual([]);
  });
});

describe('analyzeLearningValue', () => {
  it('fetches the repository, file index and commits', async () => {
    const github = new FakeGitHub();
    github.addRepo({ dirs: { '': dir('', 'README.md', 'examples/') }, commits: [commitDaysAgo(1)] });
    const report = await analyzeLearningValue(github, 'acme', 'widget', NOW);
    expect(report.dimensions.examples.score).toBe(100);
    expect(report.description).toBe('A widget library');
    expect(github.calls.map(c => c.method).sort()).toEqual([
      'getRepository',
      'listCommits',
      'listDirectory',
      'listDirectory',
      'listDirectory'
    ]);
  });
});
