// Turns a Writing desk post into a site post: src/content/posts/<slug>.md.
// The frontmatter follows src/content.config.ts exactly. Keep the two in step.
//
// Every string value is written as a JSON string. JSON strings are valid YAML
// double-quoted scalars, so colons, quotes, dashes and the ʻokina all survive.

export const TOPICS = [
  'Drawings and project knowledge',
  'Automation and your own tools',
  '3D, printing and builds',
  'AI',
  'Work and life',
];
export const BUILD = ['In progress', 'Done', 'Shelved'];
export const KINDS = ['entry', 'note'];
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// The fields Publish (and Update) froze in `site.published`: what Substack got.
// The site copies these, never the live fields, so text Tyler is still editing
// after a publish can't reach the public repo before he presses Update.
export const PUBLISHED_FIELDS = ['kind', 'title', 'description', 'date', 'topics', 'build', 'what_i_used', 'photos', 'body'];

function hasCopy(post) {
  const c = post?.site?.published;
  return c != null && typeof c === 'object' && !Array.isArray(c);
}

// The post as it goes on the site: the live record with the published copy's
// fields laid over it.
export function publishedView(post) {
  if (!hasCopy(post)) return post;
  const copy = Object.fromEntries(PUBLISHED_FIELDS.filter((k) => k in post.site.published).map((k) => [k, post.site.published[k]]));
  return { ...post, ...copy };
}

// Where photo n (1-based, in the post's order) of a post lives on the site.
export function photoSrc(slug, n) {
  return `/photos/posts/${slug}/${n}.webp`;
}

// ---- photo markers ---------------------------------------------------------
// A line `[photo 3]` on its own in the body means "photo 3 goes here". The
// same marker as the Writing desk's js/markers.js (vault Artifacts/writing-
// desk/): keep the two in step. Markers in fenced code are left alone. A
// placed photo also stays in the gallery at the top (Tyler, 2026-12-21).

export const MARKER_RE = /^ {0,3}\[photo\s+(\d+)\]\s*$/i;
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;

function markerScan(L) {
  const out = [];
  let fence = null;
  for (const line of L) {
    const m = line.match(FENCE_RE);
    if (fence) {
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
      out.push(null);
      continue;
    }
    if (m) { fence = m[1]; out.push(null); continue; }
    const mk = line.match(MARKER_RE);
    out.push(mk ? Number(mk[1]) : null);
  }
  return out;
}

// The photo numbers the body places, in order.
export function markerNumbers(body) {
  return markerScan(String(body ?? '').replace(/\r\n?/g, '\n').split('\n')).filter((n) => n != null);
}

// Swap each marker line for fn(n) (null leaves the line), padded with blank
// lines so it's a block of its own.
export function replaceMarkers(body, fn) {
  const L = String(body ?? '').replace(/\r\n?/g, '\n').split('\n');
  const nums = markerScan(L);
  const out = [];
  L.forEach((line, i) => {
    const n = nums[i];
    const text = n == null ? null : fn(n);
    if (text == null) { out.push(line); return; }
    if (out.length && out[out.length - 1].trim() !== '') out.push('');
    out.push(text);
    if (i + 1 < L.length && L[i + 1].trim() !== '') out.push('');
  });
  return out.join('\n');
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// One line of HTML: Markdown passes a block-level tag through as it is.
export function inlineFigure(src, photo) {
  const cap = String(photo?.caption ?? '').trim();
  return `<figure class="inline-photo"><img src="${esc(src)}" alt="${esc(photo?.alt)}" loading="lazy" />${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`;
}

// The posts that go to the site this run: published, and changed since the
// last sync. A post with no `site` record has never been synced.
export function planSync(posts) {
  return (posts ?? []).filter((p) => p?.state === 'published' && p.site?.dirty !== false);
}

function blank(s) {
  return typeof s !== 'string' || s.trim() === '';
}

function validDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Every reason this post can't be written to the public repo. Empty means OK.
export function checkPost(live) {
  if (!hasCopy(live)) {
    return [`${live?.slug ?? '(no slug)'}: no published copy (site.published). Press Update in the desk to save one.`];
  }
  const post = publishedView(live);
  const name = typeof post?.slug === 'string' ? post.slug : '(no slug)';
  const problems = [];
  const say = (msg) => problems.push(`${name}: ${msg}`);

  if (typeof post?.slug !== 'string' || !SLUG_RE.test(post.slug)) say('the slug is not usable (a-z, 0-9 and dashes only)');
  if (post?.state !== 'published') say(`state is ${post?.state}, not published`);
  if (!KINDS.includes(post?.kind)) say(`unknown kind ${post?.kind}`);
  if (blank(post?.title)) say('no title');
  if (typeof post?.description !== 'string') say('no description');
  if (!validDate(post?.date)) say(`date ${post?.date} is not YYYY-MM-DD`);

  const topics = post?.topics ?? [];
  if (!Array.isArray(topics) || topics.length > 3) say('at most 3 topics');
  else for (const t of topics) if (!TOPICS.includes(t)) say(`unknown topic ${t}`);

  if (post?.build != null && !BUILD.includes(post.build)) say(`unknown build status ${post.build}`);

  for (const [i, u] of (post?.what_i_used ?? []).entries()) {
    if (blank(u?.name)) say(`What I used item ${i + 1} has no name`);
  }
  for (const [i, ph] of (post?.photos ?? []).entries()) {
    if (blank(ph?.alt)) say(`photo ${i + 1} has no alt text`);
  }
  if (typeof (post?.body ?? '') !== 'string') say('the body is not text');
  else {
    const count = (post?.photos ?? []).length;
    for (const n of new Set(markerNumbers(post?.body))) {
      if (n < 1 || n > count) say(`the body places photo ${n}, but the post has ${count} photo${count === 1 ? '' : 's'}`);
    }
  }
  return problems;
}

const q = (s) => JSON.stringify(String(s ?? ''));

function flowMap(pairs) {
  return `{ ${pairs.map(([k, v]) => `${k}: ${q(v)}`).join(', ')} }`;
}

// The whole .md file. `photoSrcs[i]` is the site path of post.photos[i].
export function toSiteMarkdown(post, photoSrcs = []) {
  const lines = ['---'];
  lines.push(`kind: ${q(post.kind)}`);
  lines.push(`title: ${q(post.title)}`);
  lines.push(`description: ${q(post.description)}`);
  lines.push(`date: ${post.date}`);
  // Set once, when Publish sends it (Update never changes it). Orders same-day posts.
  const sentAt = post.substack?.sendAttemptedAt;
  if (typeof sentAt === 'string' && !Number.isNaN(Date.parse(sentAt))) lines.push(`published_at: ${q(sentAt)}`);
  lines.push(`topics: [${(post.topics ?? []).map(q).join(', ')}]`);
  if (post.build != null) lines.push(`build: ${q(post.build)}`);

  const used = post.what_i_used ?? [];
  if (used.length === 0) lines.push('what_i_used: []');
  else {
    lines.push('what_i_used:');
    for (const u of used) {
      const pairs = [['name', u.name]];
      if (!blank(u.resource)) pairs.push(['resource', u.resource]);
      lines.push(`  - ${flowMap(pairs)}`);
    }
  }

  const photos = post.photos ?? [];
  if (photos.length === 0) lines.push('photos: []');
  else {
    lines.push('photos:');
    photos.forEach((ph, i) => {
      if (photoSrcs[i] == null) throw new Error(`${post.slug}: photo ${i + 1} has no site path`);
      lines.push(`  - ${flowMap([['src', photoSrcs[i]], ['alt', ph.alt], ['caption', ph.caption ?? '']])}`);
    });
  }
  lines.push('---', '');

  let body = replaceMarkers(String(post.body ?? ''), (n) => (photos[n - 1] && photoSrcs[n - 1] != null ? inlineFigure(photoSrcs[n - 1], photos[n - 1]) : null));
  if (body && !body.endsWith('\n')) body += '\n';
  return `${lines.join('\n')}\n${body}`;
}
