import { type CollectionEntry } from 'astro:content';

export const SITE = {
  title: 'tyler francisco',
  description:
    'Notes on AI, architecture, and building a second brain — field-tested guides on AI in AEC, plus shorter musings.',
  url: 'https://tylerfrancisco.com',
  author: 'Tyler Francisco',
} as const;

export type Post = CollectionEntry<'writing'>;

/**
 * Canonical URL for a post. Guides and musings share one flat URL space under
 * /library/ so the whole of the writing is one section. Flat on purpose: moving
 * a guide between series, or reclassifying a musing as a guide, must never
 * break its link.
 */
export function postHref(post: Post): string {
  return `/library/${post.id}/`;
}

/** Where a post used to live, before the 2026-07-31 merge. Redirected, not served. */
export function legacyHref(post: Post): string {
  return `/writing/${post.id}/`;
}

export function slugifyTopic(topic: string): string {
  return topic
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

export function readMinutes(body: string | undefined): number {
  const words = (body ?? '').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function formatDate(d: Date, short = false): string {
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(short ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
}
