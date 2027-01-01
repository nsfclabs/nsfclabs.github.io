(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.NSFC_SCREENER = api;
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => api.initDom());
      } else {
        api.initDom();
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  const TIMELINE_MIN_YEAR = 2018;
  const TIMELINE_MAX_YEAR = 2044;

  function escHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtUsd(n) {
    const v = Number(n) || 0;
    if (v <= 0) return '—';
    if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
    if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
    if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
    return `$${Math.round(v)}`;
  }

  function fmtUsdCompact(n) {
    const v = Number(n) || 0;
    if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
    if (v >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
    return `$${Math.round(v)}`;
  }

  function parseYear(dateStr) {
    if (!dateStr) return null;
    const m = /^(\d{4})/.exec(String(dateStr));
    if (!m) return null;
    const y = Number(m[1]);
    return Number.isFinite(y) ? y : null;
  }

  function iraLabel(drug) {
    const st = drug.iraStatus || 'none';
    if (st === 'ipay_2026') {
      return { text: drug.iraDisc ? `IPAY 2026 (−${drug.iraDisc}% vs 2023 list)` : 'IPAY 2026', cls: 'chip-warn' };
    }
    if (st === 'ipay_2027') {
      return { text: drug.iraDisc ? `IPAY 2027 (−${drug.iraDisc}% vs 2024 list)` : 'IPAY 2027', cls: 'chip-warn' };
    }
    if (st === 'ipay_2028') {
      return { text: drug.iraDisc ? `IPAY 2028 (−${drug.iraDisc}% vs 2025 gross)` : 'IPAY 2028', cls: 'chip-warn' };
    }
    if (st === 'ipay_selected') {
      return { text: 'IRA Selected', cls: 'chip-warn' };
    }
    if (st === 'excluded') return { text: 'No 2028 MFP', cls: 'chip-neutral' };
    if (st === 'eligible') {
      return { text: drug.iraYr ? `Age model (${drug.iraYr})` : 'Age screen', cls: 'chip-info' };
    }
    return { text: 'Outside screen', cls: 'chip-neutral' };
  }

  function buildSearchHaystack(d) {
    const parts = [
      d.brand,
      ...(Array.isArray(d.alt) ? d.alt : []),
      d.ing,
      d.sponsor,
      d.atc,
      d.dosage,
      d.cat === 'biologic' ? 'biologic bla biosimilar' : 'small molecule nda generic',
      d.iraStatus && d.iraStatus.startsWith('ipay_') ? `ira ${d.iraStatus.replace('_', ' ')}` : '',
      d.dualCliff ? 'dual cliff' : '',
      d.exUsOpen ? 'ex-us monopoly arbitrage' : '',
      d.shortage ? 'shortage' : '',
      d.orphan ? 'orphan' : '',
    ];
    return parts.filter(Boolean).join(' ').toLowerCase();
  }

  function matchesFilter(drug, filter) {
    switch (filter) {
      case 'all':
      case '':
      case undefined:
        return true;
      case 'dossier':
        return Boolean(drug.slug);
      case 'dual':
        return Boolean(drug.dualCliff);
      case 'ira':
        return Boolean(drug.iraStatus && drug.iraStatus.startsWith('ipay_'));
      case 'asym':
        return Boolean(drug.exUsOpen);
      case 'bla':
        return drug.cat === 'biologic';
      case 'shortage':
        return Boolean(drug.shortage);
      default:
        return true;
    }
  }

  function matchesQuery(drug, rawQuery, haystack) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return true;
    const hay = haystack != null ? haystack : buildSearchHaystack(drug);
    const tokens = q.split(/\s+/).filter(Boolean);
    return tokens.every((tok) => hay.includes(tok));
  }

  function sortDrugs(list, sortKey) {
    const arr = [...list];
    switch (sortKey) {
      case 'score_desc':
        arr.sort((a, b) => (b.score - a.score) || (b.spend - a.spend) || a.brand.localeCompare(b.brand));
        break;
      case 'spread_desc':
        arr.sort((a, b) => (b.spreadY - a.spreadY) || (b.spend - a.spend) || a.brand.localeCompare(b.brand));
        break;
      case 'us_loe_asc':
        arr.sort((a, b) => {
          const da = a.usLoe || '9999-12-31';
          const db = b.usLoe || '9999-12-31';
          return da.localeCompare(db) || (b.spend - a.spend);
        });
        break;
      case 'brand_asc':
        arr.sort((a, b) => a.brand.localeCompare(b.brand));
        break;
      case 'spend_desc':
      default:
        arr.sort((a, b) => (b.spend - a.spend) || (b.score - a.score) || a.brand.localeCompare(b.brand));
        break;
    }
    return arr;
  }

  function filterAndSort(drugs, opts = {}, haystackMap = null) {
    const filter = opts.filter || 'all';
    const query = opts.query || '';
    const sort = opts.sort || 'spend_desc';
    const filtered = drugs.filter((d) => {
      if (!matchesFilter(d, filter)) return false;
      const hay = haystackMap ? haystackMap.get(d.id) : null;
      return matchesQuery(d, query, hay);
    });
    return sortDrugs(filtered, sort);
  }

  function paginate(list, page = 1, pageSize = 25) {
    const safeSize = Math.max(1, Number(pageSize) || 25);
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / safeSize));
    const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages);
    const startIdx = (safePage - 1) * safeSize;
    const endIdx = Math.min(startIdx + safeSize, total);
    return {
      items: list.slice(startIdx, endIdx),
      page: safePage,
      pageSize: safeSize,
      total,
      totalPages,
      startNum: total === 0 ? 0 : startIdx + 1,
      endNum: endIdx,
    };
  }

  function computeTimelinePercent(dateOrYear) {
    const yr = typeof dateOrYear === 'number' ? dateOrYear : parseYear(dateOrYear);
    if (!yr) return null;
    const clamped = Math.min(TIMELINE_MAX_YEAR, Math.max(TIMELINE_MIN_YEAR, yr));
    return Math.round(((clamped - TIMELINE_MIN_YEAR) / (TIMELINE_MAX_YEAR - TIMELINE_MIN_YEAR)) * 1000) / 10;
  }

  function buildDrugPrompt(drug) {
    const name = drug.brand || drug.ing;
    const ing = drug.ing ? ` (${drug.ing})` : '';
    return `With maxResults 1 and query "${name}", run the Global G3 Pharma Patent Cliff & IRA Matrix MCP tool for "${name}"${ing}. Return the modeled US dates and Paragraph IV signals, Health Canada CSP dates and competitor matches, EU EMA centralized biosimilars/generics, and CMS Medicare Part D/B IRA published price history.`;
  }

  function parseUrlState(searchStr) {
    const params = new URLSearchParams(searchStr || '');
    const validFilters = new Set(['all', 'dossier', 'dual', 'ira', 'asym', 'bla', 'shortage']);
    const validSorts = new Set(['spend_desc', 'score_desc', 'spread_desc', 'us_loe_asc', 'brand_asc']);
    const filter = validFilters.has(params.get('filter')) ? params.get('filter') : 'all';
    const sort = validSorts.has(params.get('sort')) ? params.get('sort') : 'spend_desc';
    return {
      query: (params.get('q') || '').trim(),
      filter,
      sort,
      drugId: (params.get('drug') || '').trim(),
    };
  }

  function renderTimelineHtml(drug) {
    const markets = [
      { key: 'US', label: 'US FDA', date: drug.usLoe, comp: drug.usComp, tone: 'mkt-us' },
      { key: 'CA', label: 'Canada', date: drug.caLoe, comp: drug.caComp, tone: 'mkt-ca' },
      { key: 'EU', label: 'EU EMA', date: drug.euLoe, comp: drug.euComp, tone: 'mkt-eu' },
    ];
    const iraPct = drug.iraYr && (drug.iraStatus.startsWith('ipay_') || drug.iraStatus === 'eligible')
      ? computeTimelinePercent(drug.iraYr)
      : null;

    const rows = markets
      .map((m) => {
        const pct = computeTimelinePercent(m.date);
        const yr = parseYear(m.date);
        const note = m.date
          ? `${escHtml(m.date)} · ${m.comp} ${m.comp === 1 ? 'comp' : 'comps'}`
          : `No listed LOE · ${m.comp} ${m.comp === 1 ? 'comp' : 'comps'}`;
        const bar = pct != null
          ? `<span class="tl-fill ${m.tone}" style="width:${Math.max(4, pct)}%"></span><span class="tl-dot ${m.tone}" style="left:${pct}%"></span>`
          : `<span class="tl-empty">Not listed</span>`;
        const iraTick = iraPct != null
          ? `<span class="tl-ira-mark" style="left:${iraPct}%" title="${drug.iraStatus === 'eligible' ? 'Age model' : 'CMS IPAY'} ${escHtml(drug.iraYr)}"></span>`
          : '';
        return `
          <div class="tl-row">
            <div class="tl-head">
              <span class="tl-mkt">${escHtml(m.label)}</span>
              <span class="tl-date">${note}${yr && yr < TIMELINE_MIN_YEAR ? ' (pre-2018)' : ''}</span>
            </div>
            <div class="tl-track" aria-hidden="true">${bar}${iraTick}</div>
          </div>`;
      })
      .join('');

    const legend = iraPct != null
      ? `<div class="tl-legend"><span>2018</span><span>2026</span><span>2034</span><span>2044</span><span class="tl-legend-ira">${drug.iraStatus === 'eligible' ? 'Age model' : 'IPAY'} ${escHtml(drug.iraYr)}</span></div>`
      : `<div class="tl-legend"><span>2018</span><span>2026</span><span>2034</span><span>2044</span></div>`;

    return `<div class="tl-box">${rows}${legend}</div>`;
  }

  function renderDrawerHtml(drug, meta) {
    const ira = iraLabel(drug);
    const altHtml = Array.isArray(drug.alt) && drug.alt.length
      ? `<div class="drawer-alt">Also marketed as: ${escHtml(drug.alt.join(', '))}</div>`
      : '';
    const flags = [];
    if (drug.dualCliff) flags.push(drug.iraStatus.startsWith('ipay_') ? 'First published IPAY precedes modeled US expiry' : 'Age-model year precedes modeled US expiry');
    if (drug.exUsOpen) flags.push('Competitors matched outside the US only');
    if (drug.p4) flags.push('Active US FDA Paragraph IV generic patent challenge on file');
    if (drug.shortage) flags.push('Active drug shortage flag in US FDA or EU EMA catalog');
    if (drug.orphan) flags.push('Designated EU Orphan medicinal product (10-year exclusivity)');
    const flagsHtml = flags.length
      ? `<ul class="drawer-flags">${flags.map((f) => `<li>${escHtml(f)}</li>`).join('')}</ul>`
      : `<p class="drawer-muted">Standard regulatory exclusivity profile across US, Canada, and EU feeds.</p>`;

    const lockedList = (meta && Array.isArray(meta.lockedFieldsSummary) && meta.lockedFieldsSummary.length)
      ? meta.lockedFieldsSummary
      : [
          'US FDA NDA/BLA numbers, Orange Book compound vs. peripheral patent cliff split, Paragraph IV ANDA counts',
          'Health Canada DIN, CSP (+2yr) expiry & s.116(4) lapse check, named marketed generics',
          'EU EMA product ID, named centralized biosimilars/generics & exclusivity basis',
          'CMS Part D vs. Part B spend split, beneficiary counts, YoY growth, 30-day MFP price where available',
        ];

    const mcpApi = (typeof globalThis !== 'undefined' && globalThis.NSFC_MCP) || null;
    const cursorHref = mcpApi ? mcpApi.buildCursorDeeplink('g3') : 'https://glama.ai/mcp/connectors/app.nsfc/global-g3-matrix';
    const vscodeHref = mcpApi ? mcpApi.buildVscodeDeeplink('g3') : '/#pharma-mcp';
    const sandboxHtml = mcpApi
      ? mcpApi.renderPromptSandboxHtml(drug, { idPrefix: `drawer-sb-${drug.id}`, serverKey: 'g3' })
      : `<div class="drawer-actions">
          <a class="btn primary-indigo" href="${escHtml(cursorHref)}">Install in Cursor</a>
          <button class="btn secondary-light" type="button" id="drawer-copy-prompt" data-drug-id="${escHtml(drug.id)}">Copy Claude / Cursor prompt</button>
        </div>`;

    const featuredTopBtn = drug.slug
      ? `<a class="btn primary-indigo drawer-full-link" href="/drugs/${escHtml(drug.slug)}">Open full free dossier for ${escHtml(drug.brand)} &rarr;</a>`
      : '';

    const secondaryDossierNote = drug.slug
      ? `<p class="drawer-free-note">Complete 13-database snapshot is published free for ${escHtml(drug.brand)}. Open the full dossier page or install the MCP server to query live updates.</p>`
      : `<p class="drawer-lock-lead">Query <strong>${escHtml(drug.brand)}</strong> on Apify with maxResults 1. Check the matched application and source dates before exporting more rows.</p>`;


    return `
      <div class="drawer-head">
        <div>
          <div class="drawer-cat">${drug.cat === 'biologic' ? 'Biologic (BLA)' : 'Small Molecule (NDA)'}${drug.dosage ? ` · ${escHtml(drug.dosage)}` : ''}${drug.atc ? ` · ATC ${escHtml(drug.atc)}` : ''}</div>
          <h2 id="drawer-title">${escHtml(drug.brand)}</h2>
          <div class="drawer-ing">${escHtml(drug.ing)}</div>
          ${altHtml}
          <div class="drawer-sponsor">${escHtml(drug.sponsor || 'Sponsor on file')}</div>
        </div>
        <button class="drawer-close" type="button" id="drawer-close-btn" aria-label="Close preview">&times;</button>
      </div>

      ${featuredTopBtn}

      <div class="drawer-kpis">
        <div class="drawer-kpi">
          <span>2024 CMS Spend</span>
          <strong>${escHtml(fmtUsd(drug.spend))}</strong>
        </div>
        <div class="drawer-kpi">
          <span>G3 Spread</span>
          <strong>${drug.spreadY ? `${escHtml(drug.spreadY.toFixed(1))}y` : '—'}${drug.earliestMkt ? ` <small>(${escHtml(drug.earliestMkt)})</small>` : ''}</strong>
        </div>
        <div class="drawer-kpi">
          <span>CMS IRA</span>
          <div><span class="drug-chip ${ira.cls}">${escHtml(ira.text)}</span></div>
        </div>
        <div class="drawer-kpi">
          <span>Arbitrage Score</span>
          <strong>${escHtml(drug.score)}<small>/100</small></strong>
        </div>
      </div>

      <div class="drawer-sec">
        <h3>Trilateral LOE Timeline (US · CA · EU)</h3>
        ${renderTimelineHtml(drug)}
      </div>

      <div class="drawer-sec">
        <h3>Key Regulatory Signals</h3>
        ${flagsHtml}
      </div>

      <div class="drawer-lock-card">
        <div class="drawer-lock-head">
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="9" width="12" height="8" rx="2"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/></svg>
          <span>${drug.slug ? '1-Click MCP Install &amp; Live Prompt' : 'Query on Apify MCP'}</span>
        </div>
        ${secondaryDossierNote}
        ${drug.slug ? '' : `<ul class="drawer-lock-list">${lockedList.map((x) => `<li>${escHtml(x)}</li>`).join('')}</ul>`}
        ${sandboxHtml}
        <div class="drawer-sublinks">
          <a href="/compare?a=${encodeURIComponent(drug.id)}">Compare with another drug</a>
          <span>&middot;</span>
          <a href="/#pharma-mcp">JSON &amp; npx config</a>
          <span>&middot;</span>
          <a href="https://apify.com/nsfclabs/global-g3-matrix" target="_blank" rel="noopener">Try Global G3 on Apify</a>
          <span>&middot;</span>
          ${'<a href="#research-pack">View $39 pack</a>'}
        </div>
      </div>
    `;
  }

  function initDom() {
    const tbody = document.getElementById('drug-tbody');
    const searchInput = document.getElementById('drug-search');
    const sortSelect = document.getElementById('drug-sort');
    const countEl = document.getElementById('drug-results-summary');
    const pagerEl = document.getElementById('drug-pagination');
    const drawerEl = document.getElementById('drug-drawer');
    const backdropEl = document.getElementById('drug-drawer-backdrop');
    const drawerBody = document.getElementById('drug-drawer-content');
    const filterBtns = [...document.querySelectorAll('.filter-btn')];
    const quickChips = [...document.querySelectorAll('.quick-drug-chip')];
    const clearBtn = document.getElementById('drug-search-clear');

    if (!tbody || !searchInput) return;

    const initialUrl = parseUrlState(window.location.search);
    const state = {
      meta: null,
      drugs: [],
      haystackMap: new Map(),
      byId: new Map(),
      query: initialUrl.query,
      filter: initialUrl.filter,
      sort: initialUrl.sort,
      page: 1,
      pageSize: 25,
      activeDrugId: null,
      lastFocused: null,
    };

    if (state.query) searchInput.value = state.query;
    if (sortSelect) sortSelect.value = state.sort;
    filterBtns.forEach((b) => {
      b.classList.toggle('active', b.dataset.filter === state.filter);
    });

    function syncUrl() {
      try {
        const params = new URLSearchParams();
        if (state.query) params.set('q', state.query);
        if (state.filter && state.filter !== 'all') params.set('filter', state.filter);
        if (state.sort && state.sort !== 'spend_desc') params.set('sort', state.sort);
        if (state.activeDrugId) params.set('drug', state.activeDrugId);
        const qs = params.toString();
        const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
        window.history.replaceState(null, '', nextUrl);
      } catch (_) {}
    }

    function updateClearBtn() {
      if (clearBtn) clearBtn.hidden = !state.query;
    }

    function updateFilterCounts() {
      const counts = {
        all: state.drugs.length,
        dossier: state.drugs.filter((d) => Boolean(d.slug)).length,
        dual: state.drugs.filter((d) => Boolean(d.dualCliff)).length,
        ira: state.drugs.filter((d) => d.iraStatus && d.iraStatus.startsWith('ipay_')).length,
        asym: state.drugs.filter((d) => Boolean(d.exUsOpen)).length,
        bla: state.drugs.filter((d) => d.cat === 'biologic').length,
      };
      filterBtns.forEach((b) => {
        const key = b.dataset.filter;
        const badge = b.querySelector('.filter-count');
        if (badge && Object.prototype.hasOwnProperty.call(counts, key)) {
          badge.textContent = String(counts[key]);
        }
      });
    }

    function openDrawer(drugId, triggerEl) {
      const drug = state.byId.get(drugId);
      if (!drug || !drawerEl || !drawerBody) return;
      state.activeDrugId = drug.id;
      state.lastFocused = triggerEl || document.activeElement;
      drawerBody.innerHTML = renderDrawerHtml(drug, state.meta);
      drawerEl.hidden = false;
      if (backdropEl) backdropEl.hidden = false;
      requestAnimationFrame(() => {
        drawerEl.classList.add('is-open');
        if (backdropEl) backdropEl.classList.add('is-open');
      });
      document.body.classList.add('drawer-open');
      syncUrl();
      if (typeof window !== 'undefined' && window.NSFC_ANALYTICS) {
        window.NSFC_ANALYTICS.track('drug_preview', drug.brand);
      }

      const closeBtn = document.getElementById('drawer-close-btn');
      if (closeBtn) {
        closeBtn.addEventListener('click', closeDrawer);
        closeBtn.focus();
      }
      if (typeof window !== 'undefined' && window.NSFC_MCP) {
        window.NSFC_MCP.wirePromptSandbox(drawerBody);
      }
      const copyBtn = document.getElementById('drawer-copy-prompt');
      if (copyBtn) {
        copyBtn.addEventListener('click', async () => {
          const prompt = buildDrugPrompt(drug);
          if (typeof window !== 'undefined' && window.NSFC_ANALYTICS) {
            window.NSFC_ANALYTICS.track('copy_prompt', 'fallback');
            window.NSFC_ANALYTICS.track('locked_cta', 'copy_prompt');
          }
          try {
            await navigator.clipboard.writeText(prompt);
            copyBtn.textContent = 'Copied prompt';
            setTimeout(() => {
              copyBtn.textContent = 'Copy Claude / Cursor prompt';
            }, 2200);
          } catch (_) {
            window.prompt('Copy this prompt into Claude or Cursor:', prompt);
          }
        });
      }
    }

    function closeDrawer() {
      if (!drawerEl || drawerEl.hidden) return;
      state.activeDrugId = null;
      drawerEl.classList.remove('is-open');
      if (backdropEl) backdropEl.classList.remove('is-open');
      document.body.classList.remove('drawer-open');
      syncUrl();
      setTimeout(() => {
        if (!state.activeDrugId) {
          drawerEl.hidden = true;
          if (backdropEl) backdropEl.hidden = true;
        }
      }, 170);
      if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
        state.lastFocused.focus();
      }
    }

    function render() {
      updateClearBtn();
      const matched = filterAndSort(state.drugs, {
        filter: state.filter,
        query: state.query,
        sort: state.sort,
      }, state.haystackMap);

      const pageData = paginate(matched, state.page, state.pageSize);
      state.page = pageData.page;

      const combinedSpend = matched.reduce((acc, d) => acc + (d.spend || 0), 0);
      if (countEl) {
        if (matched.length === 0) {
          countEl.textContent = `No matched molecules for "${state.query}". Try an active ingredient (e.g. semaglutide, pembrolizumab), ATC code, or clear filters.`;
        } else {
          const spendText = combinedSpend > 0 ? ` · ${fmtUsdCompact(combinedSpend)} combined 2024 CMS spend` : '';
          countEl.textContent = `Showing ${pageData.startNum}–${pageData.endNum} of ${pageData.total} matched drugs${spendText}`;
        }
      }

      if (pageData.items.length === 0) {
        tbody.innerHTML = `
          <tr class="drug-empty-row">
            <td colspan="9">
              <div class="drug-empty-box">
                <p><strong>No drugs match "${escHtml(state.query)}".</strong></p>
                <p>Search covers 571 trilateral records matched across US FDA, Health Canada, and EU EMA. Try searching by generic name (like <code>semaglutide</code>) or reset filters.</p>
                <button class="btn btn-xs" type="button" id="drug-reset-empty">Reset search &amp; filters</button>
              </div>
            </td>
          </tr>`;
        const resetBtn = document.getElementById('drug-reset-empty');
        if (resetBtn) {
          resetBtn.addEventListener('click', () => {
            state.query = '';
            state.filter = 'all';
            state.page = 1;
            searchInput.value = '';
            filterBtns.forEach((b) => b.classList.toggle('active', b.dataset.filter === 'all'));
            syncUrl();
            render();
            searchInput.focus();
          });
        }
      } else {
        tbody.innerHTML = pageData.items
          .map((d) => {
            const ira = iraLabel(d);
            const altBadge = Array.isArray(d.alt) && d.alt.length
              ? ` <em class="drug-alt-tag">(${escHtml(d.alt[0])})</em>`
              : '';
            const actionCell = d.slug
              ? `<div class="row-actions"><button class="btn btn-xs btn-preview" type="button" data-preview="${escHtml(d.id)}">Preview</button><a class="btn btn-xs btn-dossier" href="/drugs/${escHtml(d.slug)}">Dossier</a></div>`
              : `<div class="row-actions"><button class="btn btn-xs btn-preview" type="button" data-preview="${escHtml(d.id)}">Preview</button></div>`;
            return `
              <tr class="drug-data-row${d.slug ? ' is-featured' : ''}" data-drug-id="${escHtml(d.id)}" tabindex="0">
                <td>
                  <div class="drug-row-link">
                    <strong>${escHtml(d.brand)}${altBadge}${d.slug ? '<span class="dossier-dot" title="Full free dossier available">Full</span>' : ''}</strong>
                    <span>${escHtml(d.ing)}</span>
                  </div>
                </td>
                <td class="num"><strong>${escHtml(fmtUsd(d.spend))}</strong></td>
                <td class="num">${escHtml(d.usLoe || '—')} <small>(${d.usComp} comp)</small></td>
                <td class="num">${escHtml(d.caLoe || '—')} <small>(${d.caComp} comp)</small></td>
                <td class="num">${escHtml(d.euLoe || '—')} <small>(${d.euComp} comp)</small></td>
                <td class="num">${d.spreadY ? `${escHtml(d.spreadY.toFixed(1))}y` : '—'}${d.earliestMkt ? ` <small>(${escHtml(d.earliestMkt)})</small>` : ''}</td>
                <td><span class="drug-chip ${ira.cls}">${escHtml(ira.text)}</span></td>
                <td class="num"><strong>${escHtml(d.score)}</strong>/100</td>
                <td>${actionCell}</td>
              </tr>`;
          })
          .join('');
      }

      if (pagerEl) {
        if (pageData.totalPages <= 1) {
          pagerEl.hidden = true;
        } else {
          pagerEl.hidden = false;
          pagerEl.innerHTML = `
            <div class="pager-info">Page <strong>${pageData.page}</strong> of ${pageData.totalPages}</div>
            <div class="pager-controls">
              <button class="btn btn-xs" type="button" data-page="${pageData.page - 1}" ${pageData.page <= 1 ? 'disabled' : ''}>&larr; Previous</button>
              <button class="btn btn-xs" type="button" data-page="${pageData.page + 1}" ${pageData.page >= pageData.totalPages ? 'disabled' : ''}>Next &rarr;</button>
            </div>`;
        }
      }
    }

    // Event bindings
    tbody.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (link) return; // Allow direct navigation to /drugs/<slug>
      const previewBtn = e.target.closest('[data-preview]');
      if (previewBtn) {
        openDrawer(previewBtn.dataset.preview, previewBtn);
        return;
      }
      const row = e.target.closest('tr[data-drug-id]');
      if (row) {
        openDrawer(row.dataset.drugId, row);
      }
    });

    tbody.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const row = e.target.closest('tr[data-drug-id]');
        if (row && e.target === row) {
          e.preventDefault();
          openDrawer(row.dataset.drugId, row);
        }
      }
    });

    if (pagerEl) {
      pagerEl.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-page]');
        if (!btn || btn.disabled) return;
        state.page = Number(btn.dataset.page) || 1;
        render();
        const toolbar = document.querySelector('.drug-toolbar');
        if (toolbar) toolbar.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    filterBtns.forEach((b) => {
      b.addEventListener('click', () => {
        state.filter = b.dataset.filter || 'all';
        state.page = 1;
        filterBtns.forEach((x) => x.classList.toggle('active', x === b));
        syncUrl();
        render();
        if (state.filter !== 'all' && typeof window !== 'undefined' && window.NSFC_ANALYTICS) {
          window.NSFC_ANALYTICS.track('drug_search', `filter:${state.filter}`);
        }
      });
    });

    quickChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = chip.dataset.q || chip.textContent.trim();
        state.query = val;
        state.filter = 'all';
        state.page = 1;
        searchInput.value = val;
        filterBtns.forEach((x) => x.classList.toggle('active', x.dataset.filter === 'all'));
        syncUrl();
        render();
        if (typeof window !== 'undefined' && window.NSFC_ANALYTICS) {
          window.NSFC_ANALYTICS.track('drug_search', 'quick_chip');
        }
        // If there is a clear top match, open its preview right away when clicking a chip
        const matched = filterAndSort(state.drugs, { filter: 'all', query: val, sort: state.sort }, state.haystackMap);
        if (matched.length === 1) {
          openDrawer(matched[0].id, chip);
        }
      });
    });

    let searchTrackTimer = null;
    searchInput.addEventListener('input', () => {
      state.query = searchInput.value.trim();
      state.page = 1;
      syncUrl();
      render();
      clearTimeout(searchTrackTimer);
      if (state.query.length >= 2 && typeof window !== 'undefined' && window.NSFC_ANALYTICS) {
        searchTrackTimer = setTimeout(() => {
          window.NSFC_ANALYTICS.track('drug_search', 'query_input');
        }, 650);
      }
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.query = '';
        state.page = 1;
        searchInput.value = '';
        syncUrl();
        render();
        searchInput.focus();
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener('change', () => {
        state.sort = sortSelect.value || 'spend_desc';
        state.page = 1;
        syncUrl();
        render();
      });
    }

    if (backdropEl) {
      backdropEl.addEventListener('click', closeDrawer);
    }

    if (drawerBody) {
      drawerBody.addEventListener('click', (e) => {
        const anchor = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
        if (!anchor) return;
        const hash = anchor.getAttribute('href') || '';
        const targetId = hash.slice(1);
        if (!targetId) return;
        const targetEl = document.getElementById(targetId);
        if (!targetEl) return;
        e.preventDefault();
        closeDrawer();
        requestAnimationFrame(() => {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.activeDrugId) {
        closeDrawer();
        return;
      }
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        document.activeElement &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)
      ) {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    });

    // Load live 571-drug static index
    fetch('/data/g3-index.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((payload) => {
        if (!payload || !Array.isArray(payload.drugs)) throw new Error('Invalid g3-index payload');
        state.meta = payload.meta || null;
        state.drugs = payload.drugs;
        state.drugs.forEach((d) => {
          state.haystackMap.set(d.id, buildSearchHaystack(d));
          state.byId.set(d.id, d);
        });
        updateFilterCounts();
        render();
        if (initialUrl.drugId && state.byId.has(initialUrl.drugId)) {
          openDrawer(initialUrl.drugId, searchInput);
        } else if (initialUrl.query) {
          const matched = filterAndSort(state.drugs, { filter: state.filter, query: state.query, sort: state.sort }, state.haystackMap);
          if (matched.length === 1) {
            openDrawer(matched[0].id, searchInput);
          }
        }
      })
      .catch(() => {
        if (countEl) {
          countEl.textContent = 'Showing 12 featured Medicare blockbuster dossiers (full 571-drug index temporarily unavailable).';
        }
      });
  }

  return {
    escHtml,
    fmtUsd,
    fmtUsdCompact,
    parseYear,
    iraLabel,
    buildSearchHaystack,
    matchesFilter,
    matchesQuery,
    sortDrugs,
    filterAndSort,
    paginate,
    computeTimelinePercent,
    buildDrugPrompt,
    parseUrlState,
    renderTimelineHtml,
    renderDrawerHtml,
    initDom,
  };
});
