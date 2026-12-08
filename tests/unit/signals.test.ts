import { describe, expect, it } from 'vitest';
import type { FileIndex } from '../../src/analysis/signals.js';
import { detectManifestTools, detectSignals, fetchFileIndex, signalFlags } from '../../src/analysis/signals.js';
import { FakeGitHub } from '../helpers/fake-github.js';
import { dir, makeRepo } from '../helpers/fixtures.js';

const index = (overrides: Partial<FileIndex> = {}): FileIndex => ({
  root: [],
  github: [],
  workflows: [],
  docs: [],
  manifests: {},
  ...overrides
});
const untyped = { license: null, language: 'Python' };

describe('detectSignals', () => {
  it('[SIG-001] marks a signal detected exactly when it has evidence', () => {
    const signals = detectSignals(index({ root: dir('', 'README.md', 'tests/') }), untyped);
    for (const signal of Object.values(signals)) {
      expect(signal.detected).toBe(signal.evidence.length > 0);
    }
    expect(signals.tests.evidence).toEqual(['tests/']);
    expect(signalFlags(signals).readme).toBe(true);
    expect(signalFlags(signals).ci).toBe(false);
  });

  it('[SIG-002] finds community files case-insensitively in root, .github and docs', () => {
    const signals = detectSignals(
      index({
        root: dir('', 'readme.rst'),
        github: dir('.github', 'Contributing.md', 'SECURITY.md', 'ISSUE_TEMPLATE/', 'pull_request_template.md'),
        docs: dir('docs', 'CODE_OF_CONDUCT.md')
      }),
      untyped
    );
    expect(signals.readme.evidence).toEqual(['readme.rst']);
    expect(signals.contributing.evidence).toEqual(['.github/Contributing.md']);
    expect(signals.securityPolicy.evidence).toEqual(['.github/SECURITY.md']);
    expect(signals.codeOfConduct.evidence).toEqual(['docs/CODE_OF_CONDUCT.md']);
    expect(signals.issueTemplates.evidence).toEqual(['.github/ISSUE_TEMPLATE/']);
    expect(signals.pullRequestTemplate.evidence).toEqual(['.github/pull_request_template.md']);
  });

  it.each([
    [dir('', 'test/')],
    [dir('', '__tests__/')],
    [dir('', 'e2e/')],
    [dir('', 'vitest.config.ts')],
    [dir('', 'jest.config.mjs')],
    [dir('', 'conftest.py')],
    [dir('', 'main_test.go')],
    [dir('', '.mocharc.yml')]
  ])('[SIG-003] detects tests from %j', root => {
    expect(detectSignals(index({ root }), untyped).tests.detected).toBe(true);
  });

  it('[SIG-003] ignores a "test" file that is not a directory', () => {
    expect(detectSignals(index({ root: dir('', 'test') }), untyped).tests.detected).toBe(false);
  });

  it('[SIG-004] detects CI from YAML workflows and other providers, not other workflow files', () => {
    expect(
      detectSignals(index({ workflows: dir('.github/workflows', 'ci.yml', 'release.yaml', 'README.md') }), untyped).ci.evidence
    ).toEqual(['.github/workflows/ci.yml', '.github/workflows/release.yaml']);
    expect(detectSignals(index({ workflows: dir('.github/workflows', 'notes.txt') }), untyped).ci.detected).toBe(false);
    expect(detectSignals(index({ root: dir('', '.gitlab-ci.yml') }), untyped).ci.detected).toBe(true);
    expect(detectSignals(index({ root: dir('', '.circleci/') }), untyped).ci.detected).toBe(true);
    expect(detectSignals(index({ root: dir('', 'Jenkinsfile') }), untyped).ci.detected).toBe(true);
  });

  it('[SIG-005] detects linting, formatting and type checking from config files', () => {
    const signals = detectSignals(
      index({ root: dir('', 'eslint.config.js', '.prettierrc', 'tsconfig.json', 'ruff.toml', '.editorconfig') }),
      untyped
    );
    expect(signals.linting.evidence).toEqual(['eslint.config.js', 'ruff.toml']);
    expect(signals.formatting.evidence).toEqual(['.prettierrc', '.editorconfig']);
    expect(signals.typeChecking.evidence).toEqual(['tsconfig.json']);
  });

  it('[SIG-006] counts a statically typed language only when no type config exists', () => {
    const rust = { license: null, language: 'Rust' };
    expect(detectSignals(index(), rust).typeChecking.evidence).toEqual(['Rust is statically typed']);
    expect(
      detectSignals(index({ root: dir('', 'tsconfig.json') }), { license: null, language: 'TypeScript' }).typeChecking.evidence
    ).toEqual(['tsconfig.json']);
    expect(detectSignals(index(), untyped).typeChecking.detected).toBe(false);
    expect(detectSignals(index(), { license: null, language: null }).typeChecking.detected).toBe(false);
  });

  it('[SIG-008] detects dependency updates and security scanning', () => {
    const signals = detectSignals(
      index({
        github: dir('.github', 'dependabot.yml'),
        workflows: dir('.github/workflows', 'codeql.yml', 'ci.yml', 'scorecard.yaml')
      }),
      untyped
    );
    expect(signals.dependencyUpdates.evidence).toEqual(['.github/dependabot.yml']);
    expect(signals.securityScanning.evidence).toEqual(['.github/workflows/codeql.yml', '.github/workflows/scorecard.yaml']);
    expect(detectSignals(index({ root: dir('', 'renovate.json', '.snyk') }), untyped).dependencyUpdates.detected).toBe(true);
    expect(detectSignals(index({ root: dir('', '.snyk') }), untyped).securityScanning.evidence).toEqual(['.snyk']);
  });

  it('[SIG-009] prefers GitHub license detection, then a license file', () => {
    expect(
      detectSignals(index({ root: dir('', 'LICENSE') }), { license: 'Apache-2.0', language: null }).license.evidence
    ).toEqual(['Apache-2.0']);
    expect(detectSignals(index({ root: dir('', 'COPYING') }), untyped).license.evidence).toEqual(['COPYING']);
    expect(detectSignals(index(), untyped).license.detected).toBe(false);
  });

  it('detects lockfiles, changelogs, docs, examples and containers', () => {
    const signals = detectSignals(
      index({ root: dir('', 'pnpm-lock.yaml', 'CHANGELOG.md', 'docs/', 'examples/', 'Dockerfile', 'mkdocs.yml') }),
      untyped
    );
    expect(signals.lockfile.evidence).toEqual(['pnpm-lock.yaml']);
    expect(signals.changelog.evidence).toEqual(['CHANGELOG.md']);
    expect(signals.docs.evidence).toEqual(['docs/', 'mkdocs.yml']);
    expect(signals.examples.evidence).toEqual(['examples/']);
    expect(signals.container.evidence).toEqual(['Dockerfile']);
  });
});

describe('detectManifestTools', () => {
  it('[SIG-005] reads tools from package.json dependencies and config keys', () => {
    const tools = detectManifestTools({
      packageJson: JSON.stringify({
        devDependencies: { eslint: '9', prettier: '3', vitest: '3', typescript: '5' },
        dependencies: { react: '19' }
      })
    });
    expect(tools).toEqual({
      linting: ['package.json: eslint'],
      formatting: ['package.json: prettier'],
      tests: ['package.json: vitest'],
      typeChecking: ['package.json: typescript']
    });
    const keyed = detectManifestTools({ packageJson: JSON.stringify({ eslintConfig: {}, xo: {}, prettier: {} }) });
    expect(keyed.linting).toEqual(['package.json: eslintConfig', 'package.json: xo']);
    expect(keyed.formatting).toEqual(['package.json: prettier']);
  });

  it('[SIG-003] counts a real test script but not the npm placeholder', () => {
    expect(detectManifestTools({ packageJson: JSON.stringify({ scripts: { test: 'node --test' } }) }).tests).toEqual([
      'package.json: test script'
    ]);
    expect(
      detectManifestTools({ packageJson: JSON.stringify({ scripts: { test: 'echo "Error: no test specified" && exit 1' } }) })
        .tests
    ).toEqual([]);
  });

  it('[SIG-005] reads tools from pyproject.toml sections and dependencies', () => {
    const tools = detectManifestTools({
      pyproject:
        '[project]\ndependencies = ["requests"]\n[tool.ruff]\nline-length = 100\n[tool.black]\n[tool.mypy]\nstrict = true\n[tool.pytest.ini_options]\n'
    });
    expect(tools).toEqual({
      linting: ['pyproject.toml: tool config'],
      formatting: ['pyproject.toml: tool config'],
      tests: ['pyproject.toml: pytest'],
      typeChecking: ['pyproject.toml: tool config']
    });
    expect(detectManifestTools({ pyproject: 'dev = ["pytest>=8", "mypy==1.0"]' }).tests).toEqual(['pyproject.toml: pytest']);
  });

  it.each(['{not json', '"a string"', 'null', '[]'])('[SIG-007] ignores a malformed package.json %j', packageJson => {
    expect(detectManifestTools({ packageJson })).toEqual({ linting: [], formatting: [], tests: [], typeChecking: [] });
  });

  it('[SIG-005] feeds manifest evidence into the signals', () => {
    const signals = detectSignals(
      index({ manifests: { packageJson: JSON.stringify({ devDependencies: { xo: '1', ava: '6' } }) } }),
      untyped
    );
    expect(signals.linting.evidence).toEqual(['package.json: xo']);
    expect(signals.tests.evidence).toEqual(['package.json: ava']);
  });
});

describe('fetchFileIndex', () => {
  it('[SIG-010] costs exactly 3 calls when there is no docs directory or manifest', async () => {
    const github = new FakeGitHub();
    github.addRepo({ dirs: { '': dir('', 'README.md', 'src/') } });
    const result = await fetchFileIndex(github, 'acme', 'widget');
    expect(github.calls).toHaveLength(3);
    expect(result.manifests).toEqual({});
    expect(result.docs).toEqual([]);
  });

  it('[SIG-010] lists docs and fetches manifests only when they exist', async () => {
    const github = new FakeGitHub();
    github.addRepo({
      repository: makeRepo(),
      dirs: { '': dir('', 'Docs/', 'package.json', 'pyproject.toml'), Docs: dir('Docs', 'guide.md') },
      files: { 'package.json': '{}', 'pyproject.toml': '[tool.ruff]' }
    });
    const result = await fetchFileIndex(github, 'acme', 'widget');
    expect(github.calls).toHaveLength(6);
    expect(result.docs.map(e => e.path)).toEqual(['Docs/guide.md']);
    expect(result.manifests).toEqual({ packageJson: '{}', pyproject: '[tool.ruff]' });
  });

  it('[SIG-011] turns missing directories into empty listings', async () => {
    const github = new FakeGitHub();
    github.addRepo({ dirs: {} });
    expect(await fetchFileIndex(github, 'acme', 'widget')).toEqual({
      root: [],
      github: [],
      workflows: [],
      docs: [],
      manifests: {}
    });
  });
});
