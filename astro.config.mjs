// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://tylerfrancisco.com',
  integrations: [sitemap()],
  // Writing and the Library merged on 2026-07-31 — one section, one sidebar.
  // Per-post legacy URLs are handled by src/pages/writing/[slug].astro.
  redirects: {
    '/writing': '/library/',
    '/writing/guides': '/library/',
  },
  markdown: {
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
    },
  },
});
