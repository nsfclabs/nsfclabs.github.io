import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import model from '../compare/model.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url),'utf8');
const data = JSON.parse(read('data/g3-index.json'));
const {drugs} = data;
const find = id => drugs.find(d => d.id === id);

test('every public record maps to the correct three markets and single-result example', () => {
  assert.equal(new Set(drugs.map(d => d.id)).size,571);
  for (const d of drugs) {
    const rows = model.timeline(d);
    for (const [name,key] of [['US','us'],['Canada','ca'],['EU','eu']]) {
      const row = rows.find(it => it.market === name);
      assert.equal(row.count,d[key+'Comp'] ?? null);
      assert.equal(row.date,d[key+'Loe'] ?? null);
    }
    const example = model.example(d);
    assert.match(example,/maxTotalChargeUsd=0\.04/);
    assert.match(example,/"maxResults":1/);
  }
  assert.match(model.evidence(find('ozempic'),find('mounjaro')),/316 days earlier/);
  assert.match(model.evidence(find('enbrel'),find('humira')),/0 for Enbrel and 10 for Humira/);
});
test('missing or invalid values stay unknown, even near leap days', () => {
  for (const n of [-1,1.5,Infinity,'1',null,undefined,Number.MAX_SAFE_INTEGER+1]) {
    const us = model.timeline({usLoe:'2025-02-29',usComp:n}).find(it => it.market === 'US');
    assert.deepEqual(us,{market:'US',date:null,count:null});
  }
  const leap = {usLoe:'2024-02-29'};
  assert.match(model.evidence(leap,{}),/gap unavailable/);
  assert.match(model.evidence(leap,leap),/same day/);
  assert.match(model.evidence({usLoe:'2024-03-01'},leap),/1 day later/);
});
test('shell quoting and token guard using a local curl stub only', () => {
  const brand = "D'Angelo $HOME";
  const script = 'curl() { printf "%s\\n" "$@"; }\n' + model.example({brand});
  const run = env => spawnSync('/bin/sh',['-c',script],{env,encoding:'utf8'});
  assert.notEqual(run({}).status,0);
  const result = run({APIFY_TOKEN:'mock'});
  assert.equal(result.status,0);
  assert.ok(result.stdout.split('\n').includes(JSON.stringify({query:brand,maxResults:1})));
});
test('shared links, swap, presets, clipboard and formats without contacting Apify',async () => {
  class Element {
    constructor(text,value) { this.textContent=text; this.value=value; this.children=[]; }
    replaceChildren(...children) {this.children=children;}
    append(el) {this.children.push(el);}
    setAttribute(name,value) {this[name]=value;}
  }
  const html = read('compare/index.html');
  const els = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m => [m[1],new Element()]));
  const buttons = key => [...html.matchAll(new RegExp('data-'+key+'="([^"]+)"','g'))].map(m => Object.assign(new Element(),{dataset:{[key]:m[1]}}));
  const presets = buttons('pair'), formats=buttons('format');
  const location = new URL('https://labs.nsfc.app/compare?a=humira&b=enbrel&utm_source=test');
  let copied,recorded;
  await vm.runInNewContext(read('compare/view.js'),{
    G3Compare:model, location, URL, URLSearchParams, Option:Element,
    history:{replaceState:(_,__,url)=>{recorded=url;}},
    navigator:{clipboard:{writeText:v=>{copied=v;}}},
    document:{getElementById:id=>els[id], createElement:()=>new Element(),querySelectorAll:s=>s==='[data-format]'?formats:presets},
    fetch:async url => {assert.equal(url,'/data/g3-index.json');return {ok:true,json:async()=>data};}
  });
  assert.equal(els.first.children.length,571);
  assert.equal(els.markets.children.length,3);
  assert.equal(els.first.value,'humira');
  await els.share.onclick();
  assert.equal(copied,'https://labs.nsfc.app/compare?a=humira&b=enbrel');
  els.first.value='enbrel'; els.first.onchange();
  assert.equal(els.second.value,'humira');
  assert.equal(recorded.searchParams.get('utm_source'),'test');
  for(const p of presets) {
    p.onclick();
    assert.equal(els.first.value+','+els.second.value,p.dataset.pair);
    assert.deepEqual(JSON.parse(els.code.textContent),{query:find(els.first.value).brand,maxResults:1});
  }
  els.product.value=els.second.value; els.product.onchange();
  for(const f of formats) {
    f.onclick(); await els.copy.onclick();
    assert.ok(copied.includes(find(els.second.value).brand));
    assert.ok(copied.includes('"maxResults":1'));
  }
});
