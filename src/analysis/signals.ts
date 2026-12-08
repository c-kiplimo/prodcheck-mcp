/**
 * Detects engineering-practice signals from a repository's file listing.
 *
 * Detection is a pure function of a FileIndex: the entries of the root,
 * .github, .github/workflows and docs directories, plus the package.json and
 * pyproject.toml manifests, where many projects configure their tools.
 * Every detected signal carries the evidence that triggered it, so results
 * can be checked by hand.
 */

import type { DirEntry, GitHubApi } from '../github/types.js';

export interface FileIndex {
  root: DirEntry[];
  github: DirEntry[];
  workflows: DirEntry[];
  docs: DirEntry[];
  /** Raw text of root manifests, when present. */
  manifests: { packageJson?: string; pyproject?: string };
}

export interface Signal {
  detected: boolean;
  evidence: string[];
}

export interface RepoSignals {
  readme: Signal;
  license: Signal;
  contributing: Signal;
  codeOfConduct: Signal;
  securityPolicy: Signal;
  issueTemplates: Signal;
  pullRequestTemplate: Signal;
  tests: Signal;
  ci: Signal;
  linting: Signal;
  formatting: Signal;
  typeChecking: Signal;
  lockfile: Signal;
  dependencyUpdates: Signal;
  securityScanning: Signal;
  changelog: Signal;
  docs: Signal;
  examples: Signal;
  container: Signal;
}

/**
 * Fetches what a FileIndex needs: 3 directory listings, then the docs listing
 * and manifests only when they exist (3 to 6 API calls).
 */
export async function fetchFileIndex(github: GitHubApi, owner: string, repo: string): Promise<FileIndex> {
  const [rootOrNull, githubDir, workflows] = await Promise.all([
    github.listDirectory(owner, repo, ''),
    github.listDirectory(owner, repo, '.github'),
    github.listDirectory(owner, repo, '.github/workflows')
  ]);
  const root = rootOrNull ?? [];
  const fileNamed = (name: string) => root.find(e => e.type === 'file' && e.name.toLowerCase() === name);
  const docsDir = root.find(e => e.type === 'dir' && /^docs?$/i.test(e.name));
  const packageJson = fileNamed('package.json');
  const pyproject = fileNamed('pyproject.toml');

  const [docs, packageJsonText, pyprojectText] = await Promise.all([
    docsDir ? github.listDirectory(owner, repo, docsDir.path) : null,
    packageJson ? github.getFileText(owner, repo, packageJson.path) : null,
    pyproject ? github.getFileText(owner, repo, pyproject.path) : null
  ]);

  return {
    root,
    github: githubDir ?? [],
    workflows: workflows ?? [],
    docs: docs ?? [],
    manifests: {
      ...(packageJsonText ? { packageJson: packageJsonText } : {}),
      ...(pyprojectText ? { pyproject: pyprojectText } : {})
    }
  };
}

interface ManifestTools {
  linting: string[];
  formatting: string[];
  tests: string[];
  typeChecking: string[];
}

const NPM_TOOLS: Record<keyof ManifestTools, string[]> = {
  linting: ['eslint', 'xo', 'standard', '@biomejs/biome', 'oxlint', 'tslint'],
  formatting: ['prettier', '@biomejs/biome', 'dprint'],
  tests: ['jest', 'vitest', 'mocha', 'ava', 'tap', 'uvu', '@playwright/test', 'cypress', 'jasmine', 'karma'],
  typeChecking: ['typescript']
};

const PYPROJECT_TOOLS: Record<keyof ManifestTools, RegExp[]> = {
  linting: [/^\[tool\.(ruff|pylint|flake8)\b/m, /["']ruff[><=~!\s"']/],
  formatting: [/^\[tool\.(black|isort)\b/m, /\[tool\.ruff\.format\]/],
  tests: [/^\[tool\.pytest\b/m, /["']pytest[><=~!\s"']/],
  typeChecking: [/^\[tool\.(mypy|pyright)\b/m, /["'](mypy|pyright)[><=~!\s"']/]
};

/** Reads tool usage from package.json dependencies/scripts and pyproject.toml sections. */
export function detectManifestTools(manifests: FileIndex['manifests']): ManifestTools {
  const found: ManifestTools = { linting: [], formatting: [], tests: [], typeChecking: [] };

  if (manifests.packageJson) {
    let pkg: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(manifests.packageJson);
      pkg = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null;
    } catch {
      pkg = null; // A malformed manifest is ignored, not fatal.
    }
    if (pkg) {
      const deps = new Set(
        ['dependencies', 'devDependencies', 'peerDependencies'].flatMap(key =>
          typeof pkg[key] === 'object' && pkg[key] !== null ? Object.keys(pkg[key]) : []
        )
      );
      for (const kind of Object.keys(NPM_TOOLS) as Array<keyof ManifestTools>) {
        for (const name of NPM_TOOLS[kind]) if (deps.has(name)) found[kind].push(`package.json: ${name}`);
      }
      if ('eslintConfig' in pkg) found.linting.push('package.json: eslintConfig');
      if ('xo' in pkg && !deps.has('xo')) found.linting.push('package.json: xo');
      if ('prettier' in pkg && !deps.has('prettier')) found.formatting.push('package.json: prettier');
      const scripts = typeof pkg.scripts === 'object' && pkg.scripts !== null ? (pkg.scripts as Record<string, unknown>) : {};
      const testScript = typeof scripts.test === 'string' ? scripts.test : '';
      if (testScript && !/no test specified/.test(testScript) && found.tests.length === 0) {
        found.tests.push('package.json: test script');
      }
    }
  }

  if (manifests.pyproject) {
    const text = manifests.pyproject;
    for (const kind of Object.keys(PYPROJECT_TOOLS) as Array<keyof ManifestTools>) {
      if (PYPROJECT_TOOLS[kind].some(pattern => pattern.test(text)))
        found[kind].push(`pyproject.toml: ${kind === 'tests' ? 'pytest' : 'tool config'}`);
    }
  }
  return found;
}

type Matcher = RegExp;

function find(entries: DirEntry[], matcher: Matcher, type?: DirEntry['type']): string[] {
  return entries
    .filter(entry => (type ? entry.type === type : true) && matcher.test(entry.name))
    .map(entry => (entry.type === 'dir' ? `${entry.path}/` : entry.path));
}

function signal(...evidence: string[][]): Signal {
  const flat = evidence.flat();
  return { detected: flat.length > 0, evidence: flat };
}

/** Languages whose compilers type-check every build. */
export const STATICALLY_TYPED_LANGUAGES = new Set([
  'TypeScript',
  'Rust',
  'Go',
  'Java',
  'Kotlin',
  'C#',
  'F#',
  'Swift',
  'Scala',
  'Haskell',
  'C',
  'C++',
  'Dart',
  'Elm',
  'OCaml',
  'Zig',
  'Nim',
  'Crystal',
  'Objective-C',
  'Gleam'
]);

const WORKFLOW_FILE = /\.ya?ml$/i;
const SECURITY_WORKFLOW = /(codeql|security|snyk|trivy|semgrep|scorecard|gitleaks|osv|dependency-review|audit)/i;

export function detectSignals(index: FileIndex, repo: { license: string | null; language: string | null }): RepoSignals {
  const { root, github, workflows, docs } = index;
  const all = [...root, ...github, ...docs];
  const workflowFiles = find(workflows, WORKFLOW_FILE, 'file');
  const manifest = detectManifestTools(index.manifests ?? {});

  const typedConfigs = find(
    root,
    /^(tsconfig(\..+)?\.json|jsconfig\.json|mypy\.ini|\.mypy\.ini|pyrightconfig\.json|\.flowconfig)$/i
  );
  const typedLanguage =
    repo.language && STATICALLY_TYPED_LANGUAGES.has(repo.language) ? [`${repo.language} is statically typed`] : [];
  const typed = [...typedConfigs, ...manifest.typeChecking];

  return {
    readme: signal(find([...root, ...github], /^readme(\.[a-z]+)?$/i, 'file')),
    license: signal(repo.license ? [repo.license] : find(root, /^(licen[sc]e|copying)(\.[a-z]+)?$/i, 'file')),
    contributing: signal(find(all, /^contributing(\.[a-z]+)?$/i, 'file')),
    codeOfConduct: signal(find(all, /^code[_-]of[_-]conduct(\.[a-z]+)?$/i, 'file')),
    securityPolicy: signal(find(all, /^security(\.[a-z]+)?$/i, 'file')),
    issueTemplates: signal(
      find(github, /^issue_template$/i, 'dir'),
      find([...root, ...github], /^issue_template(\.[a-z]+)?$/i, 'file')
    ),
    pullRequestTemplate: signal(
      find([...root, ...github, ...docs], /^pull_request_template(\.[a-z]+)?$/i, 'file'),
      find(github, /^pull_request_template$/i, 'dir')
    ),
    tests: signal(
      find(root, /^(tests?|__tests__|specs?|testing|e2e|cypress|playwright)$/i, 'dir'),
      find(
        root,
        /^(jest|vitest|karma|playwright|cypress|ava|mocha)\.config\.[cm]?[jt]s$|^\.mocharc(\.[a-z]+)?$|^(pytest\.ini|tox\.ini|noxfile\.py|conftest\.py|phpunit\.xml(\.dist)?)$|_test\.go$/i,
        'file'
      ),
      manifest.tests
    ),
    ci: signal(
      workflowFiles,
      find(
        root,
        /^(\.gitlab-ci\.yml|\.travis\.yml|jenkinsfile|azure-pipelines\.yml|\.drone\.yml|bitbucket-pipelines\.yml|appveyor\.yml|\.cirrus\.yml)$/i,
        'file'
      ),
      find(root, /^(\.circleci|\.buildkite)$/i, 'dir')
    ),
    linting: signal(
      find(
        root,
        /^(\.eslintrc(\.[a-z]+)?|eslint\.config\.[cm]?[jt]s|biome\.jsonc?|\.pylintrc|pylintrc|\.flake8|ruff\.toml|\.ruff\.toml|\.rubocop\.yml|\.golangci\.ya?ml|phpcs\.xml(\.dist)?|\.stylelintrc(\.[a-z]+)?|clippy\.toml|\.clang-tidy|\.swiftlint\.yml|detekt\.yml|\.credo\.exs|oxlintrc\.json|\.oxlintrc\.json)$/i
      ),
      manifest.linting
    ),
    formatting: signal(
      find(
        root,
        /^(\.prettierrc(\.[a-z]+)?|prettier\.config\.[cm]?[jt]s|\.editorconfig|rustfmt\.toml|\.rustfmt\.toml|\.clang-format|\.scalafmt\.conf|\.formatter\.exs|dprint\.json)$/i
      ),
      manifest.formatting
    ),
    typeChecking: signal(typed, typed.length > 0 ? [] : typedLanguage),
    lockfile: signal(
      find(
        root,
        /^(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|gemfile\.lock|poetry\.lock|pipfile\.lock|uv\.lock|pdm\.lock|composer\.lock|go\.sum|cargo\.lock|mix\.lock|pubspec\.lock|packages\.lock\.json|gradle\.lockfile|package\.resolved|flake\.lock)$/i,
        'file'
      )
    ),
    dependencyUpdates: signal(
      find(github, /^(dependabot\.ya?ml|renovate\.json5?)$/i, 'file'),
      find(root, /^(renovate\.json5?|\.renovaterc(\.json)?)$/i, 'file')
    ),
    securityScanning: signal(
      workflowFiles.filter(path => SECURITY_WORKFLOW.test(path.split('/').pop() ?? '')),
      find(root, /^\.snyk$/i, 'file')
    ),
    changelog: signal(find([...root, ...docs], /^(changelog|changes|history|releases|news)(\.[a-z]+)?$/i, 'file')),
    docs: signal(
      find(root, /^(docs?|documentation|website|site|book|guide)$/i, 'dir'),
      find(root, /^(mkdocs\.ya?ml|docusaurus\.config\.[cm]?[jt]s|book\.toml|\.readthedocs\.ya?ml)$/i, 'file')
    ),
    examples: signal(find(root, /^(examples?|samples?|demos?|playground|cookbook)$/i, 'dir')),
    container: signal(find(root, /^(dockerfile|containerfile|(docker-)?compose\.ya?ml)$/i, 'file'))
  };
}

/** Plain detected/not-detected view, for compact outputs. */
export function signalFlags(signals: RepoSignals): Record<keyof RepoSignals, boolean> {
  const entries = Object.entries(signals) as Array<[keyof RepoSignals, Signal]>;
  return Object.fromEntries(entries.map(([key, value]) => [key, value.detected])) as Record<keyof RepoSignals, boolean>;
}
