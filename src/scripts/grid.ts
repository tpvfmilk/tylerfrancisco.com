// The card feed on Home and Entries.
//
// Order is strict (Tyler, 2026-12-20): a 2-wide entry that can't fit in what's left of a
// row starts the next row, and one of Tyler's travel photos fills the hole it leaves. The
// last row is filled the same way, so the follow-along card always starts a clean row.
// Posts show a batch at a time and more load as you scroll. Without JavaScript every post
// is simply listed in order.

import type { Photo } from '../data/photos';

interface FeedOptions {
  grid: HTMLElement;
  photos: Photo[];
  batch: number;
  /** Home drops one photo card into each batch, after its third post. */
  photoEveryBatch?: boolean;
  /** Which posts pass the current filter. */
  filter?: (el: HTMLElement) => boolean;
  /** Fired after each layout, with how many posts are shown and how many match. */
  onLayout?: (shown: number, total: number) => void;
}

export function createFeed(opts: FeedOptions) {
  const { grid, photos, batch } = opts;
  const follow = grid.querySelector<HTMLElement>('[data-follow]');
  const posts = Array.from(grid.querySelectorAll<HTMLElement>('[data-post]'));
  const pinned = Array.from(grid.querySelectorAll<HTMLElement>('[data-pinned]'));
  // How far the reader had scrolled, and which photos they saw, so Back lands on the same page.
  const saved = (history.state?.feed ?? {}) as { batches?: number; pic?: number };
  let shownBatches = saved.batches ?? 1;
  const picOffset = saved.pic ?? Math.floor(Math.random() * photos.length);
  const remember = () =>
    history.replaceState({ ...history.state, feed: { batches: shownBatches, pic: picOffset } }, '');

  function columns(): number {
    return getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  }

  // Photo cards are kept and reused, so a redraw doesn't reload pictures already on the page.
  const photoCards = new Map<string, HTMLElement>();
  function photoCard(i: number, withShuffle: boolean): HTMLElement {
    const key = `${i}${withShuffle ? '-shuffle' : ''}`;
    let el = photoCards.get(key);
    if (!el) photoCards.set(key, (el = makePhotoCard(i, withShuffle)));
    return el;
  }

  function makePhotoCard(i: number, withShuffle: boolean): HTMLElement {
    let n = (picOffset + i * 2 + 1) % photos.length;
    const fig = document.createElement('figure');
    fig.className = 'photo-card';
    fig.dataset.filler = '';
    const img = document.createElement('img');
    const cap = document.createElement('figcaption');
    const label = document.createElement('span');
    label.className = 'label';
    const set = () => {
      img.src = photos[n].src;
      img.alt = photos[n].alt;
      img.style.objectPosition = photos[n].keep ?? '';
      label.textContent = photos[n].caption;
    };
    img.loading = 'lazy';
    set();
    cap.append(label);
    if (withShuffle) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shuffle';
      btn.setAttribute('aria-label', 'Show another photo');
      btn.innerHTML =
        '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 5h3c4 0 4 8 8 8h3M13 11l3 2-3 2M2 13h3c1.2 0 2-.6 2.7-1.5M16 5h-3c-1.2 0-2 .6-2.7 1.5M13 3l3 2-3 2"></path></svg>';
      btn.addEventListener('click', () => {
        n = (n + 1 + Math.floor(Math.random() * (photos.length - 1))) % photos.length;
        set();
      });
      cap.append(btn);
    }
    fig.append(img, cap);
    return fig;
  }

  function layout() {
    const cols = columns();
    const matching = posts.filter((el) => (opts.filter ? opts.filter(el) : true));
    const shown = Math.min(matching.length, shownBatches * batch);

    // Walk the pinned cards first, then the shown posts in order, tracking the column.
    let col = 0;
    let fills = 0;
    const width = (el: HTMLElement) => Math.min(Number(el.dataset.w || 1), cols);
    for (const el of pinned) {
      const w = width(el);
      if (col + w > cols) col = 0;
      col = (col + w) % cols;
    }
    const order: HTMLElement[] = [];
    let inBatch = 0;
    for (const el of matching.slice(0, shown)) {
      const w = width(el);
      if (col + w > cols) {
        while (col < cols) { order.push(photoCard(fills++, false)); col++; }
        col = 0;
      }
      order.push(el);
      col = (col + w) % cols;
      inBatch++;
      if (opts.photoEveryBatch && inBatch % batch === 3) {
        if (col + 1 > cols) col = 0;
        order.push(photoCard(fills++, true));
        col = (col + 1) % cols;
      }
    }
    while (col !== 0 && col < cols) { order.push(photoCard(fills++, false)); col++; }

    // Take out what no longer belongs, then add only what's missing. Cards already in the
    // right place aren't touched, so the page doesn't jump while someone is reading.
    const keep = new Set(order);
    for (const el of Array.from(grid.querySelectorAll<HTMLElement>('[data-post], [data-filler]'))) {
      if (!keep.has(el)) el.remove();
    }
    let at: Element | null = pinned.length ? pinned[pinned.length - 1].nextElementSibling : grid.firstElementChild;
    for (const el of order) {
      if (el === at) at = at.nextElementSibling;
      else grid.insertBefore(el, at);
    }
    remember();
    opts.onLayout?.(shown, matching.length);
    return { shown, total: matching.length };
  }

  function more() {
    shownBatches++;
    return layout();
  }

  function reset() {
    shownBatches = 1;
    return layout();
  }

  let lastCols = 0;
  window.addEventListener('resize', () => {
    const c = columns();
    if (c !== lastCols) { lastCols = c; layout(); }
  });
  lastCols = columns();

  return { layout, more, reset };
}

/** Loads more when the sentinel comes within 600px of the viewport. */
export function onNearEnd(sentinel: Element, load: () => boolean) {
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      // Keep loading while the sentinel stays in range and there's more to show.
      let guard = 0;
      while (load() && guard++ < 20) {
        if (sentinel.getBoundingClientRect().top > window.innerHeight + 600) break;
      }
    },
    { rootMargin: '0px 0px 600px 0px' },
  );
  io.observe(sentinel);
}
