import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // The CLI entry point runs as a child process in tests/integration/cli.test.ts,
      // which in-process coverage cannot see.
      exclude: ['src/index.ts'],
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      thresholds: { lines: 95, statements: 95, functions: 95, branches: 90 }
    }
  }
});
