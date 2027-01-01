(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.NSFC_MCP = api;
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => api.initDossierSandboxes());
      } else {
        api.initDossierSandboxes();
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  const SERVERS = {
    g3: {
      key: 'g3',
      name: 'nsfclabs-global-g3',
      label: 'Global G3 (13 DBs)',
      slug: 'nsfclabs/global-g3-matrix',
      url: 'https://mcp.apify.com/?tools=nsfclabs/global-g3-matrix',
      glama: 'https://glama.ai/mcp/connectors/app.nsfc/global-g3-matrix',
      apify: 'https://apify.com/nsfclabs/global-g3-matrix',
      cliServer: 'global-g3-matrix',
    },
    fda: {
      key: 'fda',
      name: 'nsfclabs-us-fda',
      label: 'US FDA (6 DBs)',
      slug: 'nsfclabs/us-fda-patent-cliff',
      url: 'https://mcp.apify.com/?tools=nsfclabs/us-fda-patent-cliff',
      glama: 'https://glama.ai/mcp/connectors/app.nsfc/us-fda-patent-cliff',
      apify: 'https://apify.com/nsfclabs/us-fda-patent-cliff',
      cliServer: 'us-fda-patent-cliff',
    },
    ca: {
      key: 'ca',
      name: 'nsfclabs-health-canada',
      label: 'Health Canada (4 DBs)',
      slug: 'nsfclabs/health-canada-patent-cliff',
      url: 'https://mcp.apify.com/?tools=nsfclabs/health-canada-patent-cliff',
      glama: 'https://glama.ai/mcp/connectors/app.nsfc/health-canada-patent-cliff',
      apify: 'https://apify.com/nsfclabs/health-canada-patent-cliff',
      cliServer: 'health-canada-patent-cliff',
    },
    na: {
      key: 'na',
      name: 'nsfclabs-us-canada',
      label: 'US–Canada Arbitrage (10 DBs)',
      slug: 'nsfclabs/us-canada-loe-arbitrage',
      url: 'https://mcp.apify.com/?tools=nsfclabs/us-canada-loe-arbitrage',
      glama: 'https://glama.ai/mcp/connectors/app.nsfc/us-canada-loe-arbitrage',
      apify: 'https://apify.com/nsfclabs/us-canada-loe-arbitrage',
      cliServer: 'us-canada-loe-arbitrage',
    },
    eu: {
      key: 'eu',
      name: 'nsfclabs-us-eu',
      label: 'US–EU Arbitrage (9 DBs)',
      slug: 'nsfclabs/us-eu-loe-arbitrage',
      url: 'https://mcp.apify.com/?tools=nsfclabs/us-eu-loe-arbitrage',
      glama: 'https://glama.ai/mcp/connectors/app.nsfc/us-eu-loe-arbitrage',
      apify: 'https://apify.com/nsfclabs/us-eu-loe-arbitrage',
      cliServer: 'us-eu-loe-arbitrage',
    },
    suite: {
      key: 'suite',
      name: 'nsfclabs-pharma-suite',
      label: 'All 5 endpoints',
      slug: 'nsfclabs/global-g3-matrix,nsfclabs/us-fda-patent-cliff,nsfclabs/health-canada-patent-cliff,nsfclabs/us-canada-loe-arbitrage,nsfclabs/us-eu-loe-arbitrage',
      url: 'https://mcp.apify.com/?tools=nsfclabs/global-g3-matrix,nsfclabs/us-fda-patent-cliff,nsfclabs/health-canada-patent-cliff,nsfclabs/us-canada-loe-arbitrage,nsfclabs/us-eu-loe-arbitrage',
      glama: 'https://glama.ai/mcp/connectors/app.nsfc/global-g3-matrix',
      apify: 'https://apify.com/nsfclabs',
      cliServer: 'all',
    },
  };

  function getServer(key) {
    return SERVERS[key] || SERVERS.g3;
  }

  function toBase64(str) {
    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      return Buffer.from(str, 'utf8').toString('base64');
    }
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach((b) => {
      bin += String.fromCharCode(b);
    });
    return btoa(bin);
  }

  function fromBase64(b64) {
    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      return Buffer.from(b64, 'base64').toString('utf8');
    }
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  /**
   * Cursor official MCP deeplink spec:
   * cursor://anysphere.cursor-deeplink/mcp/install?name=<NAME>&config=<BASE64_JSON>
   * Remote Streamable HTTP payload uses `{ url }` so Cursor triggers OAuth 2.0 cleanly.
   */
  function buildCursorDeeplink(serverKey) {
    const srv = getServer(serverKey);
    const configJson = JSON.stringify({ url: srv.url });
    const encodedCfg = encodeURIComponent(toBase64(configJson));
    return `cursor://anysphere.cursor-deeplink/mcp/install?name=${encodeURIComponent(srv.name)}&config=${encodedCfg}`;
  }

  /**
   * VS Code official MCP deeplink spec:
   * vscode:mcp/install?<encodeURIComponent(JSON.stringify({ name, type: "http", url }))>
   */
  function buildVscodeDeeplink(serverKey) {
    const srv = getServer(serverKey);
    const payload = JSON.stringify({
      name: srv.name,
      type: 'http',
      url: srv.url,
    });
    return `vscode:mcp/install?${encodeURIComponent(payload)}`;
  }

  function buildConfigObject(serverKey, format = 'bearer') {
    const srv = getServer(serverKey);
    if (format === 'oauth') {
      return {
        mcpServers: {
          [srv.name]: {
            url: srv.url,
          },
        },
      };
    }
    if (format === 'stdio') {
      return {
        mcpServers: {
          [srv.name]: {
            command: 'npx',
            args: ['-y', 'github:nsfclabs/pharma-mcp', '--server', srv.cliServer],
            env: {
              APIFY_TOKEN: 'YOUR_APIFY_TOKEN',
            },
          },
        },
      };
    }
    return {
      mcpServers: {
        [srv.name]: {
          url: srv.url,
          headers: {
            Authorization: 'Bearer YOUR_APIFY_TOKEN',
          },
        },
      },
    };
  }

  function buildConfigJson(serverKey, format = 'bearer') {
    return JSON.stringify(buildConfigObject(serverKey, format), null, 2);
  }

  function buildDrugPrompt(drug, style = 'full') {
    const brand = String((drug && drug.brand) || '').trim() || 'Ozempic';
    const ing = String((drug && drug.ing) || '').trim();
    const label = ing ? `${brand} (${ing})` : brand;

    if (style === 'arbitrage') {
      return `Run one lookup with maxResults 1 and query "${brand}". Use the Global G3 Pharma Patent Cliff MCP tool to compare US FDA, Health Canada, and EU EMA exclusivity dates for ${label}. Highlight cross-border LOE spread in years, live ex-US generics or biosimilars while the US remains sole-source, and CSP dates. Mark s.116(4) questions for Health Canada review.`;
    }
    if (style === 'ira') {
      return `Run one lookup with maxResults 1 and query "${brand}". Use the Global G3 Pharma Patent Cliff & IRA Matrix MCP tool to pull the CMS Medicare Part D and Part B spending profile for ${label}. Report the spending year and each published 30-day MFP by IPAY with its comparison basis. Label age dates as preliminary. Never infer losses from gross spend.`;
    }
    return `With maxResults 1 and query "${brand}", run the Global G3 Pharma Patent Cliff & IRA Matrix MCP tool for "${brand}"${ing ? ` (${ing})` : ''}. Return the modeled US dates and Paragraph IV signals, Health Canada CSP (+2yr) & marketed generics, EU EMA centralized biosimilars/generics, and published CMS Medicare prices with their comparison years.`;
  }

  function escHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderPromptSandboxHtml(drug, opts = {}) {
    const idPrefix = escHtml(opts.idPrefix || 'psb');
    const serverKey = opts.serverKey || 'g3';
    const cursorHref = buildCursorDeeplink(serverKey);
    const vscodeHref = buildVscodeDeeplink(serverKey);
    const initialPrompt = buildDrugPrompt(drug, 'full');
    const brand = escHtml((drug && drug.brand) || 'this drug');

    return `
      <div class="mcp-sandbox" data-brand="${escHtml(drug.brand || '')}" data-ing="${escHtml(drug.ing || '')}" data-server="${escHtml(serverKey)}">
        <div class="mcp-install-row">
          <a class="btn primary-indigo mcp-deeplink-btn" href="${escHtml(cursorHref)}">
            <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M10 3l6.5 3.75v6.5L10 17l-6.5-3.75v-6.5L10 3z"/><path d="M10 10l6.5-3.25M10 10v7M10 10L3.5 6.75"/></svg>
            Install in Cursor
          </a>
          <a class="btn secondary-light mcp-deeplink-btn" href="${escHtml(vscodeHref)}">
            <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14.5 3.5l2.5 1.2v10.6l-2.5 1.2L5.5 10l9-6.5z"/><path d="M3 7l3 3-3 3"/></svg>
            Install in VS Code
          </a>
          <a class="btn secondary-light" href="${escHtml(getServer(serverKey).glama)}" target="_blank" rel="noopener">
            Test in Glama
          </a>
        </div>
        <div class="mcp-steps-note">
          <span><strong>2-step setup:</strong> Sign in with Apify, then paste the prompt into your MCP client. Keep maxResults at 1 for your first lookup.</span>
        </div>
        <div class="prompt-sandbox-box">
          <div class="prompt-sandbox-head">
            <div class="prompt-presets" role="group" aria-label="Prompt focus for ${brand}">
              <button type="button" class="prompt-preset-btn active" data-style="full" aria-pressed="true">Three-market dossier</button>
              <button type="button" class="prompt-preset-btn" data-style="arbitrage" aria-pressed="false">US vs CA/EU gap</button>
              <button type="button" class="prompt-preset-btn" data-style="ira" aria-pressed="false">Medicare prices</button>
            </div>
            <button type="button" class="btn btn-xs prompt-copy-btn" id="${idPrefix}-copy">Copy prompt</button>
          </div>
          <pre class="prompt-preview" id="${idPrefix}-text">${escHtml(initialPrompt)}</pre>
        </div>
      </div>
    `;
  }

  function wirePromptSandbox(container) {
    if (!container) return;
    const boxes = container.matches && container.matches('.mcp-sandbox')
      ? [container]
      : [...container.querySelectorAll('.mcp-sandbox')];

    boxes.forEach((box) => {
      if (box.dataset.wired === '1') return;
      box.dataset.wired = '1';
      const drug = { brand: box.dataset.brand || '', ing: box.dataset.ing || '' };
      const preview = box.querySelector('.prompt-preview');
      const presetBtns = [...box.querySelectorAll('.prompt-preset-btn')];
      const copyBtn = box.querySelector('.prompt-copy-btn');

      presetBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const style = btn.dataset.style || 'full';
          presetBtns.forEach((b) => {
            const on = b === btn;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', String(on));
          });
          if (preview) preview.textContent = buildDrugPrompt(drug, style);
        });
      });

      if (copyBtn && preview) {
        let timer;
        copyBtn.addEventListener('click', async () => {
          const text = preview.textContent || '';
          if (typeof window !== 'undefined' && window.NSFC_ANALYTICS) {
            const activePreset = box.querySelector('.prompt-preset-btn.active');
            window.NSFC_ANALYTICS.track('copy_prompt', activePreset ? activePreset.dataset.style : 'full');
            if (copyBtn.closest && copyBtn.closest('.drawer-lock-card')) {
              window.NSFC_ANALYTICS.track('locked_cta', 'copy_prompt');
            }
          }
          try {
            await navigator.clipboard.writeText(text);
            clearTimeout(timer);
            copyBtn.textContent = 'Copied';
            timer = setTimeout(() => {
              copyBtn.textContent = 'Copy prompt';
            }, 1800);
          } catch (_) {
            window.prompt('Copy this prompt into Claude, Cursor, or VS Code:', text);
          }
        });
      }
    });
  }

  function initDossierSandboxes() {
    const mounts = [...document.querySelectorAll('[data-mcp-sandbox]')];
    mounts.forEach((el, idx) => {
      const drug = {
        brand: el.dataset.brand || '',
        ing: el.dataset.ing || '',
      };
      const serverKey = el.dataset.server || 'g3';
      el.innerHTML = renderPromptSandboxHtml(drug, { idPrefix: `dossier-sb-${idx}`, serverKey });
      wirePromptSandbox(el);
    });
  }

  return {
    SERVERS,
    getServer,
    toBase64,
    fromBase64,
    buildCursorDeeplink,
    buildVscodeDeeplink,
    buildConfigObject,
    buildConfigJson,
    buildDrugPrompt,
    renderPromptSandboxHtml,
    wirePromptSandbox,
    initDossierSandboxes,
  };
});
