import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const analytics = require(path.join(SITE_DIR, 'analytics.js'));
const workerMod = await import(path.resolve(SITE_DIR, '..', 'conversion', 'worker.mjs'));
const worker = workerMod.default;

test('classifyPage categorizes all labs.nsfc.app routes accurately', () => {
  assert.equal(analytics.classifyPage('/'), 'labs');
  assert.equal(analytics.classifyPage('/index.html'), 'labs');
  assert.equal(analytics.classifyPage('/drugs'), 'drugs');
  assert.equal(analytics.classifyPage('/drugs/'), 'drugs');
  assert.equal(analytics.classifyPage('/drugs/index.html'), 'drugs');
  assert.equal(analytics.classifyPage('/drugs/ozempic'), 'dossier');
  assert.equal(analytics.classifyPage('/drugs/keytruda/'), 'dossier');
  assert.equal(analytics.classifyPage('/dataset'), 'dataset');
  assert.equal(analytics.classifyPage('/dataset/'), 'dataset');
  assert.equal(analytics.classifyPage('/sprint-debrief'), 'jira');
  assert.equal(analytics.classifyPage('/sprint-debrief/'), 'jira');
});

test('classifySource attributes AI search engines, search engines, MCP directories, and UTMs safely', () => {
  const cases = [
    [{ search: '?utm_source=chatgpt.com' }, 'chatgpt'],
    [{ search: '?utm_source=chatgpt.com.example.org' }, 'direct'],
    [{ search: '?utm_source=perplexity.ai' }, 'perplexity'],
    [{ search: '?utm_source=claude.ai' }, 'claude'],
    [{ referrer: 'https://chatgpt.com/c/123' }, 'chatgpt'],
    [{ referrer: 'https://chat.openai.com/' }, 'chatgpt'],
    [{ referrer: 'https://www.perplexity.ai/search/ozempic-patent' }, 'perplexity'],
    [{ referrer: 'https://claude.ai/chat/abc' }, 'claude'],
    [{ referrer: 'https://glama.ai/mcp/connectors/app.nsfc/global-g3-matrix' }, 'glama'],
    [{ referrer: 'https://duckduckgo.com/?q=fda+patent+cliff' }, 'duckduckgo'],
    [{ referrer: 'https://www.bing.com/search?q=ozempic+loe' }, 'bing'],
    [{ referrer: 'https://www.google.co.uk/' }, 'google'],
    [{ referrer: 'https://www.reddit.com/r/biotech/' }, 'reddit'],
    [{ referrer: 'https://t.co/abc123' }, 'x'],
    [{ referrer: 'https://mcp.apify.com/' }, 'mcp'],
    [{ referrer: 'https://smithery.ai/server/nsfclabs' }, 'mcp'],
    [{ search: '?utm_source=perplexity', referrer: 'https://www.google.com/' }, 'perplexity'],
    [{ referrer: 'https://labs.nsfc.app/?utm_source=chatgpt', origin: 'https://labs.nsfc.app' }, 'chatgpt'],
    [{ referrer: '', origin: 'https://labs.nsfc.app' }, 'direct'],
    [{ referrer: 'not-a-valid-url::://', origin: 'https://labs.nsfc.app' }, 'direct'],
    [{ referrer: 'https://some-blog.example.org/post' }, 'other'],
  ];
  for (const [opts, expected] of cases) {
    assert.equal(analytics.classifySource(opts), expected, `Failed for ${JSON.stringify(opts)}`);
  }
});

test('classifyLinkEvent maps every conversion CTA and locked drawer click cleanly', () => {
  assert.deepEqual(
    analytics.classifyLinkEvent('cursor://anysphere.cursor-deeplink/mcp/install?name=nsfclabs-global-g3&config=abc', 'https://labs.nsfc.app', false),
    ['install_cursor']
  );
  assert.deepEqual(
    analytics.classifyLinkEvent('cursor://anysphere.cursor-deeplink/mcp/install?name=nsfclabs-global-g3&config=abc', 'https://labs.nsfc.app', true),
    ['install_cursor', 'locked_cta']
  );
  assert.deepEqual(
    analytics.classifyLinkEvent('vscode:mcp/install?%7B%7D', 'https://labs.nsfc.app', true),
    ['install_vscode', 'locked_cta']
  );
  assert.deepEqual(
    analytics.classifyLinkEvent('https://glama.ai/mcp/connectors/app.nsfc/global-g3-matrix', 'https://labs.nsfc.app', true),
    ['outbound', 'glama', 'locked_cta']
  );
  assert.deepEqual(
    analytics.classifyLinkEvent('https://apify.com/nsfclabs/global-g3-matrix', 'https://labs.nsfc.app', false),
    ['outbound', 'apify']
  );
  assert.deepEqual(
    analytics.classifyLinkEvent('https://payhip.com/b/example', 'https://labs.nsfc.app', false),
    ['outbound', 'payhip', 'dataset_cta']
  );
  assert.deepEqual(
    analytics.classifyLinkEvent('mailto:support@nsfc.app?subject=Full%20571-Drug%20G3%20Dataset%20Inquiry', 'https://labs.nsfc.app', true),
    ['dataset_cta', 'locked_cta']
  );
  assert.deepEqual(
    analytics.classifyLinkEvent('/dataset', 'https://labs.nsfc.app', false),
    ['dataset_cta']
  );
  assert.deepEqual(
    analytics.classifyLinkEvent('/#pharma-mcp', 'https://labs.nsfc.app', true),
    ['locked_cta']
  );
  assert.deepEqual(
    analytics.classifyLinkEvent('https://github.com/nsfclabs/pharma-mcp', 'https://labs.nsfc.app', false),
    ['outbound', 'github']
  );
});

test('privacy guards suppress all network calls on GPC, DNT, and /privacy routes', () => {
  const cases = [
    { navigator: { globalPrivacyControl: true }, location: { hostname: 'labs.nsfc.app', pathname: '/drugs', search: '', origin: 'https://labs.nsfc.app' }, expectedReason: 'gpc' },
    { navigator: { doNotTrack: '1' }, location: { hostname: 'labs.nsfc.app', pathname: '/', search: '', origin: 'https://labs.nsfc.app' }, expectedReason: 'dnt' },
    { navigator: {}, location: { hostname: 'labs.nsfc.app', pathname: '/privacy', search: '', origin: 'https://labs.nsfc.app' }, expectedReason: 'privacy_page' },
    { navigator: {}, location: { hostname: 'labs.nsfc.app', pathname: '/privacy/sprint-debrief', search: '', origin: 'https://labs.nsfc.app' }, expectedReason: 'privacy_page' },
  ];

  for (const c of cases) {
    const calls = [];
    const vaCalls = [];
    const tracker = analytics.createTracker({
      ...c,
      fetch: (...args) => { calls.push(args); return Promise.resolve({ status: 204 }); },
      va: (...args) => vaCalls.push(args),
    });
    const res = tracker.track('visit');
    assert.equal(res.status, 'suppressed');
    assert.equal(res.reason, c.expectedReason);
    assert.equal(calls.length, 0, 'Must make 0 network requests when suppressed');
    assert.equal(vaCalls.length, 0, 'Must make 0 va() calls when suppressed');
  }
});

test('tracker deduplicates per page load, strips search terms from wire body, and isolates debug/localhost', () => {
  const calls = [];
  const vaCalls = [];
  const tracker = analytics.createTracker({
    location: { hostname: 'labs.nsfc.app', pathname: '/drugs', search: '', origin: 'https://labs.nsfc.app' },
    referrer: 'https://chatgpt.com/',
    navigator: {},
    fetch: (url, init) => { calls.push({ url, init }); return Promise.resolve({ status: 204 }); },
    va: (...args) => vaCalls.push(args),
  });

  const first = tracker.track('drug_search', 'Ozempic semaglutide secret query');
  const second = tracker.track('drug_search', 'Keytruda');
  assert.equal(first.status, 'sent');
  assert.equal(first.transport, 'd1_live');
  assert.equal(second.status, 'deduped');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.body, 'chatgpt|drugs|drug_search|live');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.referrerPolicy, 'no-referrer');
  assert.equal(calls[0].init.body.includes('Ozempic'), false, 'Drug query must never appear on wire');
  assert.equal(vaCalls.length, 1);

  // ?debug_analytics=1 forces test mode so live metrics are never polluted
  const debugCalls = [];
  const debugTracker = analytics.createTracker({
    location: { hostname: 'labs.nsfc.app', pathname: '/drugs', search: '?debug_analytics=1', origin: 'https://labs.nsfc.app' },
    navigator: {},
    fetch: (url, init) => { debugCalls.push(init.body); return Promise.resolve({ status: 204 }); },
  });
  assert.equal(debugTracker.debug, true);
  assert.equal(debugTracker.mode, 'test');
  debugTracker.track('visit');
  assert.equal(debugCalls[0], 'direct|drugs|visit|test');

  // Localhost runs in dry-run with zero cross-origin network requests
  const localCalls = [];
  const localTracker = analytics.createTracker({
    location: { hostname: '127.0.0.1', pathname: '/drugs', search: '?debug_analytics=1', origin: 'http://127.0.0.1:4199' },
    navigator: {},
    fetch: () => { localCalls.push(true); return Promise.resolve(); },
  });
  const localRes = localTracker.track('drug_preview', 'Xarelto');
  assert.equal(localRes.status, 'sent');
  assert.equal(localRes.transport, 'dry_run');
  assert.equal(localCalls.length, 0);
});

test('fault tolerance: blocked fetch, offline rejection, and throwing va() never throw uncaught errors', async () => {
  const syncThrowTracker = analytics.createTracker({
    location: { hostname: 'labs.nsfc.app', pathname: '/', search: '', origin: 'https://labs.nsfc.app' },
    navigator: {},
    fetch: () => { throw new Error('Blocked by content blocker'); },
    va: () => { throw new Error('va unavailable'); },
  });
  assert.doesNotThrow(() => {
    const r = syncThrowTracker.track('install_cursor');
    assert.equal(r.status, 'sent');
  });

  const asyncRejectTracker = analytics.createTracker({
    location: { hostname: 'labs.nsfc.app', pathname: '/drugs', search: '', origin: 'https://labs.nsfc.app' },
    navigator: {},
    fetch: () => Promise.reject(new Error('ERR_INTERNET_DISCONNECTED')),
  });
  assert.doesNotThrow(() => {
    const r = asyncRejectTracker.track('drug_preview');
    assert.equal(r.status, 'sent');
  });
  await new Promise((r) => setTimeout(r, 15));

  const nullFetchTracker = analytics.createTracker({
    location: { hostname: 'labs.nsfc.app', pathname: '/drugs', search: '', origin: 'https://labs.nsfc.app' },
    navigator: {},
    fetch: null,
  });
  assert.equal(nullFetchTracker.track('copy_prompt').status, 'sent');
  assert.equal(nullFetchTracker.track('unknown_event_xyz').status, 'invalid');
});

test('end-to-end contract: every analytics.js wire payload is accepted (HTTP 204) by conversion/worker.mjs', async () => {
  const writes = [];
  const env = {
    DB: {
      prepare() {
        return {
          bind(...args) {
            return {
              run() {
                writes.push(args);
              },
            };
          },
        };
      },
    },
  };
  const ctx = { waitUntil(p) { return p; } };

  const routes = ['/', '/drugs', '/drugs/ozempic', '/dataset', '/sprint-debrief'];
  const eventsToCheck = [
    'visit', 'drug_search', 'drug_preview', 'locked_cta',
    'install_cursor', 'install_vscode', 'copy_config', 'copy_prompt',
    'glama', 'apify', 'dataset_cta', 'github', 'outbound',
  ];

  for (const pathname of routes) {
    const payloads = [];
    const tracker = analytics.createTracker({
      location: { hostname: 'labs.nsfc.app', pathname, search: '?funnel_test=1', origin: 'https://labs.nsfc.app' },
      referrer: 'https://perplexity.ai/search/test',
      navigator: {},
      fetch: (_url, init) => { payloads.push(init.body); return Promise.resolve({ status: 204 }); },
    });

    for (const ev of eventsToCheck) {
      tracker.track(ev);
    }

    assert.equal(payloads.length, eventsToCheck.length);
    for (const body of payloads) {
      const req = new Request('https://haverford-funnel.zhengshuo0616.workers.dev/event', {
        method: 'POST',
        body,
        headers: {
          origin: 'https://labs.nsfc.app',
          'content-type': 'text/plain;charset=UTF-8',
          'content-length': String(Buffer.byteLength(body, 'utf8')),
        },
      });
      const res = await worker.fetch(req, env, ctx);
      assert.equal(res.status, 204, `Worker rejected payload "${body}" with HTTP ${res.status}`);
    }
  }
  assert.equal(writes.length, routes.length * eventsToCheck.length);
});

test('all HTML entrypoints load /analytics.js and /privacy honestly discloses zero-cookie counters', () => {
  const indexData = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'data', 'g3-index.json'), 'utf8'));
  const slugs = indexData.drugs.filter((d) => d.slug).map((d) => d.slug);
  const pages = [
    'index.html',
    'drugs/index.html',
    'sprint-debrief/index.html',
    'privacy/index.html',
    'privacy/sprint-debrief/index.html',
    ...slugs.map((s) => `drugs/${s}/index.html`),
  ];

  for (const rel of pages) {
    const html = fs.readFileSync(path.join(SITE_DIR, rel), 'utf8');
    assert.ok(html.includes('<script defer src="/analytics.js"></script>'), `${rel} missing /analytics.js`);
    assert.equal(html.includes('<script defer src="/_vercel/insights/script.js"></script>'), false, `${rel} must not inject unenabled 404 script tag`);
  }

  const siteJs = fs.readFileSync(path.join(SITE_DIR, 'site.js'), 'utf8');
  assert.equal(siteJs.includes('haverford-funnel'), false, 'site.js must not duplicate legacy counter beacon');

  const privacyHtml = fs.readFileSync(path.join(SITE_DIR, 'privacy', 'index.html'), 'utf8');
  assert.ok(privacyHtml.includes('id="analytics"'), 'privacy/index.html missing #analytics section');
  assert.ok(/Zero cookies/i.test(privacyHtml), 'privacy/index.html must state zero cookies');
  assert.ok(/Zero IP addresses/i.test(privacyHtml), 'privacy/index.html must state zero IP storage');
  assert.ok(privacyHtml.includes('debug_analytics=1'), 'privacy/index.html must document ?debug_analytics=1');
  assert.ok(privacyHtml.includes('Global Privacy Control'), 'privacy/index.html must document GPC opt-out');
});

test('Payhip research offer is a checkout click only, separate from sample and pack-anchor interest', () => {
  assert.deepEqual(analytics.classifyLinkEvent('https://payhip.com/b/38gSp','https://labs.nsfc.app',false), ['outbound','payhip']);
  assert.deepEqual(analytics.classifyLinkEvent('/drugs/sample.csv','https://labs.nsfc.app',false), ['dataset_cta']);
  assert.deepEqual(analytics.classifyLinkEvent('/drugs#research-pack','https://labs.nsfc.app',false), ['dataset_cta']);
  assert.deepEqual(analytics.classifyLinkEvent('#research-pack','https://labs.nsfc.app',true), ['dataset_cta','locked_cta']);
});
