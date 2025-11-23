import { getMessage, version } from './utils';

const app = document.getElementById('app');

if (app) {
  app.innerHTML = `
    <h2>${getMessage()}</h2>
    <p>Version: ${version}</p>
    <p>Try loading this page with different git references:</p>
    <ul>
      <li><a href="?git=main">?git=main</a></li>
      <li><a href="?git=HEAD">?git=HEAD</a></li>
    </ul>
  `;
}
