// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// The old site's posts, Library, topics and series were removed in the 2026-12 rebrand.
// Every old address lands on Entries instead of a dead page (src/pages/404.astro catches
// any old path this list misses).
const oldPosts = [
  'ai-dictionary',
  'nobody-asked-me-to-build-anything',
  'running-an-ai-practice',
  'testing-an-ai-drawing-review',
  'the-short-version',
  'the-warning-shot-was-boring',
  'translation-not-generation',
  'why-my-second-brain-lives-in-git',
];
const redirects = {
  '/library': '/entries/',
  '/library/musings': '/entries/',
  '/topics': '/entries/',
  '/writing': '/entries/',
  '/writing/guides': '/entries/',
};
for (const slug of oldPosts) {
  redirects[`/library/${slug}`] = '/entries/';
  redirects[`/writing/${slug}`] = '/entries/';
}

export default defineConfig({
  site: 'https://tylerfrancisco.com',
  integrations: [sitemap()],
  redirects,
});
