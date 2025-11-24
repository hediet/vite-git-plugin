#!/usr/bin/env node --experimental-strip-types
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const demoDir = path.join(__dirname, '..', 'demo');

// Clean up existing demo directory
if (fs.existsSync(demoDir)) {
  console.log('\x1b[33m%s\x1b[0m', 'Removing existing demo directory...');
  fs.rmSync(demoDir, { recursive: true, force: true });
}

console.log('\x1b[32m%s\x1b[0m', 'Creating demo directory...');
fs.mkdirSync(demoDir, { recursive: true });

// Change to demo directory
process.chdir(demoDir);

try {
  // Initialize git repository
  console.log('\x1b[32m%s\x1b[0m', 'Initializing git repository...');
  execSync('git init', { stdio: 'ignore' });
  execSync('git config user.email "demo@example.com"', { stdio: 'ignore' });
  execSync('git config user.name "Demo User"', { stdio: 'ignore' });

  // Create package.json
  console.log('\x1b[32m%s\x1b[0m', 'Creating package.json...');
  fs.writeFileSync('package.json', `{
  "name": "vite-git-plugin-demo",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build:v1": "vite build --outDir dist-v1 index.html?git=v1",
    "build:v2": "vite build --outDir dist-v2 index.html?git=v2"
  }
}
`);

  // Create vite.config.js
  console.log('\x1b[32m%s\x1b[0m', 'Creating vite.config.js...');
  fs.writeFileSync('vite.config.js', `import { defineConfig } from 'vite';
import viteGitPlugin from '../dist/index.js';

export default defineConfig({
  plugins: [viteGitPlugin({ debug: true })],
});
`);

  // Create src directory
  fs.mkdirSync('src', { recursive: true });

  // Create .gitignore
  console.log('\x1b[32m%s\x1b[0m', 'Creating .gitignore...');
  fs.writeFileSync('.gitignore', `node_modules/
dist/
dist-v1/
dist-v2/
*.log
.DS_Store
`);

  // Create initial version files (v1)
  console.log('\x1b[32m%s\x1b[0m', 'Creating version 1 files...');
  
  fs.writeFileSync('index.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Demo App - V1</title>
</head>
<body>
  <h1>Version 1</h1>
  <div id="app"></div>
  <script type="module" src="/src/main.js"></script>
</body>
</html>
`);

  fs.writeFileSync('src/main.js', `import { greet } from './utils.js';

const app = document.getElementById('app');
const greeting = greet('World');
app.innerHTML = '<p>Loaded from: <strong>Version 1</strong></p><p>' + greeting + '</p>';
`);

  fs.writeFileSync('src/utils.js', `export function greet(name) {
  return 'Hello, ' + name + ' from Version 1!';
}

export function calculate(a, b) {
  return a + b;
}
`);

  // Commit v1
  console.log('\x1b[32m%s\x1b[0m', 'Committing version 1...');
  execSync('git add .', { stdio: 'ignore' });
  execSync('git commit -m "Version 1: Initial release"', { stdio: 'ignore' });
  execSync('git tag v1', { stdio: 'ignore' });

  // Update files for v2
  console.log('\x1b[32m%s\x1b[0m', 'Creating version 2 files...');
  
  fs.writeFileSync('index.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Demo App - V2</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 20px; }
    .highlight { color: #0066cc; font-weight: bold; }
  </style>
</head>
<body>
  <h1>Version 2 - Enhanced! 🚀</h1>
  <p class="highlight">This version includes new features and improvements.</p>
  <div id="app"></div>
  <script type="module" src="/src/main.js"></script>
</body>
</html>
`);

  fs.writeFileSync('src/main.js', `import { greet, calculate } from './utils.js';

const app = document.getElementById('app');
const greeting = greet('World');
const result = calculate(5, 3);
app.innerHTML = '<p>Loaded from: <strong style="color: #0066cc;">Version 2</strong></p><p>' + greeting + '</p><p>5 * 3 = ' + result + '</p>';
`);

  fs.writeFileSync('src/utils.js', `export function greet(name) {
  return 'Hello, ' + name + ' from Version 2 with new features!';
}

export function calculate(a, b) {
  return a * b; // Changed from addition to multiplication in v2
}
`);

  // Commit v2
  console.log('\x1b[32m%s\x1b[0m', 'Committing version 2...');
  execSync('git add .', { stdio: 'ignore' });
  execSync('git commit -m "Version 2: Enhanced with new features"', { stdio: 'ignore' });
  execSync('git tag v2', { stdio: 'ignore' });

  // Install dependencies
  console.log('\n\x1b[32m%s\x1b[0m', 'Installing dependencies...');
  execSync('npm install vite', { stdio: 'inherit' });

  console.log('\n\x1b[32m%s\x1b[0m', '✅ Demo repository created successfully!');
  console.log('\x1b[36m%s\x1b[0m', '\nTo test the plugin:');
  console.log('\x1b[37m%s\x1b[0m', '  cd demo');
  console.log('\x1b[37m%s\x1b[0m', '  npm run dev');
  console.log('\x1b[36m%s\x1b[0m', '\nThen visit:');
  console.log('\x1b[37m%s\x1b[0m', '  http://localhost:5173/              (working directory - v2)');
  console.log('\x1b[37m%s\x1b[0m', '  http://localhost:5173/?git=v1       (version 1)');
  console.log('\x1b[37m%s\x1b[0m', '  http://localhost:5173/?git=v2       (version 2)');
  console.log('\x1b[37m%s\x1b[0m', "  http://localhost:5173/?git=index    (git staging area - use 'git add' to stage changes)");
  console.log('\x1b[36m%s\x1b[0m', '\nTo build specific versions:');
  console.log('\x1b[37m%s\x1b[0m', '  npm run build:v1');
  console.log('\x1b[37m%s\x1b[0m', '  npm run build:v2');
  console.log('\x1b[33m%s\x1b[0m', '\nTip for testing git=index:');
  console.log('\x1b[37m%s\x1b[0m', '  1. Edit src/main.js');
  console.log('\x1b[37m%s\x1b[0m', "  2. Run 'git add src/main.js' to stage changes");
  console.log('\x1b[37m%s\x1b[0m', '  3. Reload http://localhost:5173/?git=index to see staged version');
  console.log('\x1b[37m%s\x1b[0m', '  4. HMR will auto-reload when you stage more changes!');

} catch (error) {
  console.error('\x1b[31m%s\x1b[0m', 'Error creating demo:', error);
  process.exit(1);
}
