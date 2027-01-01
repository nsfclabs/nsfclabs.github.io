/**
 * NSFC Labs First-Party Zero-Cookie Analytics & Conversion Funnel Layer
 * - Zero cookies, zero localStorage/sessionStorage, zero IP storage, zero visitor IDs
 * - Never serializes raw URLs, typed search terms, or drug names onto the network wire
 * - Honors Global Privacy Control (GPC), Do Not Track (DNT), and /privacy suppression
 * - Built-in ?debug_analytics=1 editorial HUD for local & test-mode verification
 * - Pre-wired window.va bridge for Vercel Web Analytics (/_vercel/insights/script.js)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.NSFC_ANALYTICS = api;
    if (typeof document !== 'undefined' && !root.__NSFC_ANALYTICS_BOOTED__) {
      root.__NSFC_ANALYTICS_BOOTED__ = true;
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => api.initBrowserAnalytics());
      } else {
        api.initBrowserAnalytics();
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  const ENDPOINT = 'https://haverford-funnel.zhengshuo0616.workers.dev/event';
  const PRODUCTION_HOST = 'labs.nsfc.app';
  const VERCEL_INSIGHTS_PATH = '/_vercel/insights/script.js';
  const SOURCES = [
    'youtube', 'pinterest', 'facebook', 'reddit', 'x', 'github',
    'google', 'bing', 'chatgpt', 'perplexity', 'claude', 'glama',
    'duckduckgo', 'devforum', 'discord', 'linkedin', 'mcp',
    'search', 'direct', 'other',
  ];
  const SOURCE_SET = new Set(SOURCES);
  const VALID_EVENTS = new Set([
    'visit',
    'outbound',
    'drug_search',
    'drug_preview',
    'locked_cta',
    'install_cursor',
    'install_vscode',
    'copy_config',
    'copy_prompt',
    'glama',
    'apify',
    'dataset_cta',
    'github',
    'jira',
    'edge',
    'firefox',
    'payhip',
  ]);

  function shouldSuppress(env) {
    const pathname = String((env && env.pathname) || '/');
    if (env && env.globalPrivacyControl === true) {
      return { suppressed: true, reason: 'gpc' };
    }
    const dnt = env && (env.doNotTrack != null ? String(env.doNotTrack) : '');
    if (dnt === '1' || dnt === 'yes') {
      return { suppressed: true, reason: 'dnt' };
    }
    if (/^\/(privacy|disclosure)(\/|$|\.html)/i.test(pathname) || /privacy|disclosure/i.test(pathname)) {
      return { suppressed: true, reason: 'privacy_page' };
    }
    return { suppressed: false, reason: null };
  }

  function classifyPage(pathname) {
    const p = String(pathname || '/').replace(/\/+$/, '') || '/';
    if (p.startsWith('/sprint-debrief')) return 'jira';
    if (p === '/dataset' || p.startsWith('/dataset/')) return 'dataset';
    if (p === '/drugs' || p === '/drugs/index.html') return 'drugs';
    if (p.startsWith('/drugs/')) return 'dossier';
    return 'labs';
  }

  function parseUrlSafe(raw, base) {
    if (!raw) return null;
    try {
      return base ? new URL(raw, base) : new URL(raw);
    } catch (_) {
      return null;
    }
  }

  function matchReferrerHost(hostname) {
    const host = String(hostname || '').toLowerCase();
    if (!host) return 'direct';
    if (host === 'chatgpt.com' || host.endsWith('.chatgpt.com') || host === 'chat.openai.com') return 'chatgpt';
    if (host === 'perplexity.ai' || host.endsWith('.perplexity.ai')) return 'perplexity';
    if (host === 'claude.ai' || host.endsWith('.claude.ai')) return 'claude';
    if (host === 'glama.ai' || host.endsWith('.glama.ai')) return 'glama';
    if (host === 'duckduckgo.com' || host.endsWith('.duckduckgo.com')) return 'duckduckgo';
    if (/(^|\.)youtu(be\.com|\.be)$/.test(host)) return 'youtube';
    if (/(^|\.)(x|twitter)\.com$|^t\.co$/.test(host)) return 'x';
    if (host === 'devforum.roblox.com') return 'devforum';
    if (/(^|\.)google\.[a-z.]{2,}$/.test(host)) return 'google';
    if (/(^|\.)bing\.com$/.test(host)) return 'bing';
    if (
      host === 'mcp.apify.com' ||
      host === 'apify.com' ||
      host.endsWith('.apify.com') ||
      host === 'smithery.ai' ||
      host.endsWith('.smithery.ai') ||
      host === 'pulsemcp.com' ||
      host.endsWith('.pulsemcp.com') ||
      host === 'mcp.so' ||
      host === 'modelcontextprotocol.io'
    ) {
      return 'mcp';
    }
    for (const tag of ['reddit', 'github', 'linkedin', 'discord', 'pinterest', 'facebook']) {
      if (host === `${tag}.com` || host.endsWith(`.${tag}.com`)) return tag;
    }
    return 'other';
  }

  function normalizeSource(tag) {
    if (SOURCE_SET.has(tag)) return tag;
    if (['chatgpt.com','chat.openai.com','claude.ai','perplexity.ai'].includes(tag)) return matchReferrerHost(tag);
    return null;
  }

  function classifySource(opts) {
    const search = String((opts && opts.search) || '');
    const referrer = String((opts && opts.referrer) || '');
    const origin = String((opts && opts.origin) || 'https://labs.nsfc.app');

    let utm = null;
    try {
      const q = new URLSearchParams(search);
      const rawUtm = (q.get('utm_source') || '').trim().toLowerCase();
      utm = normalizeSource(rawUtm);
    } catch (_) {}

    const refUrl = parseUrlSafe(referrer);
    if (!utm && refUrl && refUrl.origin === origin) {
      const refUtm = (refUrl.searchParams.get('utm_source') || '').trim().toLowerCase();
      utm = normalizeSource(refUtm);
    }

    if (utm) return utm;
    if (!refUrl) return 'direct';
    if (refUrl.origin === origin) return 'direct';
    return matchReferrerHost(refUrl.hostname);
  }

  function classifyLinkEvent(href, currentOrigin, inLockedCard) {
    const raw = String(href || '').trim();
    if (!raw) return [];
    const lower = raw.toLowerCase();
    const out = [];

    if (lower.startsWith('cursor://')) {
      out.push('install_cursor');
      if (inLockedCard) out.push('locked_cta');
      return out;
    }
    if (lower.startsWith('vscode:')) {
      out.push('install_vscode');
      if (inLockedCard) out.push('locked_cta');
      return out;
    }
    if (lower.startsWith('mailto:')) {
      if (/dataset|571-drug|csv/i.test(raw)) {
        out.push('dataset_cta');
        if (inLockedCard) out.push('locked_cta');
      }
      return out;
    }

    const base = currentOrigin || 'https://labs.nsfc.app';
    const url = parseUrlSafe(raw, base);
    if (!url) return [];

    if (url.origin === base) {
      const p = url.pathname.replace(/\/+$/, '') || '/';
      if (
        p === '/dataset' ||
        p.startsWith('/dataset/') ||
        p === '/drugs/sample.csv' ||
        url.hash === '#research-pack'
      ) {
        out.push('dataset_cta');
        if (inLockedCard) out.push('locked_cta');
      } else if (inLockedCard && (p === '/' || p === '/index.html') && url.hash === '#pharma-mcp') {
        out.push('locked_cta');
      }
      return out;
    }

    const host = url.hostname.toLowerCase();
    if (host === 'glama.ai' || host.endsWith('.glama.ai')) {
      out.push('outbound', 'glama');
      if (inLockedCard) out.push('locked_cta');
    } else if (host === 'apify.com' || host.endsWith('.apify.com')) {
      out.push('outbound', 'apify');
      if (inLockedCard) out.push('locked_cta');
    } else if (host === 'payhip.com' || host.endsWith('.payhip.com')) {
      out.push('outbound', 'payhip');
      if (url.pathname !== '/b/38gSp') out.push('dataset_cta');
      if (inLockedCard) out.push('locked_cta');
    } else if (host === 'github.com' || host.endsWith('.github.com')) {
      out.push('outbound', 'github');
    } else if (host === 'marketplace.atlassian.com') {
      out.push('outbound', 'jira');
    } else if (host === 'microsoftedge.microsoft.com') {
      out.push('outbound', 'edge');
    } else if (host === 'addons.mozilla.org') {
      out.push('outbound', 'firefox');
    }

    return out;
  }

  function createTracker(env) {
    const loc = (env && env.location) || {
      hostname: '',
      pathname: '/',
      search: '',
      origin: 'https://labs.nsfc.app',
    };
    const nav = (env && env.navigator) || {};
    const fetchFn = (env && env.fetch) || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    const vaFn = (env && env.va) || null;
    const logger = (env && env.console) || null;
    const endpoint = (env && env.endpoint) || ENDPOINT;
    const prodHost = (env && env.productionHost) || PRODUCTION_HOST;

    let query;
    try {
      query = new URLSearchParams(loc.search || '');
    } catch (_) {
      query = new URLSearchParams();
    }

    const debug = query.get('debug_analytics') === '1';
    const testFlag = query.get('funnel_test') === '1';
    const mode = (debug || testFlag) ? 'test' : 'live';
    const page = classifyPage(loc.pathname);
    const source = classifySource({
      search: loc.search,
      referrer: env && env.referrer,
      origin: loc.origin,
    });
    const privacy = shouldSuppress({
      pathname: loc.pathname,
      globalPrivacyControl: nav.globalPrivacyControl,
      doNotTrack: nav.doNotTrack != null ? nav.doNotTrack : (env && env.windowDoNotTrack),
    });
    const isProductionOrigin = String(loc.hostname || '').toLowerCase() === prodHost;

    const sent = new Set();
    const history = [];
    const listeners = [];

    function emitUpdate(record) {
      for (const fn of listeners) {
        try { fn(record); } catch (_) {}
      }
    }

    function track(event, localDetail) {
      const name = String(event || '').trim();
      if (!VALID_EVENTS.has(name)) {
        return { status: 'invalid', event: name };
      }

      const payload = [source, page, name, mode].join('|');
      const baseRecord = {
        ts: new Date().toISOString(),
        event: name,
        page,
        source,
        mode,
        payload,
        detail: localDetail ? String(localDetail).slice(0, 48) : '',
      };

      if (privacy.suppressed) {
        const rec = { ...baseRecord, status: 'suppressed', reason: privacy.reason };
        history.push(rec);
        emitUpdate(rec);
        if (debug && logger && typeof logger.info === 'function') {
          logger.info('[NSFC Analytics] suppressed', rec);
        }
        return rec;
      }

      if (sent.has(name)) {
        const rec = { ...baseRecord, status: 'deduped' };
        history.push(rec);
        emitUpdate(rec);
        return rec;
      }

      sent.add(name);

      // Optional Vercel Web Analytics bridge (no-op unless loaded/provided)
      try {
        const activeVa = vaFn || (typeof globalThis !== 'undefined' && typeof globalThis.va === 'function' ? globalThis.va : null);
        if (activeVa) {
          activeVa('event', { name, page, source });
        }
      } catch (_) {}

      let transport = 'dry_run';
      if (isProductionOrigin && typeof fetchFn === 'function') {
        transport = mode === 'test' ? 'd1_test' : 'd1_live';
        try {
          const p = fetchFn(endpoint, {
            method: 'POST',
            body: payload,
            credentials: 'omit',
            keepalive: true,
            referrerPolicy: 'no-referrer',
            cache: 'no-store',
          });
          if (p && typeof p.catch === 'function') {
            p.catch(() => {});
          }
        } catch (_) {
          // Swallow synchronous network/blocker errors cleanly
        }
      }

      const rec = { ...baseRecord, status: 'sent', transport };
      history.push(rec);
      emitUpdate(rec);
      if (debug && logger && typeof logger.info === 'function') {
        logger.info('[NSFC Analytics]', rec);
      }
      return rec;
    }

    return {
      page,
      source,
      mode,
      debug,
      privacy,
      isProductionOrigin,
      history,
      sent,
      track,
      onEvent(fn) {
        if (typeof fn === 'function') listeners.push(fn);
      },
      getState() {
        return {
          page,
          source,
          mode,
          debug,
          suppressed: privacy.suppressed,
          suppressReason: privacy.reason,
          isProductionOrigin,
          sentCount: sent.size,
          events: [...history],
        };
      },
    };
  }

  function escHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function mountDebugHud(tracker) {
    if (typeof document === 'undefined' || !tracker.debug) return;
    if (document.getElementById('nsfc-analytics-hud')) return;

    const hud = document.createElement('aside');
    hud.id = 'nsfc-analytics-hud';
    hud.className = 'analytics-hud';
    hud.setAttribute('aria-label', 'Analytics debug panel');

    const transportLabel = tracker.privacy.suppressed
      ? `Suppressed (${tracker.privacy.reason})`
      : tracker.isProductionOrigin
        ? 'Cloudflare D1 (test mode)'
        : 'Local dry-run (0 network)';

    hud.innerHTML = `
      <div class="ahud-head">
        <div class="ahud-title">
          <span class="ahud-dot" aria-hidden="true"></span>
          <strong>Analytics Debug</strong>
          <span class="ahud-badge">0 cookies</span>
          <span id="ahud-count-pill" class="ahud-count">0</span>
        </div>
        <div class="ahud-controls">
          <button type="button" class="ahud-btn" id="ahud-toggle" aria-expanded="false">Inspect</button>
          <button type="button" class="ahud-btn" id="ahud-close" aria-label="Close debug panel">&times;</button>
        </div>
      </div>
      <div class="ahud-body" id="ahud-body" hidden>
        <dl class="ahud-meta">
          <dt>Page</dt><dd><code>${escHtml(tracker.page)}</code></dd>
          <dt>Source</dt><dd><code>${escHtml(tracker.source)}</code></dd>
          <dt>Transport</dt><dd>${escHtml(transportLabel)}</dd>
        </dl>
        <div class="ahud-list-head">
          <span>Captured events</span>
          <span id="ahud-count" class="ahud-count">0</span>
        </div>
        <ul class="ahud-list" id="ahud-list"></ul>
        <p class="ahud-note">Wire payload sends only <code>source|page|event|mode</code>. Search text and drug names never leave your browser.</p>
      </div>
    `;

    document.body.appendChild(hud);

    const listEl = hud.querySelector('#ahud-list');
    const countEl = hud.querySelector('#ahud-count');
    const countPillEl = hud.querySelector('#ahud-count-pill');
    const bodyEl = hud.querySelector('#ahud-body');
    const toggleBtn = hud.querySelector('#ahud-toggle');
    const closeBtn = hud.querySelector('#ahud-close');

    function renderList() {
      if (!listEl || !countEl) return;
      const total = String(tracker.history.length);
      countEl.textContent = total;
      if (countPillEl) countPillEl.textContent = total;
      const recent = tracker.history.slice(-8).reverse();
      listEl.innerHTML = recent.map((item) => {
        const tagCls = item.status === 'sent' ? 'ok' : item.status === 'deduped' ? 'dup' : 'off';
        return `<li>
          <span class="ahud-ev">${escHtml(item.event)}</span>
          <span class="ahud-st ahud-st-${tagCls}">${escHtml(item.status)}</span>
          <code class="ahud-wire">${escHtml(item.payload)}</code>
        </li>`;
      }).join('');
    }

    renderList();
    tracker.onEvent(renderList);

    if (toggleBtn && bodyEl) {
      toggleBtn.addEventListener('click', () => {
        const collapsed = !bodyEl.hidden;
        bodyEl.hidden = collapsed;
        hud.classList.toggle('is-open', !collapsed);
        toggleBtn.textContent = collapsed ? 'Inspect' : 'Hide';
        toggleBtn.setAttribute('aria-expanded', String(!collapsed));
      });
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', () => hud.remove());
    }
  }

  let activeTracker = null;

  function initBrowserAnalytics() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;
    if (activeTracker) return activeTracker;

    // Initialize Vercel Web Analytics queue safely; only load script when explicitly enabled
    // so pages never emit a 404 console error before Dashboard activation.
    try {
      window.va = window.va || function () {
        (window.vaq = window.vaq || []).push(arguments);
      };
      const cfg = window.NSFC_ANALYTICS_CONFIG || {};
      if (cfg.vercelInsights === true && location.hostname === PRODUCTION_HOST) {
        const s = document.createElement('script');
        s.defer = true;
        s.src = VERCEL_INSIGHTS_PATH;
        document.head.appendChild(s);
      }
    } catch (_) {}

    const tracker = createTracker({
      location: window.location,
      navigator: window.navigator,
      windowDoNotTrack: window.doNotTrack,
      referrer: document.referrer,
      fetch: typeof window.fetch === 'function' ? window.fetch.bind(window) : null,
      va: typeof window.va === 'function' ? window.va : null,
      console: window.console,
    });
    activeTracker = tracker;

    function recordVisit() {
      if (document.visibilityState === 'visible') {
        tracker.track('visit');
      }
    }
    recordVisit();
    document.addEventListener('visibilitychange', recordVisit);

    // Delegated click handler for deeplinks, locked CTAs, dataset CTAs, and outbound shops
    function handleLinkClick(e) {
      if (!e.isTrusted || (e.type === 'auxclick' && e.button !== 1)) return;
      const link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!link) return;

      const rawHref = link.getAttribute('href') || '';
      const inLockedCard = Boolean(link.closest && link.closest('.drawer-lock-card'));

      // Propagate source / test / debug query parameters across clean internal links
      const parsed = parseUrlSafe(rawHref, window.location.origin);
      if (parsed && parsed.origin === window.location.origin) {
        const hasStaticExt = /\.\w+$/.test(parsed.pathname.replace(/\.html$/, ''));
        if (
          parsed.pathname !== window.location.pathname &&
          !hasStaticExt &&
          (tracker.source !== 'direct' || tracker.mode === 'test' || tracker.debug)
        ) {
          if (tracker.source !== 'direct' && !parsed.searchParams.has('utm_source')) {
            parsed.searchParams.set('utm_source', tracker.source);
          }
          if (tracker.mode === 'test' && !tracker.debug && !parsed.searchParams.has('funnel_test')) {
            parsed.searchParams.set('funnel_test', '1');
          }
          if (tracker.debug && !parsed.searchParams.has('debug_analytics')) {
            parsed.searchParams.set('debug_analytics', '1');
          }
          try { link.href = parsed.href; } catch (_) {}
        }
      }

      const explicitEvent = link.dataset && link.dataset.analyticsEvent;
      if (explicitEvent) {
        tracker.track(explicitEvent, link.textContent.trim());
      }

      const events = classifyLinkEvent(rawHref, window.location.origin, inLockedCard);
      for (const ev of events) {
        tracker.track(ev, link.textContent.trim());
      }
    }

    document.addEventListener('click', handleLinkClick, true);
    document.addEventListener('auxclick', handleLinkClick, true);

    // Homepage quick lookup form submission
    document.addEventListener('submit', (e) => {
      const form = e.target;
      if (form && form.classList && form.classList.contains('home-lookup')) {
        tracker.track('drug_search', 'home_lookup');
      }
    }, true);

    if (tracker.debug) {
      mountDebugHud(tracker);
    }

    return tracker;
  }

  function track(event, localDetail) {
    try {
      if (!activeTracker && typeof window !== 'undefined') {
        initBrowserAnalytics();
      }
      return activeTracker ? activeTracker.track(event, localDetail) : { status: 'uninitialized', event };
    } catch (_) {
      return { status: 'error', event };
    }
  }

  function getState() {
    return activeTracker ? activeTracker.getState() : null;
  }

  return {
    ENDPOINT,
    PRODUCTION_HOST,
    SOURCES,
    VALID_EVENTS,
    shouldSuppress,
    classifyPage,
    classifySource,
    classifyLinkEvent,
    createTracker,
    initBrowserAnalytics,
    track,
    getState,
  };
});
