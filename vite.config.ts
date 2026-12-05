import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// `base: './'` keeps asset paths relative, which works on GitHub Pages,
// a custom domain, and local preview without rebuilding.
export default defineConfig({
  base: './',
  plugins: [preact()],
  server: {
    allowedHosts: ['.monkeycode-ai.online'],
  },
  preview: {
    allowedHosts: ['.monkeycode-ai.online'],
  },
});
