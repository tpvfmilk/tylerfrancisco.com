import { getCollection, type CollectionEntry } from 'astro:content';
import { postHref, slugifyTopic, type Post } from './site';

export type Series = CollectionEntry<'series'>;

/** Path segments under /library/ that a post slug may not take. */
const RESERVED_SLUGS = new Set(['series', 'musings']);

export const KIND_LABEL = {
  'how-to': 'How-to',
  explainer: 'Explainer',
  reference: 'Reference',
} as const;

export type Kind = keyof typeof KIND_LABEL;

export function seriesHref(slug: string): string {
  return `/library/series/${slug}/`;
}

/* ------------------------------------------------------------------ *
 * Two visibility sets, and the difference matters.
 *
 *   LISTED   — published only, always. Everything that *shows* the
 *              Library reads from here: the left rail, the Library
 *              home, series contents, counts. Drafts never appear.
 *   ROUTABLE — listed, plus drafts while running `astro dev`. Only
 *              getStaticPaths reads this, so a draft still has a URL
 *              you can open to proof it before it ships.
 *
 * In a production build the two sets are identical.
 * ------------------------------------------------------------------ */

/** Every published post — guides and musings both. Newest first. */
export async function getListedPosts(): Promise<Post[]> {
  const posts = await getCollection('writing', ({ data }) => !data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** Published guides. The set the Library is allowed to show. */
export async function getListedGuides(): Promise<Post[]> {
  return (await getListedPosts()).filter((p) => p.data.type === 'guide');
}

/** Published musings, newest first. */
export async function getListedMusings(): Promise<Post[]> {
  return (await getListedPosts()).filter((p) => p.data.type === 'musing');
}

/** Published series. The set the Library is allowed to show. */
export async function getListedSeries(): Promise<Series[]> {
  const all = await getCollection('series', ({ data }) => !data.draft);
  return all.sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title));
}

/** Posts that get a URL — adds drafts in `astro dev` so they can be previewed. */
export async function getRoutablePosts(): Promise<Post[]> {
  const posts = await getCollection('writing', ({ data }) => import.meta.env.DEV || !data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** Routable guides only. */
export async function getRoutableGuides(): Promise<Post[]> {
  return (await getRoutablePosts()).filter((p) => p.data.type === 'guide');
}

/** Series that get a URL — adds drafts in `astro dev` so they can be previewed. */
export async function getRoutableSeries(): Promise<Series[]> {
  const all = await getCollection('series', ({ data }) => import.meta.env.DEV || !data.draft);
  return all.sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title));
}

/** Guides belonging to `slug`, in reading order. */
export function partsOf(guides: Post[], slug: string): Post[] {
  return guides
    .filter((g) => g.data.series === slug)
    .sort((a, b) => (a.data.order ?? 999) - (b.data.order ?? 999));
}

/**
 * Build-time integrity check. This site is small and hand-curated, so a typo in
 * `series:` should stop the build rather than silently orphan a guide.
 */
function assertLibraryIntegrity(guides: Post[], publishedSeries: Series[]): void {
  const published = new Set(publishedSeries.map((s) => s.id));
  const seenOrder = new Map<string, Set<number>>();

  for (const g of guides) {
    if (RESERVED_SLUGS.has(g.id)) {
      throw new Error(
        `[library] Guide "${g.id}" uses a reserved slug. Rename the file — /library/${g.id}/ collides with a Library route.`,
      );
    }
    const s = g.data.series;
    if (!s) continue;
    if (g.data.order == null) {
      throw new Error(`[library] Guide "${g.id}" is in series "${s}" but has no \`order:\`.`);
    }
    // A published guide must sit in a published series, or it would be
    // reachable but absent from every list that should contain it.
    if (!g.data.draft && !published.has(s)) {
      throw new Error(
        `[library] Published guide "${g.id}" points at series "${s}", which is missing or still a draft. ` +
          `Publish the series, or remove the \`series:\` field.`,
      );
    }
    const key = `${s}${g.data.draft ? ':draft' : ''}`;
    if (!seenOrder.has(key)) seenOrder.set(key, new Set());
    if (seenOrder.get(key)!.has(g.data.order)) {
      throw new Error(`[library] Series "${s}" has two guides at order ${g.data.order}.`);
    }
    seenOrder.get(key)!.add(g.data.order);
  }
}

export interface NavItem {
  label: string;
  href: string;
  /** 1-based position, only set inside a series. */
  n?: number;
  kind: Kind;
  id: string;
}

export interface NavSeries {
  slug: string;
  label: string;
  href: string;
  items: NavItem[];
}

export interface NavTopic {
  label: string;
  href: string;
  /** Posts on that topic's page — cross-listed, so it matches what you land on. */
  count: number;
}

export interface LibraryNavModel {
  series: NavSeries[];
  standalone: NavItem[];
  /** Most recent musings, capped — the rail is navigation, not an archive. */
  musings: NavItem[];
  musingsTruncated: boolean;
  topics: NavTopic[];
  hasGuides: boolean;
  isEmpty: boolean;
}

/** How many musings the rail lists before deferring to the archive page. */
const RAIL_MUSING_LIMIT = 8;

export const MUSINGS_HREF = '/library/musings/';

const navLabel = (p: Post): string => p.data.navTitle ?? p.data.title;

function toNavItem(p: Post, n?: number): NavItem {
  return { label: navLabel(p), href: postHref(p), n, kind: p.data.kind, id: p.id };
}

/** The whole left-rail model. Published content only — drafts never reach the rail. */
export async function getLibraryNav(): Promise<LibraryNavModel> {
  const posts = await getListedPosts();
  const guides = posts.filter((p) => p.data.type === 'guide');
  const musings = posts.filter((p) => p.data.type === 'musing');
  const series = await getListedSeries();
  assertLibraryIntegrity(await getRoutableGuides(), series);

  const navSeries: NavSeries[] = series
    .map((s) => ({
      slug: s.id,
      label: s.data.navTitle ?? s.data.title,
      href: seriesHref(s.id),
      items: partsOf(guides, s.id).map((p, i) => toNavItem(p, p.data.order ?? i + 1)),
    }))
    // an empty series is a promise with nothing behind it — keep it out of the rail
    .filter((s) => s.items.length > 0);

  const standalone = guides
    .filter((g) => !g.data.series)
    .sort((a, b) => a.data.title.localeCompare(b.data.title))
    .map((p) => toNavItem(p));

  // Topics are doorways, not a second copy of the library. Listing each post
  // under every topic it carried meant the same title appeared three or four
  // times in one rail; nesting it under just one topic still double-listed it
  // against Guides/Musings above. So the rail links to the topic *page* and
  // stops there — every post appears exactly once in the rail, under Guides or
  // Musings. Counts are cross-listed, matching the page you land on.
  const byTopic = new Map<string, { label: string; count: number }>();
  for (const p of posts) {
    for (const t of p.data.topics) {
      const slug = slugifyTopic(t);
      const seen = byTopic.get(slug);
      if (seen) seen.count += 1;
      else byTopic.set(slug, { label: t, count: 1 });
    }
  }
  const topics: NavTopic[] = [...byTopic.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[1].label.localeCompare(b[1].label))
    .map(([slug, { label, count }]) => ({ label, href: `/topics/${slug}/`, count }));

  return {
    series: navSeries,
    standalone,
    musings: musings.slice(0, RAIL_MUSING_LIMIT).map((p) => toNavItem(p)),
    musingsTruncated: musings.length > RAIL_MUSING_LIMIT,
    topics,
    hasGuides: navSeries.length > 0 || standalone.length > 0,
    isEmpty: posts.length === 0,
  };
}
