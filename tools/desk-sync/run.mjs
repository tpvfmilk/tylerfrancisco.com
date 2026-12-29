// desk-sync: puts published Writing desk posts on the site.
//
//   npm run -s desk-sync -- <exportDir>
//
// <exportDir> is the folder the scheduled Claude task writes:
//   posts.json                  an array of desk posts (the Post shape)
//   photos/<slug>/<n>.<ext>     photo n (1-based, the post's order), jpg/png/webp/gif
//
// For each published post that changed since the last sync it writes
// src/content/posts/<slug>.md and public/photos/posts/<slug>/<n>.webp, runs
// the production build, and only if the build passes commits and pushes main.
// A failed build puts every file back. It refuses to run unless the repo is
// on main, so it can't commit onto a work branch.
//
// It prints one JSON object and saves the same as <exportDir>/result.json:
//   {ok, written: [slug], commit: sha|null, pushed, resources: [{id, name}], error?}
// `resources` is the Resources page's real items, for the desk's What I used
// picker. The build's output goes to <exportDir>/build.log.

import { readFile, writeFile, readdir, mkdir, rm, realpath, open, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import sharp from 'sharp';

import { planSync, checkPost, toSiteMarkdown, photoSrc, publishedView } from './to-site.mjs';

sharp.cache(false); // no open handles on Windows when a photo folder is replaced

const HERE = dirname(fileURLToPath(import.meta.url));
const PHOTO_EXT = /^(\d+)\.(jpe?g|png|webp|gif)$/i;

// exec(cmd, args, {cwd}) -> {code, stdout, stderr}. Never throws.
// npm is a .cmd on Windows and needs a shell; its arguments here are fixed
// words, never post text. git runs without a shell, so a title in a commit
// message is just an argument.
// Every command has a time limit, and git is told never to ask for a login:
// an unattended run must end, not wait on a window nobody sees.
export function defaultExec(cmd, args = [], { cwd, timeoutMs = 10 * 60 * 1000 } = {}) {
  return new Promise((resolveExec) => {
    let finished = false;
    const done = (r) => { if (!finished) { finished = true; clearTimeout(timer); resolveExec(r); } };
    const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };
    let child;
    if (cmd === 'npm') {
      if (!args.every((a) => /^[\w:-]+$/.test(a))) {
        done({ code: 1, stdout: '', stderr: `refusing npm args ${JSON.stringify(args)}` });
        return;
      }
      child = spawn(`npm ${args.join(' ')}`, { cwd, env, shell: true, windowsHide: true });
    } else {
      child = spawn(cmd, args, { cwd, env, windowsHide: true });
    }
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      // npm runs under a shell: end the whole tree, not just the shell.
      if (process.platform === 'win32' && child.pid) {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      } else {
        child.kill('SIGKILL');
      }
      done({ code: 124, stdout, stderr: `${stderr}\n${cmd} timed out after ${Math.round(timeoutMs / 1000)} s` });
    }, timeoutMs);
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (e) => done({ code: 1, stdout, stderr: stderr + String(e) }));
    child.on('close', (code) => done({ code: code ?? 1, stdout, stderr }));
  });
}

// One sync at a time. A lock older than an hour is from a run that crashed.
const STALE_LOCK_MS = 60 * 60 * 1000;
async function takeLock(path) {
  for (let i = 0; i < 2; i++) {
    try {
      const fh = await open(path, 'wx');
      await fh.writeFile(`${process.pid} ${new Date().toISOString()}\n`);
      await fh.close();
      return true;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const age = Date.now() - (await stat(path)).mtimeMs;
      if (age < STALE_LOCK_MS) return false;
      await rm(path, { force: true });
    }
  }
  return false;
}

// The Resources page's real items: [{id, name}], stand-ins left out.
export async function readResources(repoDir) {
  const url = pathToFileURL(join(repoDir, 'src', 'data', 'resources.ts')).href;
  const mod = await import(url);
  return mod.RESOURCES.filter((r) => !r.stand_in).map((r) => ({ id: r.id, name: r.name }));
}

async function findPhotos(exportDir, post) {
  const dir = join(exportDir, 'photos', post.slug);
  const names = existsSync(dir) ? await readdir(dir) : [];
  const files = [];
  const missing = [];
  (post.photos ?? []).forEach((_, i) => {
    const name = names.find((f) => PHOTO_EXT.exec(f)?.[1] === String(i + 1));
    if (name) files.push(join(dir, name));
    else missing.push(`${post.slug}: photo ${i + 1} is missing from photos/${post.slug}/`);
  });
  return { files, missing };
}

// Remembers what each touched path held, so a failed build can put it back.
function makeUndo() {
  const files = new Map(); // path -> Buffer | null
  const dirs = new Map(); // path -> Map(name -> Buffer) | null

  return {
    async file(path) {
      if (files.has(path)) return;
      files.set(path, existsSync(path) ? await readFile(path) : null);
    },
    async dir(path) {
      if (dirs.has(path)) return;
      if (!existsSync(path)) { dirs.set(path, null); return; }
      const saved = new Map();
      for (const name of await readdir(path)) saved.set(name, await readFile(join(path, name)));
      dirs.set(path, saved);
    },
    existedBefore(path) {
      return dirs.get(path) != null || files.get(path) != null;
    },
    async restore() {
      for (const [path, buf] of files) {
        if (buf == null) await rm(path, { force: true });
        else await writeFile(path, buf);
      }
      for (const [path, saved] of dirs) {
        await rm(path, { recursive: true, force: true });
        if (saved == null) continue;
        await mkdir(path, { recursive: true });
        for (const [name, buf] of saved) await writeFile(join(path, name), buf);
      }
    },
  };
}

function toWebp(src, dest) {
  return sharp(src)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(dest);
}

// The trailer marks the sync's own commits: an unpushed one of those (a push
// that failed) may be rebased and pushed later; anyone else's never is.
const TRAILER = 'Desk-Sync: 1';

function commitMessage(posts) {
  const one = (s) => String(s).replace(/\s+/g, ' ').trim();
  const subject = posts.length === 1
    ? `Publish: ${one(posts[0].title)}`
    : `Publish: ${posts.length} posts (${posts.map((p) => p.slug).join(', ')})`;
  return `${subject}\n\n${TRAILER}`;
}

function tail(s, n = 40) {
  return String(s ?? '').split(/\r?\n/).slice(-n).join('\n');
}

// lockFile defaults to desk-sync.lock beside the export folder
// (%LOCALAPPDATA%\desk-sync\desk-sync.lock for the scheduled task).
export async function run(exportDir, repoDir, opts = {}) {
  const lockFile = opts.lockFile ?? join(dirname(resolve(exportDir)), 'desk-sync.lock');
  if (!(await takeLock(lockFile))) {
    return { ok: false, written: [], commit: null, pushed: false, resources: null, error: `Another sync is running (lock ${lockFile}).` };
  }
  try {
    return await runLocked(exportDir, repoDir, opts);
  } finally {
    await rm(lockFile, { force: true });
  }
}

async function runLocked(exportDir, repoDir, { exec = defaultExec, buildLog = null } = {}) {
  const result = { ok: false, written: [], commit: null, pushed: false, resources: null };
  const fail = (error) => ({ ...result, ok: false, error });

  try {
    result.resources = await readResources(repoDir);
  } catch (e) {
    result.resourcesError = String(e?.message ?? e);
  }

  let posts;
  try {
    // A BOM (PowerShell 5's UTF-8) is not JSON: drop it.
    posts = JSON.parse((await readFile(join(exportDir, 'posts.json'), 'utf8')).replace(/^\uFEFF/, ''));
    if (!Array.isArray(posts)) throw new Error('posts.json is not an array');
  } catch (e) {
    return fail(`Can't read posts.json: ${e.message}`);
  }

  // A db_list wrapper ({id, data, version}) has no slug or state, and would
  // otherwise be skipped as "not published" with no error, forever.
  const notPosts = posts
    .map((p, i) => (typeof p?.slug === 'string' && typeof p?.state === 'string' ? null : i + 1))
    .filter(Boolean);
  if (notPosts.length) {
    return fail(`posts.json entries ${notPosts.join(', ')} aren't posts: each needs a slug and a state. Write each post's data, not db_list's {id, data, version} wrapper.`);
  }

  const todo = planSync(posts);
  if (todo.length === 0) return { ...result, ok: true };

  // Everything is checked before git or the disk is touched.
  const problems = todo.flatMap(checkPost);
  const seen = new Set();
  for (const p of todo) {
    if (seen.has(p.slug)) problems.push(`${p.slug}: appears twice in posts.json`);
    seen.add(p.slug);
  }
  if (problems.length) return fail(problems.join('\n'));
  const views = todo.map(publishedView); // what Substack got, not later edits
  const photoFiles = new Map();
  for (const p of views) {
    const { files, missing } = await findPhotos(exportDir, p);
    problems.push(...missing);
    photoFiles.set(p.slug, files);
  }
  if (problems.length) return fail(problems.join('\n'));

  const git = (...args) => exec('git', args, { cwd: repoDir, timeoutMs: 5 * 60 * 1000 });

  // The sync commits and pushes from this working copy, so it only runs when
  // that can't carry anything of Tyler's: on main, nothing uncommitted, and
  // no unpushed commits but its own.
  const branch = await git('rev-parse', '--abbrev-ref', 'HEAD');
  if (branch.code !== 0) return fail(`git failed: ${tail(branch.stderr, 5)}`);
  if (branch.stdout.trim() !== 'main') {
    return fail(`The site repo is on ${branch.stdout.trim()}, not main. Sync only runs on main.`);
  }
  const status = await git('status', '--porcelain', '--untracked-files=no');
  if (status.code !== 0) return fail(`git status failed: ${tail(status.stderr, 5)}`);
  if (status.stdout.trim()) {
    return fail(`The site repo has uncommitted changes, so the sync won't commit there:\n${tail(status.stdout, 10)}`);
  }
  const ahead = await git('log', '--format=%B%x00', '@{u}..HEAD');
  if (ahead.code !== 0) return fail(`git log against the upstream failed: ${tail(ahead.stderr, 5)}`);
  const foreign = ahead.stdout.split('\0').map((m) => m.trim()).filter((m) => m && !m.split('\n').includes(TRAILER));
  if (foreign.length) {
    return fail(`main has commits that are not pushed and not the sync's own (${foreign.map((m) => m.split('\n')[0]).join('; ')}). Push or drop them first.`);
  }
  const pull = await git('pull', '--rebase');
  if (pull.code !== 0) {
    await git('rebase', '--abort');
    return fail(`git pull failed: ${tail(pull.stdout + '\n' + pull.stderr, 10)}`);
  }

  const undo = makeUndo();
  const staged = [];
  try {
    for (const p of views) {
      const md = join(repoDir, 'src', 'content', 'posts', `${p.slug}.md`);
      const photoDir = join(repoDir, 'public', 'photos', 'posts', p.slug);
      await undo.file(md);
      await undo.dir(photoDir);

      await rm(photoDir, { recursive: true, force: true });
      const files = photoFiles.get(p.slug);
      const srcs = [];
      if (files.length) await mkdir(photoDir, { recursive: true });
      for (const [i, file] of files.entries()) {
        await toWebp(file, join(photoDir, `${i + 1}.webp`));
        srcs.push(photoSrc(p.slug, i + 1));
      }
      await mkdir(dirname(md), { recursive: true });
      await writeFile(md, toSiteMarkdown(p, srcs));

      staged.push(`src/content/posts/${p.slug}.md`);
      if (files.length || undo.existedBefore(photoDir)) staged.push(`public/photos/posts/${p.slug}`);
      result.written.push(p.slug);
    }
  } catch (e) {
    await undo.restore();
    return fail(`Couldn't write the post files: ${e.message}`);
  }

  const build = await exec('npm', ['run', 'build'], { cwd: repoDir, timeoutMs: 15 * 60 * 1000 });
  if (buildLog) await writeFile(buildLog, `${build.stdout}\n${build.stderr}`).catch(() => {});
  if (build.code !== 0) {
    await undo.restore();
    return fail(`The site build failed, so nothing was committed:\n${tail(build.stdout + '\n' + build.stderr)}`);
  }

  const add = await git('add', '-A', '--', ...staged);
  if (add.code !== 0) return fail(`git add failed: ${tail(add.stderr, 10)}`);
  const diff = await git('diff', '--cached', '--quiet');
  if (diff.code === 1) {
    const commit = await git('commit', '-m', commitMessage(views));
    if (commit.code !== 0) return fail(`git commit failed: ${tail(commit.stdout + commit.stderr, 10)}`);
  } else if (diff.code !== 0) {
    return fail(`git diff failed: ${tail(diff.stderr, 10)}`);
  }
  const head = await git('rev-parse', 'HEAD');
  if (head.code !== 0) return fail(`git rev-parse failed: ${tail(head.stderr, 5)}`);
  result.commit = head.stdout.trim();

  const push = await git('push', 'origin', 'main');
  if (push.code !== 0) return fail(`git push failed (the commit is saved locally and goes out on the next run): ${tail(push.stderr, 10)}`);
  result.pushed = true;
  result.ok = true;
  return result;
}

async function isMain() {
  if (!process.argv[1]) return false;
  try {
    const a = await realpath(fileURLToPath(import.meta.url));
    const b = await realpath(resolve(process.argv[1]));
    return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    return false;
  }
}

if (await isMain()) {
  const exportDir = process.argv[2];
  if (!exportDir) {
    console.error('usage: npm run -s desk-sync -- <exportDir>');
    process.exit(2);
  }
  const dir = resolve(exportDir);
  const repoDir = resolve(HERE, '..', '..');
  const res = await run(dir, repoDir, { buildLog: join(dir, 'build.log') });
  const json = JSON.stringify(res, null, 2);
  await writeFile(join(dir, 'result.json'), json).catch(() => {});
  process.stdout.write(`${json}\n`);
  process.exit(res.ok ? 0 : 1);
}
