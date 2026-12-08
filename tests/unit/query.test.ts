import { describe, expect, it } from 'vitest';
import {
  BEGINNER_LABELS,
  buildIssueQuery,
  buildRepoQuery,
  isoDateDaysAgo,
  languageQualifier,
  normalizeTopic,
  sanitizeKeywords
} from '../../src/search/query.js';

describe('normalizeTopic', () => {
  it.each([
    ['Machine Learning', 'machine-learning'],
    ['  LLM  ', 'llm'],
    ['C++ / Rust!!', 'c-rust'],
    ['--already-hyphenated--', 'already-hyphenated'],
    ['Ünïcode Topic', 'n-code-topic']
  ])('[QRY-001] normalizes %j to %j', (input, expected) => {
    expect(normalizeTopic(input)).toBe(expected);
  });

  it('[QRY-001] caps topics at 50 characters without a trailing hyphen', () => {
    const topic = normalizeTopic(`${'a'.repeat(49)} b`);
    expect(topic.length).toBeLessThanOrEqual(50);
    expect(topic.endsWith('-')).toBe(false);
  });
});

describe('sanitizeKeywords', () => {
  it.each([
    ['vector "db":x', 'vector db x'],
    ['repo:evil/repo user:me', 'repo evil/repo user me'],
    ['web (framework)', 'web framework'],
    ['fast AND small OR tiny NOT big', 'fast small tiny big'],
    ['rust -language:go', 'rust'],
    ['back\\slash', 'back slash'],
    ['   ', '']
  ])('[QRY-002] turns %j into %j', (input, expected) => {
    expect(sanitizeKeywords(input)).toBe(expected);
  });
});

describe('buildRepoQuery', () => {
  it('[QRY-003] searches keywords in name, description and topics', () => {
    expect(buildRepoQuery({ keywords: 'vector database' })).toBe(
      'vector database in:name,description,topics archived:false is:public'
    );
  });

  it('[QRY-003] drops the keyword clause when sanitizing leaves nothing', () => {
    expect(buildRepoQuery({ keywords: '"::"' })).toBe('archived:false is:public');
  });

  it('[QRY-004] adds one language qualifier per language and quotes names with spaces', () => {
    expect(buildRepoQuery({ languages: ['Go', 'Jupyter Notebook', ' '] })).toBe(
      'language:Go language:"Jupyter Notebook" archived:false is:public'
    );
    expect(languageQualifier('Fo"o')).toBe('language:Foo');
  });

  it('[QRY-005] adds one normalized topic qualifier per topic and skips empty ones', () => {
    expect(buildRepoQuery({ topics: ['Machine Learning', 'rag', '!!!'] })).toBe(
      'topic:machine-learning topic:rag archived:false is:public'
    );
  });

  it.each([
    [{ minStars: 10, maxStars: 500 }, 'stars:10..500'],
    [{ minStars: 10 }, 'stars:>=10'],
    [{ maxStars: 500 }, 'stars:<=500']
  ])('[QRY-006] builds star bounds for %j', (bounds, expected) => {
    expect(buildRepoQuery(bounds)).toBe(`${expected} archived:false is:public`);
  });

  it('[QRY-007] always ends with archived:false is:public', () => {
    expect(buildRepoQuery({})).toBe('archived:false is:public');
  });

  it('[QRY-007] adds optional filters only when requested', () => {
    expect(
      buildRepoQuery({
        createdAfter: '2026-01-01',
        pushedAfter: '2026-02-01',
        minGoodFirstIssues: 1,
        minHelpWantedIssues: 2,
        excludeForks: true
      })
    ).toBe(
      'created:>2026-01-01 pushed:>2026-02-01 good-first-issues:>=1 help-wanted-issues:>=2 fork:false archived:false is:public'
    );
  });
});

describe('buildIssueQuery', () => {
  it('[QRY-008] always includes the base filters and one OR-ed label qualifier', () => {
    expect(buildIssueQuery({ labels: ['good first issue', 'say "hi"'] })).toBe(
      'is:issue is:open archived:false label:"good first issue","say hi"'
    );
    expect(buildIssueQuery({ labels: BEGINNER_LABELS })).toContain(
      'label:"good first issue","good-first-issue","beginner","easy"'
    );
  });

  it('[QRY-009] adds repo qualifiers only for well-formed owner/name values', () => {
    const query = buildIssueQuery({ labels: ['bug'], repositories: ['vitejs/vite', 'bad value', 'a/b c', 'x/y.z'] });
    expect(query).toContain('repo:vitejs/vite');
    expect(query).toContain('repo:x/y.z');
    expect(query).not.toContain('bad');
    expect(query).not.toContain('a/b');
  });

  it('[QRY-009] adds languages, no:assignee and updated filters when requested', () => {
    expect(buildIssueQuery({ labels: ['bug'], languages: ['Rust', ''], unassignedOnly: true, updatedAfter: '2026-03-01' })).toBe(
      'is:issue is:open archived:false label:"bug" language:Rust no:assignee updated:>2026-03-01'
    );
  });
});

describe('isoDateDaysAgo', () => {
  it('[QRY-010] returns the UTC date N days earlier', () => {
    const now = new Date('2026-03-01T01:00:00Z');
    expect(isoDateDaysAgo(1, now)).toBe('2026-02-28');
    expect(isoDateDaysAgo(0, now)).toBe('2026-03-01');
    expect(isoDateDaysAgo(30, now)).toBe('2026-01-30');
  });
});
