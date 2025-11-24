import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build, createServer, ViteDevServer } from 'vite';
import { viteGitPlugin } from './index';
import { chromium, Browser, Page } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const testRepoPath = path.join(__dirname, '..', 'test-repo');

describe('viteGitPlugin integration tests', () => {
  beforeAll(async () => {
    // Clean up any existing test repository first
    if (fs.existsSync(testRepoPath)) {
      fs.rmSync(testRepoPath, { recursive: true, force: true });
    }
    
    // Create a test git repository
    fs.mkdirSync(testRepoPath, { recursive: true });

    // Initialize git repo
    execSync('git init', { cwd: testRepoPath });
    execSync('git config user.email "test@example.com"', { cwd: testRepoPath });
    execSync('git config user.name "Test User"', { cwd: testRepoPath });

    // Create initial files
    fs.mkdirSync(path.join(testRepoPath, 'src'), { recursive: true });
    
    fs.writeFileSync(
      path.join(testRepoPath, 'src', 'utils.js'),
      'export const message = "version 1";'
    );
    
    fs.writeFileSync(
      path.join(testRepoPath, 'src', 'index.js'),
      'import { message } from "./utils.js";\nconsole.log(message);'
    );

    fs.writeFileSync(
      path.join(testRepoPath, 'index.html'),
      '<html><body><script type="module" src="/src/index.js"></script></body></html>'
    );

    // Commit as version 1
    execSync('git add .', { cwd: testRepoPath });
    execSync('git commit -m "version 1"', { cwd: testRepoPath });
    execSync('git tag v1', { cwd: testRepoPath });

    // Create version 2
    fs.writeFileSync(
      path.join(testRepoPath, 'src', 'utils.js'),
      'export const message = "version 2";'
    );
    
    fs.writeFileSync(
      path.join(testRepoPath, 'index.html'),
      '<html><body><h1>Version 2</h1><script type="module" src="/src/index.js"></script></body></html>'
    );
    
    execSync('git add .', { cwd: testRepoPath });
    execSync('git commit -m "version 2"', { cwd: testRepoPath });
    execSync('git tag v2', { cwd: testRepoPath });

    // Create a feature branch
    execSync('git checkout -b feature', { cwd: testRepoPath });
    fs.writeFileSync(
      path.join(testRepoPath, 'src', 'utils.js'),
      'export const message = "feature branch";'
    );
    execSync('git add .', { cwd: testRepoPath });
    execSync('git commit -m "feature"', { cwd: testRepoPath });

    // Go back to main
    execSync('git checkout -', { cwd: testRepoPath });
  });

  afterAll(() => {
    // Clean up test repository
    if (fs.existsSync(testRepoPath)) {
      // On Windows, wait a bit for file handles to be released
      const maxRetries = 5;
      for (let i = 0; i < maxRetries; i++) {
        try {
          fs.rmSync(testRepoPath, { recursive: true, force: true });
          break;
        } catch (e) {
          if (i === maxRetries - 1) {
            console.warn('Could not delete test-repo, will be cleaned up on next run');
          } else {
            // Wait a bit and retry
            const waitMs = 100 * (i + 1);
            const start = Date.now();
            while (Date.now() - start < waitMs) {
              // Busy wait
            }
          }
        }
      }
    }
  });

  it('should build project with files from specific git tag', async () => {
    const outDir = path.join(testRepoPath, 'dist-v1');
    
    await build({
      root: testRepoPath,
      plugins: [viteGitPlugin()],
      build: {
        outDir,
        rollupOptions: {
          input: path.join(testRepoPath, 'src', 'index.js') + '?git=v1',
        },
      },
      logLevel: 'error',
    });

    // Check that the build output contains version 1
    const builtFiles = fs.readdirSync(path.join(outDir, 'assets'));
    const jsFile = builtFiles.find(f => f.endsWith('.js'));
    
    expect(jsFile).toBeDefined();
    
    const jsContent = fs.readFileSync(path.join(outDir, 'assets', jsFile!), 'utf-8');
    expect(jsContent).toContain('version 1');
    expect(jsContent).not.toContain('version 2');

    // Clean up
    fs.rmSync(outDir, { recursive: true, force: true });
  }, 30000);

  it('should build project with files from different git tag', async () => {
    const outDir = path.join(testRepoPath, 'dist-v2');
    
    await build({
      root: testRepoPath,
      plugins: [viteGitPlugin()],
      build: {
        outDir,
        rollupOptions: {
          input: path.join(testRepoPath, 'src', 'index.js') + '?git=v2',
        },
      },
      logLevel: 'error',
    });

    // Check that the build output contains version 2
    const builtFiles = fs.readdirSync(path.join(outDir, 'assets'));
    const jsFile = builtFiles.find(f => f.endsWith('.js'));
    
    expect(jsFile).toBeDefined();
    
    const jsContent = fs.readFileSync(path.join(outDir, 'assets', jsFile!), 'utf-8');
    expect(jsContent).toContain('version 2');
    expect(jsContent).not.toContain('version 1');

    // Clean up
    fs.rmSync(outDir, { recursive: true, force: true });
  }, 30000);

  it('should build project from feature branch', async () => {
    const outDir = path.join(testRepoPath, 'dist-feature');
    
    await build({
      root: testRepoPath,
      plugins: [viteGitPlugin()],
      build: {
        outDir,
        rollupOptions: {
          input: path.join(testRepoPath, 'src', 'index.js') + '?git=feature',
        },
      },
      logLevel: 'error',
    });

    // Check that the build output contains feature branch content
    const builtFiles = fs.readdirSync(path.join(outDir, 'assets'));
    const jsFile = builtFiles.find(f => f.endsWith('.js'));
    
    expect(jsFile).toBeDefined();
    
    const jsContent = fs.readFileSync(path.join(outDir, 'assets', jsFile!), 'utf-8');
    expect(jsContent).toContain('feature branch');

    // Clean up
    fs.rmSync(outDir, { recursive: true, force: true });
  }, 30000);

  it('should propagate git reference to imported modules', async () => {
    const outDir = path.join(testRepoPath, 'dist-propagation');
    
    // The key test: when we load src/index.js?git=v1, it should also load
    // src/utils.js?git=v1 automatically
    await build({
      root: testRepoPath,
      plugins: [viteGitPlugin({ debug: true })],
      build: {
        outDir,
        rollupOptions: {
          input: path.join(testRepoPath, 'src', 'index.js') + '?git=v1',
        },
      },
      logLevel: 'error',
    });

    const builtFiles = fs.readdirSync(path.join(outDir, 'assets'));
    const jsFile = builtFiles.find(f => f.endsWith('.js'));
    const jsContent = fs.readFileSync(path.join(outDir, 'assets', jsFile!), 'utf-8');
    
    // Since we're loading from v1, we should get "version 1" even though
    // the working directory has "version 2"
    expect(jsContent).toContain('version 1');

    // Clean up
    fs.rmSync(outDir, { recursive: true, force: true });
  }, 30000);

  it('should throw error for non-existent git reference', async () => {
    const outDir = path.join(testRepoPath, 'dist-error');
    
    await expect(async () => {
      await build({
        root: testRepoPath,
        plugins: [viteGitPlugin()],
        build: {
          outDir,
          rollupOptions: {
            input: path.join(testRepoPath, 'src', 'index.js') + '?git=non-existent',
          },
        },
        logLevel: 'error',
      });
    }).rejects.toThrow();

    // Clean up if dir was created
    if (fs.existsSync(outDir)) {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  }, 30000);

  it('should serve HTML file from git ref in dev server', async () => {
    let server: ViteDevServer | undefined;
    
    try {
      // Create a dev server
      server = await createServer({
        root: testRepoPath,
        plugins: [viteGitPlugin({ debug: true })],
        server: {
          port: 5174,
        },
        logLevel: 'error',
      });

      await server.listen();

      // Request the HTML file with git query parameter for v1
      const response = await fetch('http://localhost:5174/index.html?git=v1');
      const html = await response.text();

      // The HTML from v1 should NOT contain the "Version 2" heading
      expect(html).toContain('<script type="module" src="/src/index.js?git=v1"></script>');
      expect(html).not.toContain('Version 2');
      expect(response.status).toBe(200);

      // Verify that we can fetch v2 which should have the Version 2 heading
      const response2 = await fetch('http://localhost:5174/index.html?git=v2');
      const html2 = await response2.text();
      
      expect(html2).toContain('<h1>Version 2</h1>');
      expect(html2).toContain('<script type="module" src="/src/index.js?git=v2"></script>');
      expect(response2.status).toBe(200);

    } finally {
      if (server) {
        await server.close();
      }
    }
  }, 30000);

  it('should hot reload when git index changes', async () => {
    let server: ViteDevServer | undefined;
    let browser: Browser | undefined;
    let page: Page | undefined;
    
    try {
      // Create version 3 in working directory (unstaged)
      fs.writeFileSync(
        path.join(testRepoPath, 'src', 'utils.js'),
        'export const message = "working directory v3";'
      );
      
      fs.writeFileSync(
        path.join(testRepoPath, 'index.html'),
        '<html><head></head><body><h1 id="heading">Loading...</h1><div id="app"></div><script type="module" src="/src/index.js"></script></body></html>'
      );
      
      fs.writeFileSync(
        path.join(testRepoPath, 'src', 'index.js'),
        'import { message } from "./utils.js";\ndocument.getElementById("app").textContent = message;\ndocument.getElementById("heading").textContent = message;'
      );

      // Stage initial version (v3)
      execSync('git add .', { cwd: testRepoPath });

      // Create a dev server
      server = await createServer({
        root: testRepoPath,
        plugins: [viteGitPlugin({ debug: true })],
        server: {
          port: 5175,
          strictPort: true,
        },
        logLevel: 'error',
      });

      await server.listen();

      // Launch browser
      browser = await chromium.launch();
      page = await browser.newPage();

      // Navigate to page with git=index
      await page.goto('http://localhost:5175/index.html?git=index');
      
      // Wait for initial content to load
      await page.waitForSelector('#app');
      let appText = await page.textContent('#app');
      expect(appText).toBe('working directory v3');

      // Set up console listener to detect reload
      let reloadDetected = false;
      page.on('console', msg => {
        if (msg.text().includes('[vite-git-plugin] Git index changed, reloading')) {
          reloadDetected = true;
        }
      });

      // Now modify the file and stage it (update git index)
      fs.writeFileSync(
        path.join(testRepoPath, 'src', 'utils.js'),
        'export const message = "working directory v4 - after stage";'
      );
      
      execSync('git add src/utils.js', { cwd: testRepoPath });

      // Wait for HMR to trigger reload (should happen within a few seconds)
      // We'll wait for the content to change
      await page.waitForFunction(
        () => document.getElementById('app')?.textContent?.includes('v4'),
        { timeout: 5000 }
      );

      // Verify new content is loaded
      appText = await page.textContent('#app');
      expect(appText).toBe('working directory v4 - after stage');
      
      // Verify reload was detected
      expect(reloadDetected).toBe(true);

    } finally {
      if (page) {
        await page.close();
      }
      if (browser) {
        await browser.close();
      }
      if (server) {
        await server.close();
        // Give time for cleanup
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      // Reset git state
      execSync('git reset HEAD', { cwd: testRepoPath });
      execSync('git checkout .', { cwd: testRepoPath });
    }
  }, 30000);
});