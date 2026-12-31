(function () {
  const mcp = window.NSFC_MCP;
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const formatBtns = [...document.querySelectorAll('.cfg-format-btn')];
  const panel = document.getElementById('cfg-code');
  const copyConfig = document.getElementById('btn-copy-cfg');
  const cursorHeroBtn = document.getElementById('btn-install-cursor');
  const vscodeHeroBtn = document.getElementById('btn-install-vscode');
  const hintEl = document.getElementById('cfg-hint');
  const endpoints = [...document.querySelectorAll('.copy-url')];

  if (!tabs.length || !panel || !copyConfig) return;

  const urls = endpoints.map((button) => button.dataset.url);
  const suiteUrl = urls[0] + urls.slice(1).map((url) => ',' + new URL(url).searchParams.get('actors')).join('');
  const fallbackConfigs = {
    g3: ['nsfclabs-global-g3', urls[0]],
    fda: ['nsfclabs-us-fda', urls[1]],
    suite: ['nsfclabs-pharma-suite', suiteUrl],
  };

  let activeServer = tabs[0].id || 'g3';
  let activeFormat = 'oauth';

  // Wire per-row 1-click Cursor links on #pharma-mcp list
  if (mcp) {
    document.querySelectorAll('[data-cursor-key]').forEach((el) => {
      el.setAttribute('href', mcp.buildCursorDeeplink(el.dataset.cursorKey));
    });
  }

  function renderCode(json) {
    panel.replaceChildren();
    json.split('\n').forEach((line, index) => {
      if (index) panel.append('\n');
      const row = document.createElement('span');
      row.className = 'line';
      for (const part of line.split(/("[^"]*":?)/)) {
        if (!part.startsWith('"')) {
          row.append(part);
        } else {
          const token = document.createElement('span');
          token.className = part.endsWith(':') ? 'key' : 'value';
          token.textContent = part;
          row.append(token);
        }
      }
      panel.append(row);
    });
    panel.scrollTop = 0;
  }

  function updateView() {
    let json;
    if (mcp) {
      json = mcp.buildConfigJson(activeServer, activeFormat);
      if (cursorHeroBtn) cursorHeroBtn.setAttribute('href', mcp.buildCursorDeeplink(activeServer));
      if (vscodeHeroBtn) vscodeHeroBtn.setAttribute('href', mcp.buildVscodeDeeplink(activeServer));
    } else {
      const [name, url] = fallbackConfigs[activeServer] || fallbackConfigs.g3;
      json = JSON.stringify({ mcpServers: { [name]: { url } } }, null, 2);
    }

    renderCode(json);
    panel.setAttribute('aria-labelledby', activeServer);
    copyConfig.querySelector('span').textContent = 'Copy JSON';

    if (hintEl) {
      if (activeFormat === 'oauth') {
        hintEl.innerHTML = '<strong>2-step setup:</strong> Click Install for browser OAuth with Apify&#39;s free monthly credits, or switch to <code>Bearer</code> for token auth.';
      } else if (activeFormat === 'stdio') {
        hintEl.innerHTML = 'Runs locally on Node 18+ with zero npm installs. Replace <code>YOUR_APIFY_TOKEN</code> with your <a href="https://console.apify.com/settings/integrations?createApiToken=true&amp;for=MCP" target="_blank" rel="noopener">Apify API token</a>.';
      } else {
        hintEl.innerHTML = 'Replace <code>YOUR_APIFY_TOKEN</code> with your <a href="https://console.apify.com/settings/integrations?createApiToken=true&amp;for=MCP" target="_blank" rel="noopener">Apify API token</a> (free monthly tier covers testing).';
      }
    }
  }

  function selectTab(tab) {
    activeServer = tab.id || 'g3';
    for (const item of tabs) {
      item.setAttribute('aria-selected', item === tab);
      item.tabIndex = item === tab ? 0 : -1;
    }
    updateView();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (event) => {
      const target = {
        ArrowRight: (index + 1) % tabs.length,
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      tabs[target].focus();
      selectTab(tabs[target]);
    });
  });

  formatBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFormat = btn.dataset.format || 'oauth';
      formatBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      updateView();
    });
  });

  selectTab(tabs[0]);

  for (const button of [copyConfig, ...endpoints]) {
    const label = button.querySelector('span');
    const original = label.textContent;
    let reset;
    button.addEventListener('click', async () => {
      const text = button.dataset.url || panel.textContent;
      if (window.NSFC_ANALYTICS) {
        window.NSFC_ANALYTICS.track('copy_config', button.dataset.url ? 'endpoint_url' : activeFormat);
      }
      try {
        await navigator.clipboard.writeText(text);
        if (!button.dataset.url && text !== panel.textContent) return;
        clearTimeout(reset);
        label.textContent = 'Copied';
        reset = setTimeout(() => {
          label.textContent = original;
        }, 1600);
      } catch {
        const dialog = document.querySelector('dialog');
        if (dialog) {
          const field = dialog.querySelector('textarea');
          field.value = text;
          dialog.showModal();
          field.focus();
          field.select();
        }
      }
    });
  }
})();
