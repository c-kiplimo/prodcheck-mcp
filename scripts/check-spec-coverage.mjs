#!/usr/bin/env node
/**
 * Spec-driven development gate: every requirement ID defined in specs/ must be
 * cited by at least one test, and tests may only cite IDs that exist.
 *
 * A requirement is defined by a list item starting with its bold ID: "- **ABC-001** ...".
 * A test cites it with the ID in square brackets in its name: "[ABC-001]".
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const DEFINITION = /^\s*-\s+\*\*([A-Z]{2,5}-\d{3})\*\*/gm;
const CITATION = /\[([A-Z]{2,5}-\d{3})\]/g;

function walk(dir, ext) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path, ext) : path.endsWith(ext) ? [path] : [];
  });
}

const defined = new Map();
const duplicates = [];
// specs/README.md documents the format with example IDs, so it is skipped.
for (const file of walk(join(root, 'specs'), '.md').filter(f => !f.endsWith('README.md'))) {
  for (const [, id] of readFileSync(file, 'utf8').matchAll(DEFINITION)) {
    if (defined.has(id)) duplicates.push(`${id} (${relative(root, defined.get(id))} and ${relative(root, file)})`);
    defined.set(id, file);
  }
}

const cited = new Map();
for (const file of walk(join(root, 'tests'), '.ts')) {
  for (const [, id] of readFileSync(file, 'utf8').matchAll(CITATION)) {
    if (!cited.has(id)) cited.set(id, new Set());
    cited.get(id).add(relative(root, file));
  }
}

const uncovered = [...defined.keys()].filter(id => !cited.has(id)).sort();
const unknown = [...cited.keys()].filter(id => !defined.has(id)).sort();

console.log(`Spec coverage: ${defined.size - uncovered.length}/${defined.size} requirements cited by tests`);
for (const id of duplicates) console.error(`  duplicate requirement ID: ${id}`);
for (const id of uncovered) console.error(`  not covered by any test: ${id} (${relative(root, defined.get(id))})`);
for (const id of unknown) console.error(`  cited by tests but not defined in specs/: ${id} (${[...cited.get(id)].join(', ')})`);

if (defined.size === 0 || duplicates.length || uncovered.length || unknown.length) process.exit(1);
