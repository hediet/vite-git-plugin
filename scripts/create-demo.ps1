#!/usr/bin/env pwsh

# Create demo directory
$demoDir = Join-Path $PSScriptRoot ".." "demo"

# Clean up existing demo directory
if (Test-Path $demoDir) {
    Write-Host "Removing existing demo directory..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force $demoDir
}

Write-Host "Creating demo directory..." -ForegroundColor Green
New-Item -ItemType Directory -Path $demoDir | Out-Null

# Change to demo directory
Push-Location $demoDir

try {
    # Initialize git repository
    Write-Host "Initializing git repository..." -ForegroundColor Green
    git init | Out-Null

    # Create package.json
    Write-Host "Creating package.json..." -ForegroundColor Green
    @"
{
  "name": "vite-git-plugin-demo",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build:v1": "vite build --outDir dist-v1 index.html?git=v1",
    "build:v2": "vite build --outDir dist-v2 index.html?git=v2"
  }
}
"@ | Out-File -Encoding utf8 package.json

    # Create vite.config.js
    Write-Host "Creating vite.config.js..." -ForegroundColor Green
    @"
import { defineConfig } from 'vite';
import viteGitPlugin from '../dist/index.js';

export default defineConfig({
  plugins: [viteGitPlugin({ debug: true })],
});
"@ | Out-File -Encoding utf8 vite.config.js

    # Create src directory
    New-Item -ItemType Directory -Path "src" | Out-Null

    # Create .gitignore
    Write-Host "Creating .gitignore..." -ForegroundColor Green
    @"
node_modules/
dist/
dist-v1/
dist-v2/
*.log
.DS_Store
"@ | Out-File -Encoding utf8 .gitignore

    # Create initial version files (v1)
    Write-Host "Creating version 1 files..." -ForegroundColor Green
    
    @"
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Demo App - V1</title>
</head>
<body>
  <ht app = document.getElementById('app');
const greeting = greet('World');
app.innerHTML = '<p>Loaded from: <strong>Version 1</strong></p><p>' + greeting + '
</body>
</html>
"@ | Out-File -Encoding utf8 index.html

    @"
import { greet } from './utils.js';

const app = document.getElementById('app');
const greeting = greet('World');
app.innerHTML = '<p>Loaded from: <strong>Version 1</strong></p><p>' + greeting + '</p>';
"@ | Out-File -Encoding utf8 src/main.js

    @"
export function greet(name) {
  return 'Hello, ' + name + ' from Version 1!';
}

export function calculate(a, b) {
  return a + b;
}
"@ | Out-File -Encoding utf8 src/utils.js

    # Commit v1
    Write-Host "Committing version 1..." -ForegroundColor Green
    git add .
    git commit -m "Version 1: Initial release" | Out-Null
    git tag v1

    # Update files for v2
    Write-Host "Creating version 2 files..." -ForegroundColor Green
    
    @"
<!DOCTYPE html>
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
"@ | Out-File -Encoding utf8 index.html

    @"
import { greet, calculate } from './utils.js';

const app = document.getElementById('app');
const greeting = greet('World');
const result = calculate(5, 3);
app.innerHTML = '<p>Loaded from: <strong style="color: #0066cc;">Version 2</strong></p><p>' + greeting + '</p><p>5 * 3 = ' + result + '</p>';
"@ | Out-File -Encoding utf8 src/main.js

    @"
export function greet(name) {
  return 'Hello, ' + name + ' from Version 2 with new features!';
}

export function calculate(a, b) {
  return a * b; // Changed from addition to multiplication in v2
}
"@ | Out-File -Encoding utf8 src/utils.js

    # Commit v2
    Write-Host "Committing version 2..." -ForegroundColor Green
    git add .
    git commit -m "Version 2: Enhanced with new features" | Out-Null
    git tag v2

    # Install dependencies
    Write-Host "`nInstalling dependencies..." -ForegroundColor Green
    npm install vite

    Write-Host "`n✅ Demo repository created successfully!" -ForegroundColor Green
    Write-Host "`nTo test the plugin:" -ForegroundColor Cyan
    Write-Host "  cd demo" -ForegroundColor White
    Write-Host "  npm run dev" -ForegroundColor White
    Write-Host "`nThen visit:" -ForegroundColor Cyan
    Write-Host "  http://localhost:5173/              (working directory - v2)" -ForegroundColor White
    Write-Host "  http://localhost:5173/?git=v1       (version 1)" -ForegroundColor White
    Write-Host "  http://localhost:5173/?git=v2       (version 2)" -ForegroundColor White
    Write-Host "  http://localhost:5173/?git=index    (git staging area - use 'git add' to stage changes)" -ForegroundColor White
    Write-Host "`nTo build specific versions:" -ForegroundColor Cyan
    Write-Host "  npm run build:v1" -ForegroundColor White
    Write-Host "  npm run build:v2" -ForegroundColor White
    Write-Host "`nTip for testing git=index:" -ForegroundColor Yellow
    Write-Host "  1. Edit src/main.js" -ForegroundColor White
    Write-Host "  2. Run 'git add src/main.js' to stage changes" -ForegroundColor White
    Write-Host "  3. Reload http://localhost:5173/?git=index to see staged version" -ForegroundColor White
    Write-Host "  4. HMR will auto-reload when you stage more changes!" -ForegroundColor White

} finally {
    Pop-Location
}
