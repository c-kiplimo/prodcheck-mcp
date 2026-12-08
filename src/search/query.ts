/**
 * Pure builders for GitHub search queries. All user text passes through
 * these helpers so it cannot inject extra search qualifiers.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Normalizes free text into GitHub's topic format: "Machine Learning" -> "machine-learning". */
export function normalizeTopic(topic: string): string {
  return topic
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 50)
    .replace(/^-+|-+$/g, '');
}

/**
 * Turns free text into plain search keywords. Quotes, colons and parentheses
 * are removed so the text cannot add qualifiers such as `repo:` or `user:`.
 */
export function sanitizeKeywords(text: string): string {
  return (
    text
      .split(/\s+/)
      // Drop exclusions such as "-language:go" whole, before punctuation splits them apart.
      .filter(word => !word.startsWith('-'))
      .join(' ')
      .replace(/["'`:()\\]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length > 0 && !/^(AND|OR|NOT)$/.test(word) && !word.startsWith('-'))
      .join(' ')
  );
}

/** Formats a language for a `language:` qualifier, quoting names with spaces ("Jupyter Notebook"). */
export function languageQualifier(language: string): string {
  const cleaned = language.replace(/["\\]/g, '').trim();
  return /\s/.test(cleaned) ? `language:"${cleaned}"` : `language:${cleaned}`;
}

/** YYYY-MM-DD for the day `days` before `now`. */
export function isoDateDaysAgo(days: number, now: Date): string {
  return new Date(now.getTime() - days * DAY_MS).toISOString().slice(0, 10);
}

export interface RepoQuery {
  keywords?: string;
  languages?: string[];
  topics?: string[];
  minStars?: number;
  maxStars?: number;
  createdAfter?: string;
  pushedAfter?: string;
  minGoodFirstIssues?: number;
  minHelpWantedIssues?: number;
  excludeForks?: boolean;
}

export function buildRepoQuery(q: RepoQuery): string {
  const parts: string[] = [];

  const keywords = q.keywords ? sanitizeKeywords(q.keywords) : '';
  if (keywords) parts.push(keywords, 'in:name,description,topics');

  // GitHub treats repeated language: qualifiers as OR.
  for (const language of q.languages ?? []) {
    if (language.trim()) parts.push(languageQualifier(language));
  }
  // Repeated topic: qualifiers are AND: a repo must carry every topic.
  for (const topic of q.topics ?? []) {
    const normalized = normalizeTopic(topic);
    if (normalized) parts.push(`topic:${normalized}`);
  }

  if (q.minStars !== undefined && q.maxStars !== undefined) parts.push(`stars:${q.minStars}..${q.maxStars}`);
  else if (q.minStars !== undefined) parts.push(`stars:>=${q.minStars}`);
  else if (q.maxStars !== undefined) parts.push(`stars:<=${q.maxStars}`);

  if (q.createdAfter) parts.push(`created:>${q.createdAfter}`);
  if (q.pushedAfter) parts.push(`pushed:>${q.pushedAfter}`);
  if (q.minGoodFirstIssues !== undefined) parts.push(`good-first-issues:>=${q.minGoodFirstIssues}`);
  if (q.minHelpWantedIssues !== undefined) parts.push(`help-wanted-issues:>=${q.minHelpWantedIssues}`);
  if (q.excludeForks) parts.push('fork:false');

  parts.push('archived:false', 'is:public');
  return parts.join(' ');
}

export const BEGINNER_LABELS = ['good first issue', 'good-first-issue', 'beginner', 'easy'];
export const HELP_WANTED_LABELS = ['help wanted', 'help-wanted'];

export interface IssueQuery {
  labels: string[];
  languages?: string[];
  repositories?: string[];
  unassignedOnly?: boolean;
  updatedAfter?: string;
}

export function buildIssueQuery(q: IssueQuery): string {
  const parts = ['is:issue', 'is:open', 'archived:false'];
  // Comma-separated label values are OR.
  parts.push(`label:${q.labels.map(label => `"${label.replace(/"/g, '')}"`).join(',')}`);
  for (const language of q.languages ?? []) {
    if (language.trim()) parts.push(languageQualifier(language));
  }
  for (const repository of q.repositories ?? []) {
    if (/^[\w.-]+\/[\w.-]+$/.test(repository)) parts.push(`repo:${repository}`);
  }
  if (q.unassignedOnly) parts.push('no:assignee');
  if (q.updatedAfter) parts.push(`updated:>${q.updatedAfter}`);
  return parts.join(' ');
}
