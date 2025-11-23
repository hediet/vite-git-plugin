import { execSync } from 'child_process';

// Cache for batching git reads - maps "ref:path" to content
const readCache = new Map<string, string>();
let cacheTimeout: NodeJS.Timeout | null = null;

/**
 * Clear the read cache immediately (exposed for testing)
 */
export function clearGitCache() {
  readCache.clear();
  if (cacheTimeout) {
    clearTimeout(cacheTimeout);
    cacheTimeout = null;
  }
}

/**
 * Clear the read cache after a short delay to allow batching
 */
function scheduleCacheClear() {
  if (cacheTimeout) {
    clearTimeout(cacheTimeout);
  }
  // Clear cache after 100ms of no activity to allow batching within a request
  cacheTimeout = setTimeout(() => {
    readCache.clear();
    cacheTimeout = null;
  }, 100);
}

/**
 * Read multiple files from git in a single command for better performance
 */
function readMultipleFilesFromGit(ref: string, filePaths: string[], cwd?: string): Map<string, string> {
  const results = new Map<string, string>();
  
  if (filePaths.length === 0) return results;
  
  // Build a single git command that reads all files
  const gitPaths = filePaths.map(fp => {
    const normalized = fp.replace(/\\/g, '/');
    return ref === 'index' || ref === ':0' ? `:${normalized}` : `${ref}:${normalized}`;
  });
  
  try {
    // Use git cat-file --batch to read multiple files efficiently
    const input = gitPaths.join('\n') + '\n';
    const command = 'git cat-file --batch';
    const output = execSync(command, { 
      input, 
      encoding: 'utf-8', 
      cwd,
      maxBuffer: 10 * 1024 * 1024 // 10MB buffer
    });
    
    // Parse the output - format is: <sha> <type> <size>\n<content>\n
    const lines = output.split('\n');
    let i = 0;
    let fileIndex = 0;
    
    while (i < lines.length && fileIndex < filePaths.length) {
      const header = lines[i];
      if (!header || header.includes('missing')) {
        i++;
        fileIndex++;
        continue;
      }
      
      const match = header.match(/^[a-f0-9]+ \w+ (\d+)$/);
      if (!match) {
        i++;
        continue;
      }
      
      const size = parseInt(match[1], 10);
      i++; // Move to content line
      
      // Collect content lines until we have enough bytes
      let content = '';
      let bytesRead = 0;
      while (bytesRead < size && i < lines.length) {
        const line = lines[i];
        content += (content ? '\n' : '') + line;
        bytesRead = Buffer.byteLength(content, 'utf-8');
        i++;
      }
      
      results.set(filePaths[fileIndex], content);
      fileIndex++;
    }
  } catch (error) {
    // If batch fails, fall back to individual reads
    for (const filePath of filePaths) {
      try {
        const normalized = filePath.replace(/\\/g, '/');
        const gitPath = ref === 'index' || ref === ':0' ? `:${normalized}` : `${ref}:${normalized}`;
        const command = `git show ${gitPath}`;
        const content = execSync(command, { encoding: 'utf-8', cwd });
        results.set(filePath, content);
      } catch (err) {
        // Skip files that fail
      }
    }
  }
  
  return results;
}

/**
 * Read a file from a git reference (commit, branch, tag, or index)
 * Uses caching and batching for better performance
 */
export function readFileFromGit(ref: string, filePath: string, cwd?: string): string {
  const cacheKey = `${ref}:${filePath}`;
  
  // Check cache first
  if (readCache.has(cacheKey)) {
    return readCache.get(cacheKey)!;
  }
  
  try {
    // Special case: read from git index (staging area)
    if (ref === 'index' || ref === ':0') {
      const command = `git show :${filePath.replace(/\\/g, '/')}`;
      const content = execSync(command, { encoding: 'utf-8', cwd });
      readCache.set(cacheKey, content);
      scheduleCacheClear();
      return content;
    }
    
    const command = `git show ${ref}:${filePath.replace(/\\/g, '/')}`;
    const content = execSync(command, { encoding: 'utf-8', cwd });
    readCache.set(cacheKey, content);
    scheduleCacheClear();
    return content;
  } catch (error) {
    throw new Error(`Failed to read ${filePath} from git ref ${ref}: ${error}`);
  }
}

/**
 * Check if a git reference exists
 */
export function gitRefExists(ref: string, cwd?: string): boolean {
  // Special case: 'index' always exists if we're in a git repo
  if (ref === 'index' || ref === ':0') {
    try {
      execSync('git rev-parse --git-dir', { stdio: 'ignore', cwd });
      return true;
    } catch {
      return false;
    }
  }
  
  try {
    execSync(`git rev-parse --verify ${ref}`, { stdio: 'ignore', cwd });
    return true;
  } catch {
    return false;
  }
}
