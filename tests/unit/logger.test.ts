import { describe, expect, it, vi } from 'vitest';
import { createLogger, silentLogger } from '../../src/logger.js';

describe('createLogger', () => {
  it('[SRV-008] writes prefixed lines and respects the level', () => {
    const lines: string[] = [];
    const logger = createLogger('warn', line => lines.push(line));
    logger.debug('d');
    logger.info('i');
    logger.warn('w');
    logger.error('e');
    expect(lines).toEqual(['[prodcheck-mcp] WARN w\n', '[prodcheck-mcp] ERROR e\n']);
  });

  it('[SRV-008] writes to stderr, never stdout, by default', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    createLogger('debug').info('hello');
    expect(stderr).toHaveBeenCalledWith('[prodcheck-mcp] INFO hello\n');
    expect(stdout).not.toHaveBeenCalled();
  });

  it('[SRV-008] silent logs nothing', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    silentLogger.error('nothing');
    expect(stderr).not.toHaveBeenCalled();
  });
});
