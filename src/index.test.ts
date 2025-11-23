import { describe, it, expect, vi, beforeEach } from 'vitest';
import { viteGitPlugin } from './index';
import type { Plugin } from 'vite';
import * as gitUtils from './git-utils';

// Mock git-utils
vi.mock('./git-utils');

// Helper to call plugin hooks that might be ObjectHook format
function callResolveId(plugin: Plugin, source: string, importer: string | undefined, options: any) {
  const hook = plugin.resolveId;
  if (!hook) return null;
  if (typeof hook === 'function') {
    return hook.call({} as any, source, importer, options);
  }
  return hook.handler.call({} as any, source, importer, options);
}

function callLoad(plugin: Plugin, id: string, options: any) {
  const hook = plugin.load;
  if (!hook) return null;
  if (typeof hook === 'function') {
    return hook.call({} as any, id, options);
  }
  return hook.handler.call({} as any, id, options);
}

describe('viteGitPlugin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('plugin metadata', () => {
    it('should have correct name', () => {
      const plugin = viteGitPlugin();
      expect(plugin.name).toBe('vite-git-plugin');
    });
  });

  describe('resolveId', () => {
    it('should return null when no importer', () => {
      const plugin = viteGitPlugin();
      const result = callResolveId(plugin, './module.js', undefined, {} as any);
      expect(result).toBeNull();
    });

    it('should return null when importer has no git query param', () => {
      const plugin = viteGitPlugin();
      const result = callResolveId(
        plugin,
        './module.js',
        'file:///src/index.js',
        {} as any
      );
      expect(result).toBeNull();
    });

    it('should propagate git query param to relative imports', () => {
      const plugin = viteGitPlugin();
      const result = callResolveId(
        plugin,
        './module.js',
        'file:///src/index.js?git=main',
        {} as any
      );
      expect(result).toBe('/src/module.js?git=main');
    });

    it('should handle nested relative paths', () => {
      const plugin = viteGitPlugin();
      const result = callResolveId(
        plugin,
        '../utils/helper.js',
        'file:///src/components/App.js?git=main',
        {} as any
      );
      expect(result).toBe('/src/utils/helper.js?git=main');
    });

    it('should handle different git references', () => {
      const plugin = viteGitPlugin();
      
      const result1 = callResolveId(
        plugin,
        './module.js',
        'file:///src/index.js?git=feature/branch',
        {} as any
      );
      expect(result1).toBe('/src/module.js?git=feature%2Fbranch');

      const result2 = callResolveId(
        plugin,
        './module.js',
        'file:///src/index.js?git=v1.0.0',
        {} as any
      );
      expect(result2).toBe('/src/module.js?git=v1.0.0');
    });
  });

  describe('load', () => {
    it('should return null when no git query param', () => {
      const plugin = viteGitPlugin();
      const result = callLoad(plugin, '/src/index.js', {} as any);
      expect(result).toBeNull();
    });

    it('should throw error when git ref does not exist', () => {
      vi.mocked(gitUtils.gitRefExists).mockReturnValue(false);

      const plugin = viteGitPlugin();
      
      expect(() => {
        callLoad(plugin, '/src/index.js?git=invalid-ref', {} as any);
      }).toThrow("Git reference 'invalid-ref' does not exist");
    });

    it('should load file from git when git ref exists', () => {
      vi.mocked(gitUtils.gitRefExists).mockReturnValue(true);
      vi.mocked(gitUtils.readFileFromGit).mockReturnValue('file content from git');

      const plugin = viteGitPlugin();
      const result = callLoad(plugin, '/src/index.js?git=main', {} as any);

      expect(result).toBe('file content from git');
      expect(gitUtils.readFileFromGit).toHaveBeenCalledWith('main', '/src/index.js', undefined);
    });

    it('should handle Windows-style paths', () => {
      vi.mocked(gitUtils.gitRefExists).mockReturnValue(true);
      vi.mocked(gitUtils.readFileFromGit).mockReturnValue('content');

      const plugin = viteGitPlugin();
      callLoad(plugin, 'd:/project/src/index.js?git=main', {} as any);

      expect(gitUtils.readFileFromGit).toHaveBeenCalledWith('main', 'd:/project/src/index.js', undefined);
    });

    it('should throw error when readFileFromGit fails', () => {
      vi.mocked(gitUtils.gitRefExists).mockReturnValue(true);
      vi.mocked(gitUtils.readFileFromGit).mockImplementation(() => {
        throw new Error('Git read failed');
      });

      const plugin = viteGitPlugin();

      expect(() => {
        callLoad(plugin, '/src/index.js?git=main', {} as any);
      }).toThrow('Failed to load /src/index.js from git ref main');
    });
  });

  describe('debug mode', () => {
    it('should not log when debug is disabled', () => {
      const consoleSpy = vi.spyOn(console, 'log');
      vi.mocked(gitUtils.gitRefExists).mockReturnValue(true);
      vi.mocked(gitUtils.readFileFromGit).mockReturnValue('content');

      const plugin = viteGitPlugin({ debug: false });
      callLoad(plugin, 'file:///src/index.js?git=main', {} as any);

      expect(consoleSpy).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    });

    it('should log when debug is enabled', () => {
      const consoleSpy = vi.spyOn(console, 'log');
      vi.mocked(gitUtils.gitRefExists).mockReturnValue(true);
      vi.mocked(gitUtils.readFileFromGit).mockReturnValue('content');

      const plugin = viteGitPlugin({ debug: true });
      callLoad(plugin, '/src/index.js?git=main', {} as any);

      expect(consoleSpy).toHaveBeenCalledWith(
        '[vite-git-plugin]',
        'Loading /src/index.js from git ref main'
      );
      consoleSpy.mockRestore();
    });
  });
});
