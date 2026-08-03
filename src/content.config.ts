import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// The `writing` collection — one collection for guides + musings, split on `type`.
// This frontmatter contract is shared with the vault's publish-post skill
// (Second Brain Project → 01 Projects/Website Redo). Keep them in sync.
//
// Routing splits on `type`:
//   musing → /writing/<slug>/   (chronological stream)
//   guide  → /library/<slug>/   (the Library — left nav, series, prev/next)
const writing = defineCollection({
  loader: glob({ base: './src/content/writing', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    type: z.enum(['guide', 'musing']),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    topics: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    featured: z.boolean().default(false),
    // --- Library fields (guides only; ignored on musings) ---
    // What shape of guide this is. Drives the pill, the sidebar group, and SEO.
    //   how-to    — do this thing, step by step
    //   explainer — why this works / how to think about it
    //   reference — look it up (tables, policies, glossaries)
    kind: z.enum(['how-to', 'explainer', 'reference']).default('how-to'),
    // Slug of a series in the `series` collection. Omit for a standalone guide.
    series: z.string().optional(),
    // Position within the series, 1-based. Required in practice when `series` is set.
    order: z.number().int().positive().optional(),
    // Short label for the sidebar when the full title is too long to sit in a rail.
    navTitle: z.string().optional(),
    // Arcol-style thumbnail: deterministic from the slug unless overridden.
    thumbColor: z.enum(['pink', 'yellow', 'cyan', 'lime', 'violet', 'coral']).optional(),
    thumbPattern: z
      .enum(['nodes', 'chart', 'branches', 'target', 'frame', 'pipeline'])
      .optional(),
    // Real generated hero art (WebP in public/images/) — wins over the SVG thumb when set.
    heroImage: z.string().optional(),
    // Interactive body. When set, the named component renders after the markdown
    // intro, instead of the post carrying its whole payload as prose.
    component: z.enum(['dictionary']).optional(),
  }),
});

// A `series` is an ordered run of guides — the numbered groups in the Library rail.
// The file body is the series overview page (/library/series/<slug>/).
const series = defineCollection({
  loader: glob({ base: './src/content/series', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    // Sidebar sort order across series. Lower first.
    order: z.number().int().default(100),
    draft: z.boolean().default(false),
    navTitle: z.string().optional(),
    thumbColor: z.enum(['pink', 'yellow', 'cyan', 'lime', 'violet', 'coral']).optional(),
    thumbPattern: z
      .enum(['nodes', 'chart', 'branches', 'target', 'frame', 'pipeline'])
      .optional(),
    heroImage: z.string().optional(),
  }),
});

export const collections = { writing, series };
