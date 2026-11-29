import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative assets so the same build works at a domain root (Vercel) and under a project path
  // (GitHub Pages at /cloudbench/).
  base: './',
  plugins: [react()],
  test: {
    environment: 'node',
  },
});
