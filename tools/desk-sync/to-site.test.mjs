// Tests for the desk → site sync. Run from the repo root:
//   node --test 'tools/desk-sync/*.test.mjs'
// No test runs a real `git` command: run() gets a fake `exec`. The one slow
// test runs a real `astro build` in a temp copy of the site, with no git.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, cp, symlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import yaml from 'js-yaml';
import sharp from 'sharp';
import { z } from 'astro/zod';

import { toSiteMarkdown, planSync, checkPost, photoSrc, publishedView, markerNumbers } from './to-site.mjs';
import { run, readResources, defaultExec } from './run.mjs';
import { oldestFirst } from '../../src/lib/order.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..', '..');

// The schema in src/content.config.ts, rebuilt here (that file imports
// astro:content, which only resolves inside Astro). The slow build test
// below checks against the real one.
const TOPICS = [
  'Drawings and project knowledge',
  'Automation and your own tools',
  '3D, printing and builds',
  'AI',
  'Work and life',
];
const schema = z.object({
  kind: z.enum(['entry', 'note']),
  title: z.string(),
  description: z.string(),
  date: z.coerce.date(),
  published_at: z.coerce.date().optional(),
  topics: z.array(z.enum(TOPICS)).max(3).default([]),
  what_i_used: z.array(z.object({ name: z.string(), resource: z.string().optional() })).default([]),
  build: z.enum(['In progress', 'Done', 'Shelved']).optional(),
  photos: z.array(z.object({ src: z.string(), alt: z.string(), caption: z.string() })).default([]),
  sample: z.boolean().default(false),
  draft: z.boolean().default(false),
}).strict();

const TRICKY_TITLE = 'Reading a drawing set: what I check first — “fast” \'n "quoted" in Hawaiʻi';

const PUBLISHED_FIELDS = ['kind', 'title', 'description', 'date', 'topics', 'build', 'what_i_used', 'photos', 'body'];
function post(over = {}) {
  const p = basePost(over);
  if (!('site' in over)) {
    p.site = { ...p.site, published: Object.fromEntries(PUBLISHED_FIELDS.map((k) => [k, structuredClone(p[k])])) };
  }
  return p;
}
function basePost(over) {
  return {
    slug: 'a-test-post',
    kind: 'entry',
    title: 'A test post',
    description: 'What the test post is about.',
    date: '2026-12-21',
    topics: ['AI'],
    build: null,
    what_i_used: [],
    photos: [],
    body: 'First paragraph.\n\nSecond paragraph.\n',
    state: 'published',
    substack: { id: 1, url: 'https://tlrfrncsc.substack.com/p/a-test-post', error: null },
    site: { syncedAt: null, commit: null, dirty: true },
    updatedAt: '2026-12-21T01:00:00.000Z',
    updatedBy: 'tyler',
    ...over,
  };
}

function frontmatter(md) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(md);
  assert.ok(m, 'starts with a frontmatter block');
  return yaml.load(m[1]);
}

// --- to-site.mjs -----------------------------------------------------------

test('planSync picks published and dirty only', () => {
  const picked = planSync([
    post({ slug: 'pub-dirty' }),
    post({ slug: 'pub-clean', site: { syncedAt: 'x', commit: 'c', dirty: false } }),
    post({ slug: 'draft-dirty', state: 'draft' }),
    post({ slug: 'ready-dirty', state: 'ready' }),
    post({ slug: 'publishing-dirty', state: 'publishing' }),
    post({ slug: 'pub-no-site', site: undefined }),
  ]);
  assert.deepEqual(picked.map((p) => p.slug), ['pub-dirty', 'pub-no-site']);
});

test('frontmatter matches schema', () => {
  const p = post({
    build: 'In progress',
    topics: ['AI', '3D, printing and builds'],
    what_i_used: [{ name: 'Rhino', resource: 'rhino' }, { name: 'A pencil' }],
    photos: [
      { asset: 'a1', alt: 'The frame', caption: 'Frame: bare' },
      { asset: 'a2', alt: 'The rails', caption: '' },
    ],
  });
  const fm = frontmatter(toSiteMarkdown(p, [photoSrc(p.slug, 1), photoSrc(p.slug, 2)]));
  const parsed = schema.parse(fm);
  assert.equal(parsed.build, 'In progress');
  assert.deepEqual(parsed.photos, [
    { src: '/photos/posts/a-test-post/1.webp', alt: 'The frame', caption: 'Frame: bare' },
    { src: '/photos/posts/a-test-post/2.webp', alt: 'The rails', caption: '' },
  ]);
  assert.deepEqual(parsed.what_i_used, [{ name: 'Rhino', resource: 'rhino' }, { name: 'A pencil' }]);
  assert.equal(parsed.date.toISOString().slice(0, 10), '2026-12-21');
  assert.ok(!('sample' in fm) && !('draft' in fm), 'no sample or draft keys');
});

test('the publish time goes to the site, and stays out when there is none', () => {
  const at = '2026-12-29T18:46:13.900Z';
  const sent = post({ substack: { id: 1, url: null, error: null, sendAttemptedAt: at } });
  assert.equal(schema.parse(frontmatter(toSiteMarkdown(publishedView(sent)))).published_at.toISOString(), at);
  for (const bad of [undefined, null, '', 'soon']) {
    const p = post({ substack: { id: 1, sendAttemptedAt: bad } });
    assert.ok(!('published_at' in frontmatter(toSiteMarkdown(p))), String(bad));
  }
});

test('posts from the same day are numbered in the order they were published', () => {
  const at = (id, date, published_at) => ({ id, data: { date: new Date(date), ...(published_at && { published_at: new Date(published_at) }) } });
  const posts = [
    at('home-sweet-home-lab', '2026-12-29', '2026-12-30T03:28:40.537Z'),
    at('in-the-beginning', '2026-12-29', '2026-12-29T18:46:13.900Z'),
    // An earlier date still comes first, whenever it was published.
    at('zz-backdated', '2026-12-28', '2026-12-31T00:00:00.000Z'),
  ];
  const want = ['zz-backdated', 'in-the-beginning', 'home-sweet-home-lab'];
  assert.deepEqual([...posts].sort(oldestFirst).map((p) => p.id), want);
  assert.deepEqual([...posts].reverse().sort(oldestFirst).map((p) => p.id), want);
});

test('frontmatter omits build when null and keeps the body verbatim', () => {
  const body = 'Line one: with a colon.\n\n---\n\n```yaml\nkey: value\n```\n';
  const md = toSiteMarkdown(post({ build: null, body }), []);
  const fm = frontmatter(md);
  assert.ok(!('build' in fm));
  assert.ok(md.endsWith(`---\n\n${body}`), 'body follows the frontmatter unchanged');
});

test('tricky title survives the YAML', () => {
  const fm = frontmatter(toSiteMarkdown(post({ title: TRICKY_TITLE, description: 'a: b # not a comment' }), []));
  assert.equal(fm.title, TRICKY_TITLE);
  assert.equal(fm.description, 'a: b # not a comment');
});

// --- photo markers ---------------------------------------------------------

const TWO = [
  { asset: 'a1', alt: 'The frame', caption: 'Frame: bare' },
  { asset: 'a2', alt: 'The "rails"', caption: '' },
];

test('a [photo N] line becomes that photo, and the gallery keeps every photo', () => {
  const p = post({ photos: TWO, body: 'First paragraph.\n[photo 2]\nSecond paragraph.\n\n  [Photo 1]\n' });
  const md = toSiteMarkdown(p, [photoSrc(p.slug, 1), photoSrc(p.slug, 2)]);
  assert.ok(md.includes('First paragraph.\n\n<figure class="inline-photo"><img src="/photos/posts/a-test-post/2.webp" alt="The &quot;rails&quot;" loading="lazy" /></figure>\n\nSecond paragraph.'), md);
  assert.ok(md.includes('<img src="/photos/posts/a-test-post/1.webp" alt="The frame" loading="lazy" /><figcaption>Frame: bare</figcaption></figure>\n'), md);
  assert.ok(!/\[photo/i.test(md.split('\n---\n')[1]), 'no marker left in the body');
  assert.equal(frontmatter(md).photos.length, 2, 'both photos stay in the gallery');
});

test('markers in code and mid-line stay as written', () => {
  const body = 'See [photo 1] here.\n\n```\n[photo 1]\n```\n';
  const md = toSiteMarkdown(post({ photos: TWO, body }), ['/a.webp', '/b.webp']);
  assert.ok(md.endsWith(`---\n\n${body}`), md);
  assert.deepEqual(markerNumbers(body), []);
});

test('checkPost refuses a marker past the photos', () => {
  assert.deepEqual(checkPost(post({ photos: TWO, body: 'x\n\n[photo 2]\n' })), []);
  assert.deepEqual(checkPost(post({ photos: TWO, body: 'x\n\n[photo 3]\n\n[photo 3]\n' })), ['a-test-post: the body places photo 3, but the post has 2 photos']);
  assert.deepEqual(checkPost(post({ body: '[photo 1]' })), ['a-test-post: the body places photo 1, but the post has 0 photos']);
});

test('checkPost refuses what must not reach the public repo', () => {
  assert.deepEqual(checkPost(post()), []);
  assert.ok(checkPost(post({ slug: '../evil' })).length > 0, 'bad slug');
  assert.ok(checkPost(post({ date: null })).length > 0, 'no date');
  assert.ok(checkPost(post({ date: '21/12/2026' })).length > 0, 'bad date');
  assert.ok(checkPost(post({ state: 'draft' })).length > 0, 'not published');
  assert.ok(checkPost(post({ topics: ['AI', 'Nope'] })).length > 0, 'unknown topic');
  assert.ok(checkPost(post({ kind: 'essay' })).length > 0, 'unknown kind');
  assert.ok(checkPost(post({ build: 'Maybe' })).length > 0, 'unknown build');
  assert.ok(checkPost(post({ title: ' ' })).length > 0, 'no title');
  assert.ok(checkPost(post({ photos: [{ asset: 'a', alt: '', caption: '' }] })).length > 0, 'no alt');
});

// --- run.mjs ---------------------------------------------------------------

async function tinyImage(path, format = 'png', width = 40, height = 30) {
  await mkdir(dirname(path), { recursive: true });
  await sharp({ create: { width, height, channels: 3, background: '#c33' } })[format]().toFile(path);
}

// A scratch "repo" (only the folders run() writes) and an export folder.
async function fixture(posts, photos = {}) {
  const root = await mkdtemp(join(tmpdir(), 'desk-sync-'));
  const repo = join(root, 'repo');
  const exp = join(root, 'export');
  await mkdir(join(repo, 'src', 'content', 'posts'), { recursive: true });
  await mkdir(join(repo, 'src', 'data'), { recursive: true });
  await cp(join(REPO, 'src', 'data', 'resources.ts'), join(repo, 'src', 'data', 'resources.ts'));
  await mkdir(exp, { recursive: true });
  await writeFile(join(exp, 'posts.json'), JSON.stringify(posts));
  for (const [rel, fmt] of Object.entries(photos)) await tinyImage(join(exp, 'photos', rel), fmt);
  return { root, repo, exp };
}

// A fake `exec` that records every call. `fail` maps a command line prefix
// ('npm run build', 'git push', …) to an exit code.
function fakeExec({ branch = 'main', fail = {}, staged = true, status = '', ahead = '' } = {}) {
  const calls = [];
  const exec = async (cmd, args = []) => {
    const line = [cmd, ...args].join(' ');
    calls.push(line);
    for (const [prefix, code] of Object.entries(fail)) {
      if (line.startsWith(prefix)) return { code, stdout: '', stderr: `${prefix} failed` };
    }
    if (line === 'git rev-parse --abbrev-ref HEAD') return { code: 0, stdout: `${branch}\n`, stderr: '' };
    if (line === 'git rev-parse HEAD') return { code: 0, stdout: 'abc1234def\n', stderr: '' };
    if (line === 'git status --porcelain --untracked-files=no') return { code: 0, stdout: status, stderr: '' };
    if (line === 'git log --format=%B%x00 @{u}..HEAD') return { code: 0, stdout: ahead, stderr: '' };
    if (line.startsWith('git diff --cached --quiet')) return { code: staged ? 1 : 0, stdout: '', stderr: '' };
    return { code: 0, stdout: '', stderr: '' };
  };
  return { exec, calls };
}

const twoPhotos = () => post({
  photos: [
    { asset: 'a1', alt: 'One', caption: 'First' },
    { asset: 'a2', alt: 'Two', caption: 'Second' },
  ],
});

test('run writes the post and WebP photos, builds, commits and pushes main', async (t) => {
  const f = await fixture([twoPhotos()], { 'a-test-post/1.jpg': 'jpeg', 'a-test-post/2.png': 'png' });
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const { exec, calls } = fakeExec();
  const res = await run(f.exp, f.repo, { exec });

  assert.equal(res.ok, true, res.error);
  assert.equal(res.commit, 'abc1234def');
  assert.equal(res.pushed, true);
  assert.deepEqual(res.written, ['a-test-post']);
  const md = await readFile(join(f.repo, 'src', 'content', 'posts', 'a-test-post.md'), 'utf8');
  assert.match(md, /\/photos\/posts\/a-test-post\/2\.webp/);
  const photos = (await readdir(join(f.repo, 'public', 'photos', 'posts', 'a-test-post'))).sort();
  assert.deepEqual(photos, ['1.webp', '2.webp']);
  const meta = await sharp(join(f.repo, 'public', 'photos', 'posts', 'a-test-post', '1.webp')).metadata();
  assert.equal(meta.format, 'webp');

  const order = ['git rev-parse --abbrev-ref HEAD', 'git status --porcelain', 'git log', 'git pull --rebase', 'npm run build', 'git add', 'git commit', 'git push origin main'];
  let at = -1;
  for (const step of order) {
    const i = calls.findIndex((c, k) => k > at && c.startsWith(step));
    assert.ok(i > at, `${step} runs after the step before it (calls: ${calls.join(' | ')})`);
    at = i;
  }
  assert.ok(calls.every((c) => !c.startsWith('git push') || c === 'git push origin main'), 'only ever pushes main');
});

test('photos are shrunk to 1600 px on the long side', async (t) => {
  const f = await fixture([post({ photos: [{ asset: 'a1', alt: 'Big', caption: '' }] })]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  await tinyImage(join(f.exp, 'photos', 'a-test-post', '1.jpg'), 'jpeg', 3200, 2000);
  const res = await run(f.exp, f.repo, { exec: fakeExec().exec });
  assert.equal(res.ok, true, res.error);
  const meta = await sharp(join(f.repo, 'public', 'photos', 'posts', 'a-test-post', '1.webp')).metadata();
  assert.equal(meta.width, 1600);
  assert.equal(meta.height, 1000);
});

test('resync overwrites same slug', async (t) => {
  const f = await fixture([twoPhotos()], { 'a-test-post/1.jpg': 'jpeg', 'a-test-post/2.png': 'png' });
  t.after(() => rm(f.root, { recursive: true, force: true }));
  assert.equal((await run(f.exp, f.repo, { exec: fakeExec().exec })).ok, true);

  // Edited after publishing: new title, one photo fewer.
  const edited = post({ title: 'A test post, edited', photos: [{ asset: 'a1', alt: 'One', caption: 'First' }] });
  await writeFile(join(f.exp, 'posts.json'), JSON.stringify([edited]));
  await rm(join(f.exp, 'photos', 'a-test-post', '2.png'));
  const res = await run(f.exp, f.repo, { exec: fakeExec().exec });
  assert.equal(res.ok, true, res.error);

  assert.deepEqual(await readdir(join(f.repo, 'src', 'content', 'posts')), ['a-test-post.md']);
  const md = await readFile(join(f.repo, 'src', 'content', 'posts', 'a-test-post.md'), 'utf8');
  assert.equal(frontmatter(md).title, 'A test post, edited');
  assert.deepEqual(await readdir(join(f.repo, 'public', 'photos', 'posts', 'a-test-post')), ['1.webp']);
});

test('no build no push', async (t) => {
  const f = await fixture([twoPhotos()], { 'a-test-post/1.jpg': 'jpeg', 'a-test-post/2.png': 'png' });
  t.after(() => rm(f.root, { recursive: true, force: true }));
  // An older copy is already in the repo: a failed build must put it back.
  const before = '---\ntitle: "old"\n---\n\nOld body.\n';
  await writeFile(join(f.repo, 'src', 'content', 'posts', 'a-test-post.md'), before);
  const { exec, calls } = fakeExec({ fail: { 'npm run build': 1 } });

  const res = await run(f.exp, f.repo, { exec });
  assert.equal(res.ok, false);
  assert.equal(res.commit, null);
  assert.equal(res.pushed, false);
  assert.match(res.error, /build/i);
  assert.ok(!calls.some((c) => c.startsWith('git push')), 'git push is never called');
  assert.ok(!calls.some((c) => c.startsWith('git commit')), 'git commit is never called');
  assert.equal(await readFile(join(f.repo, 'src', 'content', 'posts', 'a-test-post.md'), 'utf8'), before);
  assert.equal(existsSync(join(f.repo, 'public', 'photos', 'posts', 'a-test-post')), false, 'new photos are removed');
});

test('a failed push keeps the commit and reports it', async (t) => {
  const f = await fixture([post()]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const res = await run(f.exp, f.repo, { exec: fakeExec({ fail: { 'git push': 128 } }).exec });
  assert.equal(res.ok, false);
  assert.equal(res.commit, 'abc1234def');
  assert.equal(res.pushed, false);
  assert.match(res.error, /push/i);
});

test('an unchanged resync still pushes (a push that failed last time)', async (t) => {
  const f = await fixture([post()]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const { exec, calls } = fakeExec({ staged: false });
  const res = await run(f.exp, f.repo, { exec });
  assert.equal(res.ok, true, res.error);
  assert.ok(!calls.some((c) => c.startsWith('git commit')), 'nothing to commit');
  assert.ok(calls.includes('git push origin main'));
  assert.equal(res.commit, 'abc1234def');
});

test('refuses to touch a repo that is not on main', async (t) => {
  const f = await fixture([post()]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const { exec, calls } = fakeExec({ branch: 'rebrand-2026-12' });
  const res = await run(f.exp, f.repo, { exec });
  assert.equal(res.ok, false);
  assert.match(res.error, /main/);
  assert.deepEqual(calls, ['git rev-parse --abbrev-ref HEAD']);
  assert.deepEqual(await readdir(join(f.repo, 'src', 'content', 'posts')), []);
});

test('a draft in the export never reaches the repo', async (t) => {
  const f = await fixture([post({ slug: 'secret-draft', state: 'draft' })]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const { exec, calls } = fakeExec();
  const res = await run(f.exp, f.repo, { exec });
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(res.written, []);
  assert.deepEqual(calls, [], 'no git or build when there is nothing to sync');
  assert.deepEqual(await readdir(join(f.repo, 'src', 'content', 'posts')), []);
});

test('a bad post or a missing photo stops the run before anything is written', async (t) => {
  const f = await fixture([
    post({ slug: 'good-post' }),
    post({ slug: 'has-photo', photos: [{ asset: 'a1', alt: 'One', caption: '' }] }),
  ]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const { exec, calls } = fakeExec();
  const res = await run(f.exp, f.repo, { exec });
  assert.equal(res.ok, false);
  assert.match(res.error, /has-photo/);
  assert.ok(!calls.some((c) => c.startsWith('git') || c.startsWith('npm')), 'no git or build');
  assert.deepEqual(await readdir(join(f.repo, 'src', 'content', 'posts')), []);

  await writeFile(join(f.exp, 'posts.json'), JSON.stringify([post({ slug: '../../escape' })]));
  const bad = await run(f.exp, f.repo, { exec });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /slug/i);
});

test('posts.json saved with a BOM still reads', async (t) => {
  const f = await fixture([]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  await writeFile(join(f.exp, 'posts.json'), `\uFEFF${JSON.stringify([post()])}`);
  const res = await run(f.exp, f.repo, { exec: fakeExec().exec });
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(res.written, ['a-test-post']);
});

const lockIn = (f) => join(f.root, 'desk-sync.lock');

test('the site gets the published copy, not later edits', async (t) => {
  const p = post({ title: 'As published', body: 'Published body.\n' });
  p.title = 'Half-done rewrite';
  p.body = 'Unfinished draft text.\n';
  const f = await fixture([p]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const res = await run(f.exp, f.repo, { exec: fakeExec().exec, lockFile: lockIn(f) });
  assert.equal(res.ok, true, res.error);
  const md = await readFile(join(f.repo, 'src', 'content', 'posts', 'a-test-post.md'), 'utf8');
  assert.equal(frontmatter(md).title, 'As published');
  assert.ok(md.includes('Published body.') && !md.includes('Unfinished'));
});

test('a published post with no published copy is refused', async (t) => {
  const f = await fixture([post({ site: { syncedAt: null, commit: null, dirty: true } })]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const { exec, calls } = fakeExec();
  const res = await run(f.exp, f.repo, { exec, lockFile: lockIn(f) });
  assert.equal(res.ok, false);
  assert.match(res.error, /published copy/);
  assert.deepEqual(calls, []);
});

test('posts.json entries must be posts, not db_list wrappers', async (t) => {
  const f = await fixture([{ id: 'a-test-post', version: 3, data: post() }]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const res = await run(f.exp, f.repo, { exec: fakeExec().exec, lockFile: lockIn(f) });
  assert.equal(res.ok, false);
  assert.match(res.error, /slug and a state/);
});

test('refuses when the repo has uncommitted changes', async (t) => {
  const f = await fixture([post()]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const { exec, calls } = fakeExec({ status: ' M src/pages/index.astro\n' });
  const res = await run(f.exp, f.repo, { exec, lockFile: lockIn(f) });
  assert.equal(res.ok, false);
  assert.match(res.error, /uncommitted/);
  assert.ok(!calls.some((c) => /^git (pull|add|commit|push)/.test(c) || c.startsWith('npm')));
  assert.deepEqual(await readdir(join(f.repo, 'src', 'content', 'posts')), []);
});

test('refuses when main has commits that are not the sync\'s', async (t) => {
  const f = await fixture([post()]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const mine = fakeExec({ ahead: 'Fix the header\n\0' });
  const res = await run(f.exp, f.repo, { exec: mine.exec, lockFile: lockIn(f) });
  assert.equal(res.ok, false);
  assert.match(res.error, /not pushed/);
  assert.ok(!mine.calls.some((c) => /^git (pull|commit|push)/.test(c)));

  // Its own unpushed commit (a push that failed) is fine: rebased and pushed.
  const own = fakeExec({ ahead: 'Publish: Old\n\nDesk-Sync: 1\n\0' });
  const ok = await run(f.exp, f.repo, { exec: own.exec, lockFile: lockIn(f) });
  assert.equal(ok.ok, true, ok.error);
  assert.ok(own.calls.includes('git push origin main'));
});

test('sync commits carry the Desk-Sync trailer', async (t) => {
  const f = await fixture([post()]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const { exec, calls } = fakeExec();
  assert.equal((await run(f.exp, f.repo, { exec, lockFile: lockIn(f) })).ok, true);
  const commit = calls.find((c) => c.startsWith('git commit'));
  assert.match(commit, /\n\nDesk-Sync: 1$/);
});

test('a failed pull is aborted and stops the run', async (t) => {
  const f = await fixture([post()]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const { exec, calls } = fakeExec({ fail: { 'git pull': 1 } });
  const res = await run(f.exp, f.repo, { exec, lockFile: lockIn(f) });
  assert.equal(res.ok, false);
  assert.match(res.error, /pull/);
  assert.ok(calls.includes('git rebase --abort'));
  assert.ok(!calls.some((c) => c.startsWith('npm') || c.startsWith('git push')));
});

test('a second run at the same time stops (lock)', async (t) => {
  const f = await fixture([post()]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  await writeFile(lockIn(f), 'held');
  const { exec, calls } = fakeExec();
  const res = await run(f.exp, f.repo, { exec, lockFile: lockIn(f) });
  assert.equal(res.ok, false);
  assert.match(res.error, /another sync/i);
  assert.deepEqual(calls, []);

  // A lock left by a crashed run (older than an hour) is taken over.
  const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const { utimes } = await import('node:fs/promises');
  await utimes(lockIn(f), old, old);
  const again = await run(f.exp, f.repo, { exec, lockFile: lockIn(f) });
  assert.equal(again.ok, true, again.error);
  assert.equal(existsSync(lockIn(f)), false, 'the lock is released');
});

test('defaultExec times out and never prompts for a login', async () => {
  const started = Date.now();
  const slow = await defaultExec(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], { timeoutMs: 300 });
  assert.notEqual(slow.code, 0);
  assert.match(slow.stderr, /timed out/);
  assert.ok(Date.now() - started < 5000);
  const env = await defaultExec(process.execPath, ['-e', 'process.stdout.write(process.env.GIT_TERMINAL_PROMPT + "," + process.env.GCM_INTERACTIVE)']);
  assert.equal(env.stdout, '0,never');
});

test('readResources lists real Resources items, no stand-ins', async () => {
  const list = await readResources(REPO);
  assert.ok(list.length > 0);
  for (const r of list) {
    assert.deepEqual(Object.keys(r).sort(), ['id', 'name']);
    assert.doesNotMatch(r.name, /^\[/, `${r.id} is a stand-in`);
  }
  assert.ok(list.some((r) => r.id === 'rhino'));
});

test('cli prints the result as JSON and saves result.json', async (t) => {
  const f = await fixture([]);
  t.after(() => rm(f.root, { recursive: true, force: true }));
  const out = spawnSync(process.execPath, [join(HERE, 'run.mjs'), f.exp], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  const res = JSON.parse(out.stdout);
  assert.equal(res.ok, true);
  assert.deepEqual(res.written, []);
  assert.equal(res.commit, null);
  assert.ok(Array.isArray(res.resources) && res.resources.length > 0);
  assert.deepEqual(JSON.parse(await readFile(join(f.exp, 'result.json'), 'utf8')), res);
});

// --- slow: the real schema, through a real astro build ---------------------

test('frontmatter round-trips through astro build (slow)', { timeout: 180_000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'desk-sync-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const entry of ['src', 'public', 'astro.config.mjs', 'package.json', 'tsconfig.json']) {
    if (existsSync(join(REPO, entry))) await cp(join(REPO, entry), join(root, entry), { recursive: true });
  }
  await symlink(join(REPO, 'node_modules'), join(root, 'node_modules'), 'junction');

  const p = post({
    slug: 'reading-a-drawing-set-hawaii',
    title: TRICKY_TITLE,
    description: 'Quotes "like this", a colon: and an ʻokina.',
    build: 'Done',
    what_i_used: [{ name: 'Rhino: 8', resource: 'rhino' }],
    photos: [{ asset: 'a1', alt: 'A "quoted" alt: here', caption: 'Caption — with a dash' }],
    body: 'First paragraph.\n\n[photo 1]\n\nAfter the photo.\n',
  });
  await writeFile(join(root, 'src', 'content', 'posts', `${p.slug}.md`), toSiteMarkdown(p, [photoSrc(p.slug, 1)]));

  const out = spawnSync(process.execPath, [join(REPO, 'node_modules', 'astro', 'astro.js'), 'build'], {
    cwd: root, encoding: 'utf8', env: { ...process.env, SHOW_SAMPLES: '' },
  });
  assert.equal(out.status, 0, `astro build failed:\n${out.stdout}\n${out.stderr}`);
  const html = await readFile(join(root, 'dist', 'entries', p.slug, 'index.html'), 'utf8');
  assert.match(html, /<figure class="inline-photo"><img src="\/photos\/posts\/reading-a-drawing-set-hawaii\/1\.webp" alt="A &(?:quot|#x22|#34);quoted&(?:quot|#x22|#34); alt: here" loading="lazy"\/?><figcaption>Caption — with a dash<\/figcaption><\/figure>/, 'the marker renders as a figure');
  for (const piece of ['Reading a drawing set: what I check first — “fast”', 'Hawaiʻi']) {
    assert.ok(html.includes(piece), `page shows ${piece}`);
  }
});
