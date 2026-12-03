// Progressive enhancement only. Next.js still owns links, history, focus and scroll.
// No router interception, exit delays, DOM clones or experimental React features.
type SnapshotTransition = { ready: Promise<void>; finished: Promise<void>; skipTransition: () => void };
type TransitionDocument = Document & { startViewTransition?: (update: () => Promise<void>) => SnapshotTransition };
type Pending = { from: string; to: string; release: () => void; cancel: () => void };
let pending: Pending | undefined;

// Read once when a page commits. Finishing the snapshot must never enable a
// second entrance on that same page. The page component owns that decision.
export function routeOwnsEntrance(pathname: string) {
  return Boolean(pending && pending.from !== pathname);
}

export function cancelRouteMotion() {
  pending?.cancel();
}

export function completeRouteMotion(pathname: string) {
  // Also release on server redirects; never hold rendering for an exact destination.
  if (pending && pathname !== pending.from) pending.release();
}

export function startRouteMotion(from: string, to: string, history = false) {
  cancelRouteMotion();
  const doc = document as TransitionDocument;
  if (from === to || !doc.startViewTransition || document.hidden ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.querySelector('dialog[open], .sage-mobile-panel.is-open')) return;

  let resolve!: () => void;
  const committed = new Promise<void>(done => { resolve = done; });
  let released = false;
  let transition: SnapshotTransition | undefined;
  const finish = () => {
    clearTimeout(deadline);
    if (pending === current) {
      pending = undefined;
      delete document.documentElement.dataset.routeMotion;
    }
  };
  const current: Pending = {
    from, to,
    release: () => { if (!released) { released = true; clearTimeout(deadline); resolve(); } },
    cancel: () => { current.release(); transition?.skipTransition(); finish(); },
  };
  // A cold route must stay interactive: abandon the snapshot quickly and let the
  // ordinary page entrance take over. This timer never delays navigation.
  const deadline = setTimeout(() => current.cancel(), 180);
  pending = current;
  document.documentElement.dataset.routeMotion = history ? 'history' : 'forward';
  try {
    transition = doc.startViewTransition(() => committed);
    void transition.ready.catch(() => current.cancel());
    void transition.finished.then(finish, finish);
  } catch { current.cancel(); }
}

export function isPageNavigation(href: string, current: string) {
  try {
    const url = new URL(href, current);
    const source = new URL(current);
    return url.origin === source.origin && url.pathname !== source.pathname &&
      !/\.[a-z0-9]+$/i.test(url.pathname) && /^https?:$/.test(url.protocol);
  } catch { return false; }
}
