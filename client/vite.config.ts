import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative paths, so the build works at a domain root and under /Petrichor/.
  base: './',
  plugins: [react()],
  server: { port: 5273 },
});
