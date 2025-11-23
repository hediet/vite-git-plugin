import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileFromGit, gitRefExists } from './git-utils';
import { execSync } from 'child_process';

// Mock child_process
vi.mock('child_process');

describe('git-utils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('readFileFromGit', () => {
    it('should execute git show command with correct arguments', () => {
      const mockExecSync = vi.mocked(execSync);
      mockExecSync.mockReturnValue('file content');

      const result = readFileFromGit('main', 'src/index.ts');

      expect(result).toBe('file content');
      expect(mockExecSync).toHaveBeenCalledWith(
        'git show main:src/index.ts',
        { encoding: 'utf-8' }
      );
    });

    it('should handle Windows paths by converting to forward slashes', () => {
      const mockExecSync = vi.mocked(execSync);
      mockExecSync.mockReturnValue('file content');

      readFileFromGit('main', 'src\\components\\App.tsx');

      expect(mockExecSync).toHaveBeenCalledWith(
        'git show main:src/components/App.tsx',
        { encoding: 'utf-8' }
      );
    });

    it('should throw error when git command fails', () => {
      const mockExecSync = vi.mocked(execSync);
      mockExecSync.mockImplementation(() => {
        throw new Error('Command failed');
      });

      expect(() => {
        readFileFromGit('invalid-ref', 'src/index.ts');
      }).toThrow('Failed to read src/index.ts from git ref invalid-ref');
    });

    it('should work with different git references', () => {
      const mockExecSync = vi.mocked(execSync);
      mockExecSync.mockReturnValue('content');

      readFileFromGit('feature/branch', 'file.js');
      expect(mockExecSync).toHaveBeenCalledWith(
        'git show feature/branch:file.js',
        { encoding: 'utf-8' }
      );

      readFileFromGit('v1.0.0', 'file.js');
      expect(mockExecSync).toHaveBeenCalledWith(
        'git show v1.0.0:file.js',
        { encoding: 'utf-8' }
      );

      readFileFromGit('abc123', 'file.js');
      expect(mockExecSync).toHaveBeenCalledWith(
        'git show abc123:file.js',
        { encoding: 'utf-8' }
      );
    });

    it('should handle git index reference', () => {
      const mockExecSync = vi.mocked(execSync);
      mockExecSync.mockReturnValue('staged content');

      const result = readFileFromGit('index', 'src/index.ts');

      expect(result).toBe('staged content');
      expect(mockExecSync).toHaveBeenCalledWith(
        'git show :src/index.ts',
        { encoding: 'utf-8' }
      );
    });

    it('should handle :0 as index reference', () => {
      const mockExecSync = vi.mocked(execSync);
      mockExecSync.mockReturnValue('staged content');

      readFileFromGit(':0', 'src/file.js');

      expect(mockExecSync).toHaveBeenCalledWith(
        'git show :src/file.js',
        { encoding: 'utf-8' }
      );
    });
  });

  describe('gitRefExists', () => {
    it('should return true when git ref exists', () => {
      const mockExecSync = vi.mocked(execSync);
      mockExecSync.mockReturnValue('');

      const result = gitRefExists('main');

      expect(result).toBe(true);
      expect(mockExecSync).toHaveBeenCalledWith(
        'git rev-parse --verify main',
        { stdio: 'ignore' }
      );
    });

    it('should return false when git ref does not exist', () => {
      const mockExecSync = vi.mocked(execSync);
      mockExecSync.mockImplementation(() => {
        throw new Error('Command failed');
      });

      const result = gitRefExists('non-existent-branch');

      expect(result).toBe(false);
    });

    it('should return true for index if in a git repo', () => {
      const mockExecSync = vi.mocked(execSync);
      mockExecSync.mockReturnValue('');

      const result = gitRefExists('index');

      expect(result).toBe(true);
      expect(mockExecSync).toHaveBeenCalledWith(
        'git rev-parse --git-dir',
        { stdio: 'ignore' }
      );
    });

    it('should return false for index if not in a git repo', () => {
      const mockExecSync = vi.mocked(execSync);
      mockExecSync.mockImplementation(() => {
        throw new Error('Not a git repository');
      });

      const result = gitRefExists('index');

      expect(result).toBe(false);
    });
  });
});
