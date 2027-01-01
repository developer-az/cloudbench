import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * The page paints its loading line before any script runs, so the app sits behind a dynamic import. This tells
 * the browser about that chunk, its styles and the headline type up front, so waiting for it costs no extra trip.
 */
const preloadStart = (): Plugin => ({
  name: 'preload-start',
  transformIndexHtml: {
    order: 'post',
    handler(_html, { bundle }) {
      if (!bundle) return;
      const start = Object.values(bundle).find((file) => file.type === 'chunk' && file.name === 'start');
      if (start?.type !== 'chunk') return;
      const styles = [...(start.viteMetadata?.importedCss ?? [])];
      const type = Object.keys(bundle).filter((name) => /archivo-latin.*\.woff2$/.test(name));
      const link = (attrs: Record<string, string | boolean>) => ({ tag: 'link', attrs, injectTo: 'head' as const });
      return [
        ...[start.fileName, ...start.imports].map((file) => link({ rel: 'modulepreload', crossorigin: true, href: `./${file}` })),
        ...styles.map((file) => link({ rel: 'preload', as: 'style', crossorigin: true, href: `./${file}` })),
        ...type.map((file) => link({ rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: `./${file}` })),
      ];
    },
  },
});

export default defineConfig({
  // Relative assets so the same build works at a domain root (Vercel) and under a project path
  // (GitHub Pages at /cloudbench/).
  base: './',
  plugins: [react(), preloadStart()],
  test: {
    environment: 'node',
  },
});
