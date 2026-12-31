#!/usr/bin/env node
/**
 * Automated tests for Task 1: 571-drug index integrity, leakage protection,
 * search/filter/sort/pagination/timeline/URL state & XSS escaping.
 *
 * Run: node --test nsfclabs-site/scripts/test_drug_index.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import screener from '../drugs/screener.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INDEX_PATH = path.resolve(__dirname, '../data/g3-index.json');
const indexData = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));

const FORBIDDEN_DEEP_KEYS = [
  'usApplNo',
  'usSubstancePatentCliffDate',
  'usParagraphIVMaxAndas',
  'caPrimaryDin',
  'caLatestCspExpiry',
  'caDataProtectionEndDate',
  'caCompetitorCompanies',
  'euProductNumber',
  'euCompetitorNames',
  'medicarePartDSpendUsd',
  'medicarePartBSpendUsd',
  'medicareBeneficiaries',
  'medicarePartBAspPriceUsd',
  'iraNegotiatedMfp30DayUsd',
  'iraEstimatedMedicareRevenueAtRiskUsd',
  'scoreFactors',
  'trilateralSignals',
];

test('g3-index.json contains >=500 valid unique drugs with consistent meta totals', () => {
  assert.ok(indexData.meta, 'meta object missing');
  assert.ok(Array.isArray(indexData.drugs), 'drugs array missing');
  assert.ok(indexData.drugs.length >= 500, `expected >=500 drugs, got ${indexData.drugs.length}`);
  assert.equal(indexData.meta.totalDrugs, indexData.drugs.length);
  assert.equal(indexData.meta.fullDossierCount, 12);

  const ids = new Set();
  let spendSum = 0;
  let dualSum = 0;
  let iraSum = 0;
  let exUsSum = 0;
  let bioSum = 0;
  let dossierSum = 0;

  for (const d of indexData.drugs) {
    assert.ok(d.id && typeof d.id === 'string', 'every drug needs string id');
    assert.ok(!ids.has(d.id), `duplicate drug id: ${d.id}`);
    ids.add(d.id);
    assert.ok(d.brand && d.brand.trim().length > 0, `empty brand on ${d.id}`);
    assert.ok(d.ing && d.ing.trim().length > 0, `empty ingredient on ${d.id}`);
    assert.ok(Number.isFinite(d.spend) && d.spend >= 0, `invalid spend on ${d.id}`);
    assert.ok(Number.isFinite(d.score) && d.score >= 0 && d.score <= 100, `invalid score on ${d.id}`);
    spendSum += d.spend;
    if (d.dualCliff) dualSum++;
    if (d.iraStatus && d.iraStatus.startsWith('ipay_')) iraSum++;
    if (d.exUsOpen) exUsSum++;
    if (d.cat === 'biologic') bioSum++;
    if (d.slug) dossierSum++;
  }

  assert.equal(spendSum, indexData.meta.totalMedicareSpendUsd);
  assert.equal(dualSum, indexData.meta.dualCliffCount);
  assert.equal(iraSum, indexData.meta.iraSelectedCount);
  assert.equal(exUsSum, indexData.meta.exUsOpenCount);
  assert.equal(bioSum, indexData.meta.biologicsCount);
  assert.equal(dossierSum, 12);
});

test('public g3-index.json does NOT leak locked 74-field regulatory details', () => {
  for (const d of indexData.drugs) {
    for (const key of FORBIDDEN_DEEP_KEYS) {
      assert.equal(
        Object.prototype.hasOwnProperty.call(d, key),
        false,
        `Locked deep field "${key}" leaked into public g3-index.json on ${d.id}`
      );
    }
  }
});

test('search matches brand, generic ingredient, EU alt brand, sponsor, ATC, and multi-token queries', () => {
  const haystacks = new Map(indexData.drugs.map((d) => [d.id, screener.buildSearchHaystack(d)]));

  // Brand beyond the 12 featured dossiers
  const xarelto = screener.filterAndSort(indexData.drugs, { query: 'xarelto' }, haystacks);
  assert.ok(xarelto.some((d) => d.id === 'xarelto'), 'should find Xarelto');

  // EU alternate brand resolves US flagship drug
  const vyndaqel = screener.filterAndSort(indexData.drugs, { query: 'vyndaqel' }, haystacks);
  assert.ok(vyndaqel.some((d) => d.brand === 'Vyndamax'), 'searching EU brand Vyndaqel should find Vyndamax');

  // Active ingredient
  const sema = screener.filterAndSort(indexData.drugs, { query: 'semaglutide' }, haystacks);
  assert.ok(sema.some((d) => d.id === 'ozempic'), 'searching semaglutide should find Ozempic');

  // ATC code
  const atc = screener.filterAndSort(indexData.drugs, { query: 'L01FF02' }, haystacks);
  assert.ok(atc.some((d) => d.id === 'keytruda'), 'searching ATC L01FF02 should find Keytruda');

  // Multi-token query ("novo ipay" avoids substring "ira" inside liraglutide)
  const multi = screener.filterAndSort(indexData.drugs, { query: 'novo ipay' }, haystacks);
  assert.ok(multi.length >= 1 && multi.every((d) => d.iraStatus.startsWith('ipay_')));
  const novoSema = screener.filterAndSort(indexData.drugs, { query: 'novo semaglutide' }, haystacks);
  assert.ok(novoSema.some((d) => d.id === 'ozempic'));
});

test('filters, sorting, and pagination behave deterministically', () => {
  const haystacks = new Map(indexData.drugs.map((d) => [d.id, screener.buildSearchHaystack(d)]));

  const dual = screener.filterAndSort(indexData.drugs, { filter: 'dual' }, haystacks);
  assert.equal(dual.length, indexData.meta.dualCliffCount);
  assert.ok(dual.every((d) => d.dualCliff));

  const bySpread = screener.filterAndSort(indexData.drugs, { sort: 'spread_desc' }, haystacks);
  for (let i = 1; i < Math.min(30, bySpread.length); i++) {
    assert.ok(bySpread[i - 1].spreadY >= bySpread[i].spreadY, 'spread_desc must be monotonic');
  }

  const byBrand = screener.filterAndSort(indexData.drugs, { sort: 'brand_asc' }, haystacks);
  assert.ok(byBrand[0].brand.localeCompare(byBrand[byBrand.length - 1].brand) <= 0);

  const p1 = screener.paginate(indexData.drugs, 1, 25);
  assert.equal(p1.items.length, 25);
  assert.equal(p1.startNum, 1);
  assert.equal(p1.endNum, 25);
  assert.equal(p1.totalPages, Math.ceil(indexData.drugs.length / 25));

  const pOverflow = screener.paginate(indexData.drugs, 999, 25);
  assert.equal(pOverflow.page, p1.totalPages);

  const pEmpty = screener.paginate([], 1, 25);
  assert.equal(pEmpty.startNum, 0);
  assert.equal(pEmpty.endNum, 0);
  assert.equal(pEmpty.totalPages, 1);
});

test('URL state parser sanitizes invalid params and preserves valid q/filter/sort/drug', () => {
  const parsed = screener.parseUrlState('?q=Darzalex&filter=dual&sort=spread_desc&drug=darzalex');
  assert.deepEqual(parsed, { query: 'Darzalex', filter: 'dual', sort: 'spread_desc', drugId: 'darzalex' });

  const bad = screener.parseUrlState('?filter=hacked&sort=bogus');
  assert.equal(bad.filter, 'all');
  assert.equal(bad.sort, 'spend_desc');
});

test('drawer HTML renderer escapes untrusted strings against XSS and formats prompt cleanly', () => {
  const evilDrug = {
    id: 'evil',
    brand: '<img src=x onerror=alert(1)>',
    alt: ['<script>bad()</script>'],
    ing: 'Test & "Ingredient"',
    sponsor: 'Pharma <Corp>',
    atc: 'A01',
    cat: 'small_molecule',
    dosage: 'oral',
    usLoe: '2035-01-01',
    caLoe: '2029-06-01',
    euLoe: '2027-03-01',
    spreadY: 7.8,
    earliestMkt: 'EU',
    usComp: 0,
    caComp: 1,
    euComp: 2,
    usMonopoly: true,
    exUsOpen: true,
    spend: 1250000000,
    iraStatus: 'ipay_2027',
    iraDisc: 55,
    iraYr: 2027,
    dualCliff: true,
    p4: true,
    shortage: false,
    orphan: false,
    score: 82,
    slug: null,
  };
  const html = screener.renderDrawerHtml(evilDrug, indexData.meta);
  assert.equal(html.includes('<img src=x'), false, 'raw HTML tag must be escaped');
  assert.equal(html.includes('<script>'), false, 'raw script tag must be escaped');
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('Included in Full 74-Field Dossier'));
  assert.ok(html.includes('$1.25B'));

  const ozempic = indexData.drugs.find((d) => d.id === 'ozempic');
  const ozHtml = screener.renderDrawerHtml(ozempic, indexData.meta);
  assert.ok(ozHtml.includes('/drugs/ozempic'), 'featured drug should link to full free dossier');

  const prompt = screener.buildDrugPrompt(ozempic);
  assert.ok(prompt.includes('Ozempic') && prompt.includes('Semaglutide'));
});
