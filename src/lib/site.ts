import { getCollection, type CollectionEntry } from 'astro:content';
import fs from 'node:fs';
import path from 'node:path';
import { TOPIC_SHORT, TOPIC_SLUGS } from '../data/topics';

export const SITE = {
  title: 'Tyler Francisco',
  description:
    'Notes from a technical designer in Honolulu: AI at work, scripts, builds like a homelab rack and a macropad, and Soondae the dachshund.',
  url: 'https://tylerfrancisco.com',
  author: 'Tyler Francisco',
  instagram: 'https://instagram.com/t_francisco',
  /** The email list. Its signup form loads only after a reader asks for it. */
  newsletter: 'https://tlrfrncsc.substack.com',
  /** Where replies are sent, e.g. https://formspree.io/f/abcdwxyz. The ID is public by design. Empty: replies are off. */
  replyForm: 'https://formspree.io/f/mdezbpnz' as string,
} as const;

export type Post = CollectionEntry<'posts'>;

export { TOPIC_SHORT };
/** How a topic is written in an address: /entries/?topic=builds */
export const topicSlug = (topic: string): string => TOPIC_SLUGS[topic] ?? topic.toLowerCase();

export interface NumberedPost extends Post {
  no: number;
  label: string; // "No. 48"
}

/** Every published post, newest first, numbered by date order (the oldest is No. 1). */
export async function getPosts(): Promise<NumberedPost[]> {
  const all = await getCollection('posts', ({ data }) => !data.draft);
  const oldestFirst = all.sort((a, b) => a.data.date.valueOf() - b.data.date.valueOf());
  return oldestFirst
    .map((p, i) => Object.assign(p, { no: i + 1, label: `No. ${i + 1}` }))
    .reverse();
}

export function postHref(post: Post): string {
  return `/entries/${post.id}/`;
}

/** Straight quotes in titles and summaries become typographic ones, as Markdown already does in the body. */
export function curly(s: string): string {
  return s
    .replace(/(^|[\s([])"/g, '$1“')
    .replace(/(?<!\d)"/g, '”')
    .replace(/(^|[\s([“])'/g, '$1‘')
    .replace(/'/g, '’');
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function longDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function readMinutes(body: string | undefined): number {
  const words = (body ?? '').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** The chip shows only on a build entry that has photos. */
export function chipFor(post: Post): string | undefined {
  return post.data.build && post.data.photos.length > 0 ? post.data.build : undefined;
}

/** True when a file exists in public/ (for photos Tyler hasn't added yet). */
export function hasPublic(file: string): boolean {
  return fs.existsSync(path.join(process.cwd(), 'public', file));
}
