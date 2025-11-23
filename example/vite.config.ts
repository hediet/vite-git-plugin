import { defineConfig } from 'vite';
import { viteGitPlugin } from '../src/index';

export default defineConfig({
  plugins: [
    viteGitPlugin({
      debug: true,
    }),
  ],
  root: '.',
});
