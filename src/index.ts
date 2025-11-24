import type { Plugin } from 'vite';
import { readFileFromGit, gitRefExists } from './git-utils';
import path from 'path';
import fs from 'fs';

export interface ViteGitPluginOptions {
  /**
   * Enable debug logging
   */
  debug?: boolean;
}

const GIT_QUERY_PARAM = 'git';

/**
 * Vite plugin to load files from git references
 * 
 * Usage:
 * - Load page.html?git=main to get the file from the main branch
 * - All dependencies will automatically use the same git reference
 */
export function viteGitPlugin(options: ViteGitPluginOptions = {}): Plugin {
  const { debug = false } = options;
  let root: string | undefined;
  let server: any;
  let gitIndexWatcher: fs.FSWatcher | null = null;

  function log(...args: any[]) {
    if (debug) {
      console.log('[vite-git-plugin]', ...args);
    }
  }

  return {
    name: 'vite-git-plugin',
    enforce: 'pre',

    configResolved(config) {
      root = config.root;
    },

    configureServer(viteServer) {
      server = viteServer;
      
      // Watch the git index file for changes to support HMR for git=index
      if (root) {
        const gitIndexPath = path.join(root, '.git', 'index');
        
        if (fs.existsSync(gitIndexPath)) {
          log('Watching git index for changes:', gitIndexPath);
          
          gitIndexWatcher = fs.watch(gitIndexPath, (eventType) => {
            log('Git index changed event:', eventType);
            
            // Small delay to ensure git has finished writing
            setTimeout(() => {
              log('Processing git index change - invalidating all git=index modules');
              
              // Find and invalidate all modules loaded with git=index
              const modulesToInvalidate: any[] = [];
              
              server.moduleGraph.urlToModuleMap.forEach((mod: any, url: any) => {
                if (url.includes(`${GIT_QUERY_PARAM}=index`)) {
                  log('Found git=index module:', url);
                  modulesToInvalidate.push(mod);
                }
              });
              
              log(`Invalidating ${modulesToInvalidate.length} modules`);
              
              // Invalidate the modules and clear transform cache
              modulesToInvalidate.forEach(mod => {
                server.moduleGraph.invalidateModule(mod, new Set(), Date.now(), true);
              });
              
              // Only send HMR update if there are modules using git=index
              if (modulesToInvalidate.length > 0) {
                log('Sending git-index-update custom event');
                server.ws.send({
                  type: 'custom',
                  event: 'git-index-update',
                  data: {}
                });
              }
            }, 50);
          });
        } else {
          log('Git index file not found, skipping watch');
        }
      }
    },

    handleHotUpdate({ file, server }) {
      // When a file in the working directory changes, invalidate any modules
      // that are loaded from git for that same file
      if (!root) return;

      const relativePath = path.relative(root, file).replace(/\\/g, '/');
      log('File changed:', relativePath);

      // Find all modules that are this file with a git query param
      const modulesToInvalidate: any[] = [];
      
      server.moduleGraph.urlToModuleMap.forEach((mod, url) => {
        if (url.includes(GIT_QUERY_PARAM)) {
          // Check if this module is for the changed file
          const urlObj = new URL(url, 'file://');
          const gitRef = urlObj.searchParams.get(GIT_QUERY_PARAM);
          const modulePath = urlObj.pathname;
          
          // If loading from index, invalidate when file changes (since git add might happen)
          // For other refs, still invalidate to allow development workflow
          if (modulePath.includes(relativePath) || url.includes(relativePath)) {
            log(`Invalidating git module (ref=${gitRef}):`, url);
            modulesToInvalidate.push(mod);
          }
        }
      });

      // Also check for HTML files
      if (file.endsWith('.html')) {
        log('HTML file changed, triggering full reload for git-loaded HTML');
        server.ws.send({
          type: 'full-reload',
          path: '*'
        });
      }

      return modulesToInvalidate;
    },

    resolveId(source, importer, options) {
      // Parse the importer to extract git reference
      if (importer) {
        const url = new URL(importer, 'file://');
        const gitRef = url.searchParams.get(GIT_QUERY_PARAM);

        if (gitRef) {
          // If the importer has a git reference, propagate it to the imported module
          const resolvedSource = source.startsWith('.') 
            ? path.posix.join(path.posix.dirname(url.pathname), source)
            : source;
          
          const newUrl = new URL(resolvedSource, 'file://');
          newUrl.searchParams.set(GIT_QUERY_PARAM, gitRef);
          
          log(`Propagating git=${gitRef} from ${importer} to ${source}`);
          return newUrl.pathname + newUrl.search;
        }
      }

      return null;
    },

    load(id) {
      const url = new URL(id, 'file://');
      const gitRef = url.searchParams.get(GIT_QUERY_PARAM);

      if (!gitRef) {
        return null;
      }

      // Validate git reference exists
      if (!gitRefExists(gitRef, root)) {
        throw new Error(`Git reference '${gitRef}' does not exist`);
      }

      // The id from Vite is the full file path with query string
      // Extract just the file path without query params
      const idWithoutQuery = id.split('?')[0];
      
      // Calculate path relative to git root
      let relativePath: string;
      if (root) {
        relativePath = path.relative(root, idWithoutQuery).replace(/\\/g, '/');
      } else {
        relativePath = idWithoutQuery.replace(/\\/g, '/');
      }
      
      log(`Loading ${relativePath} from git ref ${gitRef}`);

      try {
        const content = readFileFromGit(gitRef, relativePath, root);
        return content;
      } catch (error) {
        throw new Error(`Failed to load ${relativePath} from git ref ${gitRef}: ${error}`);
      }
    },

    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        log('transformIndexHtml called');
        log('  ctx.filename:', ctx.filename);
        log('  ctx.originalUrl:', ctx.originalUrl);
        log('  ctx.server:', !!ctx.server);
        log('  html length:', html.length);
        log('  html preview:', html.substring(0, 100));
        
        // In dev mode, check the originalUrl for query parameters
        // In build mode, check the filename
        const urlToCheck = ctx.server ? ctx.originalUrl : ctx.filename;
        
        log('  urlToCheck:', urlToCheck);
        
        if (!urlToCheck) {
          log('  No URL to check, returning original HTML');
          return html;
        }
        
        // Parse URL to extract git query parameter
        const url = new URL(urlToCheck, 'http://localhost');
        const gitRef = url.searchParams.get(GIT_QUERY_PARAM);

        log('  gitRef:', gitRef);

        if (!gitRef) {
          log('  No git ref, returning original HTML');
          return html;
        }

        // Validate git reference exists
        if (!gitRefExists(gitRef, root)) {
          throw new Error(`Git reference '${gitRef}' does not exist`);
        }

        // For dev server, we need to get the actual file path from filename
        // For build, filename is already the full path
        let filePathWithoutQuery: string;
        if (ctx.server) {
          // In dev mode, ctx.filename is the file system path
          filePathWithoutQuery = ctx.filename;
        } else {
          filePathWithoutQuery = ctx.filename.split('?')[0];
        }
        
        // Calculate path relative to git root
        let relativePath: string;
        
        if (root) {
          relativePath = path.relative(root, filePathWithoutQuery).replace(/\\/g, '/');
        } else {
          relativePath = filePathWithoutQuery.replace(/\\/g, '/');
        }
        
        log(`  Loading HTML ${relativePath} from git ref ${gitRef}`);

        try {
          let content = readFileFromGit(gitRef, relativePath, root);
          log('  Loaded content length:', content.length);
          log('  Loaded content preview:', content.substring(0, 100));
          
          // Transform the HTML to append ?git=ref to script src and link href attributes
          // This ensures all resources loaded by the HTML also come from the same git ref
          const beforeTransform = content;
          content = content.replace(
            /(<script[^>]+src=["'])([^"'?]+)([^"']*["'])/gi,
            `$1$2?${GIT_QUERY_PARAM}=${gitRef}$3`
          );
          content = content.replace(
            /(<link[^>]+href=["'])([^"'?]+)([^"']*["'])/gi,
            `$1$2?${GIT_QUERY_PARAM}=${gitRef}$3`
          );
          
          if (beforeTransform !== content) {
            log('  HTML was transformed');
            log('  Transformed content preview:', content.substring(0, 200));
          } else {
            log('  HTML was NOT transformed (no matches found)');
          }
          
          // Inject client-side script to reload on git index changes
          // The script checks if current page uses git=index before reloading
          if (ctx.server) {
            const reloadScript = `
<script type="module">
  if (import.meta.hot) {
    import.meta.hot.on('git-index-update', () => {
      // Only reload if this page is using git=index
      if (window.location.search.includes('git=index')) {
        console.log('[vite-git-plugin] Git index changed, reloading...');
        window.location.reload();
      } else {
        console.log('[vite-git-plugin] Git index changed, but this page does not use git=index, ignoring');
      }
    });
  }
</script>`;
            content = content.replace('</head>', `${reloadScript}</head>`);
            log('  Injected git index HMR script with URL check');
          }
          
          return content;
        } catch (error) {
          log('  Error loading HTML:', error);
          throw new Error(`Failed to load HTML ${relativePath} from git ref ${gitRef}: ${error}`);
        }
      },
    },
    
    closeBundle() {
      // Clean up file watcher when server closes
      if (gitIndexWatcher) {
        gitIndexWatcher.close();
        gitIndexWatcher = null;
      }
    },
  };
}

export default viteGitPlugin;
