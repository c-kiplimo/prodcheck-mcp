import type { RepoSignals, Signal } from '../../src/analysis/signals.js';

const off: Signal = { detected: false, evidence: [] };

/** A signal set with nothing detected, for scorer tests. */
export function noSignals(): RepoSignals {
  return {
    readme: off,
    license: off,
    contributing: off,
    codeOfConduct: off,
    securityPolicy: off,
    issueTemplates: off,
    pullRequestTemplate: off,
    tests: off,
    ci: off,
    linting: off,
    formatting: off,
    typeChecking: off,
    lockfile: off,
    dependencyUpdates: off,
    securityScanning: off,
    changelog: off,
    docs: off,
    examples: off,
    container: off
  };
}

/** Marks the named signals as detected, with the given evidence (default: the signal name). */
export function withSignals(evidence: Partial<Record<keyof RepoSignals, string | string[]>>): RepoSignals {
  const signals = noSignals();
  for (const [key, value] of Object.entries(evidence) as Array<[keyof RepoSignals, string | string[]]>) {
    const list = Array.isArray(value) ? value : [value];
    signals[key] = { detected: list.length > 0, evidence: list };
  }
  return signals;
}

export function allSignals(): RepoSignals {
  const all = noSignals();
  for (const key of Object.keys(all) as Array<keyof RepoSignals>) all[key] = { detected: true, evidence: [`${key}-evidence`] };
  return all;
}
