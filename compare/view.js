(async () => {
  'use strict';
  const $ = id => document.getElementById(id);
  const node = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  const presets = document.querySelectorAll('[data-pair]');
  const formats = document.querySelectorAll('[data-format]');
  let format = 'json';
  try {
    const {timeline, evidence, example} = globalThis.G3Compare;
    const response = await fetch('/data/g3-index.json');
    if (!response.ok) throw Error('Snapshot unavailable');
    const {drugs} = await response.json();
    const byId = new Map(drugs.map(d => [d.id, d]));
    const counts = new Map();
    drugs.forEach(d => counts.set(d.brand, (counts.get(d.brand) || 0) + 1));
    const title = d => counts.get(d.brand) > 1 ? d.brand + ' (' + d.id + ')' : d.brand;
    const option = d => new Option(title(d), d.id);
    const sorted = drugs.slice().sort((a, b) => title(a).localeCompare(title(b)));
    for (const id of ['first','second']) {
      $(id).replaceChildren(...sorted.map(option));
      $(id).disabled = false;
    }
    function snippet() {
      const d = byId.get($('product').value);
      const body = JSON.stringify({query: d.brand, maxResults: 1});
      const outputs = {
        json: [body, 'JSON', 'Paste into the Global G3 input editor on Apify.'],
        mcp: ['Use nsfclabs/global-g3-matrix with ' + body + '. Ask before running. Report the returned brand, dosage form and modeled dates by market. Flag an ambiguous match. Do not retry automatically.', 'MCP prompt', 'Connect the Global G3 tool first, then paste this in your MCP client.'],
        curl: [example(d), 'cURL', 'Set APIFY_TOKEN privately in your shell. Running this command sends a paid request with a $0.04 cap.']
      };
      const [code, name, hint] = outputs[format];
      $('code').textContent = code;
      $('copy').textContent = 'Copy ' + name;
      $('instruction').textContent = hint + ' A brand search returns the first match. Verify the formulation.';
      formats.forEach(el => el.setAttribute('aria-pressed', String(el.dataset.format === format)));
      $('status').textContent = '';
    }
    let pair, share;
    function show(x,y,changed) {
      if (!byId.has(x)) x = 'ozempic';
      if (!byId.has(y)) y = x === 'mounjaro' ? 'ozempic' : 'mounjaro';
      if (x === y) {
        if (changed === 'second') x = pair[1];
        else y = pair?.[0] && changed === 'first' ? pair[0] : (x === 'ozempic' ? 'mounjaro' : 'ozempic');
      }
      pair = [x,y];
      const data = pair.map(id => byId.get(id));
      data.forEach((d,i) => {
        const id = i ? 'second' : 'first';
        $(id).value = d.id;
        $(id + '-ing').textContent = [d.ing,d.dosage].filter(Boolean).join(' · ');
        $(i ? 'col-b' : 'col-a').textContent = title(d);
      });
      const rows = data.map(timeline);
      $('markets').replaceChildren(...[['US','United States'],['Canada','Canada'],['EU','EU regulatory']].map(([market,name]) => {
        const row = node('tr','');
        const th = node('th',name);
        th.scope = 'row';
        row.append(th);
        const cells = rows.map(list => list.find(item => item.market === market));
        cells.forEach(({date,count},i) => {
          const td = node('td',date ?? 'Unknown');
          td.append(node('small',count === null ? 'Count unknown' : count + (count === 1 ? ' match' : ' matches')));
          if (date && cells[1-i].date && date < cells[1-i].date) td.className = 'earlier';
          row.append(td);
        });
        return row;
      }));
      $('difference').textContent = evidence(...data.map(d => ({...d,brand:title(d)})));
      $('product').replaceChildren(...data.map(option));
      $('product').value = changed === 'second' ? y : x;
      presets.forEach(el => el.setAttribute('aria-pressed', String(el.dataset.pair === pair.join(','))));
      snippet();
      const url = new URL(location.href);
      url.searchParams.set('a',x);
      url.searchParams.set('b',y);
      share = location.origin + '/compare?' + new URLSearchParams({a:x,b:y});
      if (changed) history.replaceState(null,'',url);
    }
    const params = new URLSearchParams(location.search);
    show(params.get('a'),params.get('b'));
    for (const id of ['first','second']) $(id).onchange = () => show($('first').value,$('second').value,id);
    presets.forEach(el => el.onclick = () => show(...el.dataset.pair.split(','),'preset'));
    formats.forEach(el => el.onclick = () => { format = el.dataset.format; snippet(); });
    $('product').onchange = snippet;
    async function copy(value,kind) {
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        const input = node('textarea',value);
        input.readOnly = true;
        $('status').replaceChildren('Select and copy manually ',input);
        input.select();
        return;
      }
      $('status').textContent = kind === 'link' ? 'Comparison link copied.' : 'Copied. No run started.';
      globalThis.NSFC_ANALYTICS?.track(kind === 'mcp' ? 'copy_prompt' : 'copy_config', 'compare_' + kind);
    }
    $('share').onclick = () => copy(share,'link');
    $('copy').onclick = () => copy($('code').textContent,format);
    $('share').hidden = $('panel').hidden = false;
  } catch {
    presets.forEach(el => el.disabled = true);
    $('status').textContent = 'Could not load the interactive snapshot. Reload the page or visit the drug screener.';
  }
})();
