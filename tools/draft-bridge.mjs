/**
 * draft-bridge — dev-only editing bridge between the vault and the site preview.
 *
 * The vault draft is the ONLY source of truth. This server:
 *   GET  /draft?slug=x  -> that draft's frontmatter + body split into markdown blocks
 *   POST /draft         -> writes the blocks back to the VAULT file, then regenerates
 *                          a derived preview copy in src/content/writing/ so `astro dev`
 *                          renders it through the real pipeline.
 *
 * The preview copy is disposable and git-excluded. It always carries `draft: true`,
 * so getRoutablePosts() gives it a URL in dev and the production build drops it.
 *
 * Nothing here converts HTML back to markdown. The editor hands back the same
 * markdown blocks it was given, with one block replaced.
 */
import { createServer } from 'node:http';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const PORT = 4400;
const ORIGIN = 'http://localhost:4399';

// A post keeps moving through the pipeline while it is still being edited, so
// look in every pre-publish stage. Drafts/ first, then Ready to Publish/ —
// PROMOTE moves the file and would otherwise silently break the editor for the
// one post most likely to still need a fix.
const VAULT_STAGES = [
  'C:/Users/tyler/Documents/Claude/Second Brain Project/01 Projects/Website Redo/Writing/Drafts',
  'C:/Users/tyler/Documents/Claude/Second Brain Project/01 Projects/Website Redo/Writing/Ready to Publish',
].map((p) => path.resolve(p));
const REPO_CONTENT = path.resolve(
  'C:/Users/tyler/Documents/tylerfrancisco.com/src/content/writing'
);

/** Marker proving a repo file is ours to overwrite. Never remove it. */
const MARKER = 'previewOf: vault-draft';

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

/** Resolve a slug to its vault path, refusing anything that escapes a stage dir. */
function vaultPathFor(slug) {
  if (!SLUG_RE.test(slug)) throw new Error(`bad slug: ${slug}`);
  let firstCandidate = null;
  for (const dir of VAULT_STAGES) {
    const p = path.resolve(path.join(dir, `${slug}.md`));
    if (path.dirname(p) !== dir) throw new Error('path escape');
    if (firstCandidate === null) firstCandidate = p;
    if (existsSync(p)) return p;
  }
  // Nothing on disk yet: report against the first stage so the error names a
  // real path rather than the last one tried.
  return firstCandidate;
}

function splitFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fm: '', body: raw };
  return { fm: m[1], body: m[2] };
}

/** Body -> markdown blocks, split on blank lines. Blank-line structure is preserved. */
function toBlocks(body) {
  return body.trim().split(/\r?\n\s*\r?\n/).map((b) => b.trim()).filter(Boolean);
}

function fmValue(fm, key) {
  // [ \t]* not \s* — \s eats the newline, so a blank `date:` would capture the
  // NEXT line ("created: 2026-08-17") instead of returning empty.
  const m = fm.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
}

/**
 * Build the derived preview copy. Vault-only keys are dropped, `date` is
 * synthesized when the draft has none (the schema requires one), and
 * `draft: true` is forced so this can never reach a production build.
 */
function buildPreview(fm, body) {
  const date = fmValue(fm, 'date') || new Date().toISOString().slice(0, 10);
  const topics = (fm.match(/^topics:[ \t]*(.*)$/m)?.[1] || '[]').trim();
  const hero = fmValue(fm, 'heroImage');
  const lines = [
    '---',
    `title: ${JSON.stringify(fmValue(fm, 'title'))}`,
    `description: ${JSON.stringify(fmValue(fm, 'description'))}`,
    `type: ${fmValue(fm, 'type') || 'musing'}`,
    `date: ${date}`,
    `topics: ${topics}`,
    ...(hero ? [`heroImage: ${hero}`] : []),
    'draft: true',
    MARKER,
    '---',
    '',
    body.trim(),
    '',
  ];
  return lines.join('\n');
}

async function writePreview(slug, fm, body) {
  const dest = path.join(REPO_CONTENT, `${slug}.md`);
  // Never clobber a real post. Only files we generated carry the marker.
  if (existsSync(dest)) {
    const existing = await readFile(dest, 'utf8');
    if (!existing.includes(MARKER)) {
      throw new Error(`refusing to overwrite non-preview file: ${slug}.md`);
    }
  }
  await writeFile(dest, buildPreview(fm, body), 'utf8');
  return dest;
}

function send(res, code, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(code, {
    'content-type': 'application/json',
    'access-control-allow-origin': ORIGIN,
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'content-type',
    'cache-control': 'no-store',
  });
  res.end(body);
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') return send(res, 204, {});

    const url = new URL(req.url, `http://localhost:${PORT}`);

    if (req.method === 'GET' && url.pathname === '/drafts') {
      const seen = new Set();
      for (const dir of VAULT_STAGES) {
        if (!existsSync(dir)) continue;
        for (const f of await readdir(dir)) {
          if (f.endsWith('.md')) seen.add(f.replace(/\.md$/, ''));
        }
      }
      return send(res, 200, { drafts: [...seen].sort() });
    }

    if (req.method === 'GET' && url.pathname === '/draft') {
      const slug = url.searchParams.get('slug') || '';
      const raw = await readFile(vaultPathFor(slug), 'utf8');
      const { fm, body } = splitFrontmatter(raw);
      return send(res, 200, { slug, blocks: toBlocks(body), title: fmValue(fm, 'title') });
    }

    if (req.method === 'POST' && url.pathname === '/draft') {
      let chunks = '';
      for await (const c of req) chunks += c;
      const { slug, blocks } = JSON.parse(chunks);
      const file = vaultPathFor(slug);

      const raw = await readFile(file, 'utf8');
      const { fm } = splitFrontmatter(raw);
      const body = blocks.map((b) => String(b).trim()).filter(Boolean).join('\n\n');

      // Vault first: it is the source of truth. Then the derived preview copy.
      await writeFile(file, `---\n${fm}\n---\n\n${body}\n`, 'utf8');
      const preview = await writePreview(slug, fm, body);

      console.log(`[draft-bridge] saved ${slug} -> vault + ${path.basename(preview)}`);
      return send(res, 200, { ok: true, blocks: toBlocks(body) });
    }

    send(res, 404, { error: 'not found' });
  } catch (err) {
    console.error('[draft-bridge]', err.message);
    send(res, 400, { error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`[draft-bridge] listening on http://localhost:${PORT}`);
  for (const dir of VAULT_STAGES) console.log(`[draft-bridge] stage: ${dir}`);
});
