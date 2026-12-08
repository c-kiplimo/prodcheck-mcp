import { createRequire } from 'node:module';

// package.json sits one level above both src/ and dist/, and npm always ships it.
const pkg = createRequire(import.meta.url)('../package.json') as { name: string; version: string };

export const PACKAGE_NAME = pkg.name;
export const VERSION = pkg.version;
