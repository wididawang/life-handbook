import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base: './'` keeps asset paths relative, which works on GitHub Pages,
// a custom domain, and local preview without rebuilding.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    allowedHosts: ['.monkeycode-ai.online'],
  },
  preview: {
    allowedHosts: ['.monkeycode-ai.online'],
  },
});
