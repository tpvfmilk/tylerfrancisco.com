import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// One collection for every post. The frontmatter matches what the vault's ghostwriter
// writes (Second Brain Project → 01 Projects/Website Redo/.claude/skills/ghostwriter).
// Keep the two in step.
export const TOPICS = [
  'Drawings and project knowledge',
  'Automation and your own tools',
  '3D, printing and builds',
  'AI',
  'Work and life',
] as const;

const posts = defineCollection({
  loader: glob({ base: './src/content/posts', pattern: '**/*.md' }),
  schema: z.object({
    kind: z.enum(['entry', 'note']),
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    // The moment it was published. Orders posts that share a date; never shown.
    published_at: z.coerce.date().optional(),
    topics: z.array(z.enum(TOPICS)).max(3).default([]),
    // Gear, books and software named in the post. `resource` is an id in
    // src/data/resources.ts; the post links there, never straight to a shop.
    what_i_used: z.array(z.object({ name: z.string(), resource: z.string().optional() })).default([]),
    // Project entries only. Shown as a chip only when the post has photos.
    build: z.enum(['In progress', 'Done', 'Shelved']).optional(),
    // A build entry's gallery: Tyler's own photos, never generated.
    photos: z.array(z.object({ src: z.string(), alt: z.string(), caption: z.string() })).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { posts };
