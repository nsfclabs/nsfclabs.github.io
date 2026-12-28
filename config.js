const tabs = [...document.querySelectorAll('[role="tab"]')];
const panel = document.getElementById('cfg-code');
const copyConfig = document.getElementById('btn-copy-cfg');
const endpoints = [...document.querySelectorAll('.copy-url')];
const urls = endpoints.map(button => button.dataset.url);
const suiteUrl = urls[0] + urls.slice(1).map(url => ',' + new URL(url).searchParams.get('actors')).join('');
const configurations = {
  g3: ['nsfclabs-global-g3', urls[0]],
  fda: ['nsfclabs-us-fda', urls[1]],
  suite: ['nsfclabs-pharma-suite', suiteUrl]
};

function selectTab(tab) {
  for (const item of tabs) {
    item.setAttribute('aria-selected', item === tab);
    item.tabIndex = item === tab ? 0 : -1;
  }
  const [name, url] = configurations[tab.id];
  const json = JSON.stringify({
    mcpServers: { [name]: { url, headers: { Authorization: 'Bearer YOUR_APIFY_TOKEN' } } }
  }, null, 2);

  panel.setAttribute('aria-labelledby', tab.id);
  panel.replaceChildren();
  // Keep the raw JSON selectable. Line numbers are CSS counters.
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
  copyConfig.querySelector('span').textContent = 'Copy JSON';
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', event => {
    const target = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      Home: 0, End: tabs.length - 1
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    tabs[target].focus();
    selectTab(tabs[target]);
  });
});
selectTab(tabs[0]);

for (const button of [copyConfig, ...endpoints]) {
  const label = button.querySelector('span');
  const original = label.textContent;
  let reset;
  button.addEventListener('click', async () => {
    const text = button.dataset.url || panel.textContent;
    try {
      await navigator.clipboard.writeText(text);
      if (!button.dataset.url && text !== panel.textContent) return;
      clearTimeout(reset);
      label.textContent = 'Copied';
      reset = setTimeout(() => { label.textContent = original; }, 1600);
    } catch {
      const dialog = document.querySelector('dialog');
      const field = dialog.querySelector('textarea');
      field.value = text;
      dialog.showModal();
      field.focus();
      field.select();
    }
  });
}
