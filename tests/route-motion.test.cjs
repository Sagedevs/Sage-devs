const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function harness({ reduced = false, supported = true, hidden = false, modal = false } = {}) {
  const timers = new Map();
  let id = 0;
  const calls = [];
  const document = {
    hidden, documentElement: { dataset: {} }, querySelector: () => modal ? {} : null,
    startViewTransition: supported ? (update) => {
      const transition = { skipped: false, skipTransition() { this.skipped = true; } };
      transition.ready = Promise.resolve();
      transition.finished = update();
      calls.push(transition);
      return transition;
    } : undefined,
  };
  const mod = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/routeMotion.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    module: mod, exports: mod.exports, document, URL,
    window: { matchMedia: () => ({ matches: reduced }) },
    setTimeout: (fn) => { timers.set(++id, fn); return id; }, clearTimeout: (id) => timers.delete(id),
  });
  return { ...mod.exports, document, calls, expire: () => [...timers.values()].forEach(fn => fn()) };
}

test('route motion ignores anchors, query changes, downloads, external and malformed URLs', () => {
  const { isPageNavigation } = harness();
  for (const url of ['/#selected-work', '/?q=test', '/guide.pdf', 'mailto:info@sagedevs.tech', 'https://other.example/about', 'https://[']) {
    assert.equal(isPageNavigation(url, 'https://sagedevs.tech/'), false, url);
  }
  assert.equal(isPageNavigation('/services/wordpress-development', 'https://sagedevs.tech/'), true);
});

test('reduced motion, hidden tabs, modal navigation and unsupported browsers never capture snapshots', () => {
  for (const options of [{ reduced: true }, { supported: false }, { hidden: true }, { modal: true }]) {
    const h = harness(options); h.startRouteMotion('/', '/about');
    assert.equal(h.calls.length, 0); assert.equal(h.document.documentElement.dataset.routeMotion, undefined);
  }
});

test('committed routes and redirects release the snapshot; history uses a non-directional fade', async () => {
  const h = harness(); h.startRouteMotion('/projects', '/services', true);
  assert.equal(h.document.documentElement.dataset.routeMotion, 'history');
  h.completeRouteMotion('/services/web-development');
  await h.calls[0].finished; await Promise.resolve();
  assert.equal(h.document.documentElement.dataset.routeMotion, undefined);
  assert.equal(h.calls[0].skipped, false);
});

test('cold routes time out safely and rapid navigation cancels the previous snapshot', async () => {
  const h = harness(); h.startRouteMotion('/', '/about'); h.startRouteMotion('/', '/contact');
  assert.equal(h.calls[0].skipped, true);
  await Promise.resolve();
  assert.equal(h.document.documentElement.dataset.routeMotion, 'forward');
  h.expire(); await h.calls[1].finished;
  assert.equal(h.calls[1].skipped, true);
  assert.equal(h.document.documentElement.dataset.routeMotion, undefined);
  h.completeRouteMotion('/contact'); // Late commits are harmless.
});

test('a native transition owns the arriving page entrance until it finishes', async () => {
  const h = harness();
  assert.equal(h.routeOwnsEntrance('/about'), false);
  h.startRouteMotion('/', '/about');
  assert.equal(h.routeOwnsEntrance('/'), false, 'outgoing page must not be treated as a new entrance');
  assert.equal(h.routeOwnsEntrance('/about'), true);
  h.completeRouteMotion('/about');
  assert.equal(h.routeOwnsEntrance('/about'), true, 'do not start an entrance while the snapshot is playing');
  await h.calls[0].finished;
  assert.equal(h.routeOwnsEntrance('/about'), false);
});

test('finishing a transition cannot reactivate CSS page-entrance animations', () => {
  const postcss = require('postcss');
  for (const file of ['src/app/motion.css', 'src/app/routes.css']) {
    postcss.parse(fs.readFileSync(file, 'utf8')).walkRules(rule => {
      if (rule.selector?.includes('.route-transition') || rule.selector?.includes('.route-opening h1')) {
        for (const decl of rule.nodes || []) if (decl.prop === 'animation' || decl.prop === 'animation-name') {
          assert.equal(decl.value.replace(/!important/g, '').trim(), 'none', `${file}: a second CSS entrance would replay after the snapshot`);
        }
      }
    });
  }
});
