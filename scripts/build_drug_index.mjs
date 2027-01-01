#!/usr/bin/env node
/**
 * Builds the public zero-login drug screener index (`nsfclabs-site/data/g3-index.json`)
 * and private full snapshot (`../data/g3_full_snapshot.json`) directly from
 * the 13-database Global G3 Pharma Patent Cliff & IRA Matrix engine.
 *
 * Usage: node nsfclabs-site/scripts/build_drug_index.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runGlobalG3MatrixQuery } from '../../actors/global-g3-pharma-patent-cliff-matrix/src/matrix.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const BUSINESS_DIR = path.resolve(SITE_DIR, '..');
const PUBLIC_OUT = path.join(SITE_DIR, 'data', 'g3-index.json');
const PRIVATE_OUT = path.join(BUSINESS_DIR, 'data', 'g3_full_snapshot.json');

const FULL_DOSSIER_SLUGS = {
  eliquis: { slug: 'eliquis', display: 'Eliquis' },
  ozempic: { slug: 'ozempic', display: 'Ozempic' },
  jardiance: { slug: 'jardiance', display: 'Jardiance' },
  mounjaro: { slug: 'mounjaro', display: 'Mounjaro' },
  keytruda: { slug: 'keytruda', display: 'Keytruda' },
  biktarvy: { slug: 'biktarvy', display: 'Biktarvy' },
  xtandi: { slug: 'xtandi', display: 'Xtandi' },
  stelara: { slug: 'stelara', display: 'Stelara' },
  skyrizi: { slug: 'skyrizi', display: 'Skyrizi' },
  dupixent: { slug: 'dupixent', display: 'Dupixent' },
  eylea: { slug: 'eylea', display: 'Eylea' },
  ibrance: { slug: 'ibrance', display: 'Ibrance' },
};

const UPPER_TOKENS = new Set([
  'HIV', 'IV', 'IM', 'SC', 'XR', 'XL', 'ER', 'SR', 'CR', 'DR', 'IR', 'LA', 'HD',
  'HFA', 'MD', 'OD', 'ODT', 'DT', 'F', 'B12', 'D3', 'K2', 'II', 'III', 'IV',
  'HCL', 'MR', 'PR', 'TR', 'US', 'EU', 'CA', 'M', 'A', 'B', 'C', 'D',
]);

const LOWER_WORDS = new Set(['and', 'of', 'with', 'in', 'for', 'to', 'the', 'or', 'on', 'by']);

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function formatBrand(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const key = s.toLowerCase();
  if (FULL_DOSSIER_SLUGS[key]) return FULL_DOSSIER_SLUGS[key].display;
  // Preserve already mixed-case brands (e.g., "Repatha", "Eylea HD", "Darzalex Faspro")
  if (s !== s.toUpperCase() && s !== s.toLowerCase()) {
    return s.replace(/\s+/g, ' ');
  }
  return s
    .split(/\s+/)
    .map((word, idx) =>
      word
        .split('-')
        .map((part, pIdx) => {
          const clean = part.replace(/[^A-Za-z0-9]/g, '');
          if (!clean) return part;
          if (UPPER_TOKENS.has(clean.toUpperCase()) && clean.length <= 4) {
            return part.toUpperCase();
          }
          if (idx > 0 && pIdx === 0 && LOWER_WORDS.has(clean.toLowerCase())) {
            return part.toLowerCase();
          }
          return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
        })
        .join('-')
    )
    .join(' ');
}

export function formatIngredient(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s
    .split(/\s*;\s*/)
    .map((part) =>
      part
        .trim()
        .split(/\s+/)
        .map((w, i) => {
          if (w.length <= 3 && i > 0 && LOWER_WORDS.has(w.toLowerCase())) return w.toLowerCase();
          return w
            .split('-')
            .map((seg, si) => {
              if (!seg) return seg;
              // Preserve biologic 4-letter suffixes like -rzaa, -bwwd
              if (si > 0 && seg.length === 4 && /^[a-z]+$/i.test(seg)) return seg.toLowerCase();
              return seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase();
            })
            .join('-');
        })
        .join(' ')
    )
    .join(' / ');
}

export function formatSponsor(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s !== s.toUpperCase()) return s.replace(/\s+/g, ' ');
  const corpSuffixes = new Set(['INC', 'INC.', 'LLC', 'LTD', 'LTD.', 'LP', 'PLC', 'AG', 'SA', 'GMBH', 'USA', 'US', 'CO', 'CO.']);
  return s
    .split(/\s+/)
    .map((w) => {
      const bare = w.replace(/[,.]/g, '');
      if (bare === 'USA' || bare === 'US' || bare === 'LLC' || bare === 'LP' || bare === 'AG' || bare === 'SA') return w.toUpperCase();
      if (bare === 'GMBH') return w.replace(/gmbh/i, 'GmbH');
      if (corpSuffixes.has(bare)) return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      if (w.length <= 3 && /^[A-Z]+$/.test(bare) && !LOWER_WORDS.has(bare.toLowerCase())) return w;
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(' ');
}

export function mapIraStatus(item) {
  const status = String(item.iraSelectionStatus || '').toUpperCase();
  const ipay = Number(item.iraSelectedIpayYear) || null;
  if (status.includes('SELECTED') || ipay === 2026 || ipay === 2027 || ipay === 2028) {
    if (ipay === 2026) return 'ipay_2026';
    if (ipay === 2027) return 'ipay_2027';
    if (ipay === 2028) return 'ipay_2028';
    return 'ipay_selected';
  }
  if (item.iraNegotiationEligible) return 'eligible';
  return 'none';
}

export function mapCategory(item) {
  const c = String(item.drugCategory || '').toLowerCase();
  const t = String(item.usApplType || '').toUpperCase();
  if (c.includes('bio') || t === 'BLA') return 'biologic';
  return 'small_molecule';
}

export function buildPublicRecord(item, usedIds) {
  const brand = formatBrand(item.brandName || item.euBrandName || item.caBrandName);
  const rawBrandKey = String(item.brandName || '').trim().toLowerCase();
  const dossierMatch = FULL_DOSSIER_SLUGS[rawBrandKey] || null;

  const altSet = new Set();
  for (const candidate of [item.caBrandName, item.euBrandName]) {
    const cleaned = String(candidate || '').replace(/\s*\(previously[^)]*\)/gi, '').trim();
    const formatted = formatBrand(cleaned);
    if (formatted && formatted.toLowerCase() !== brand.toLowerCase()) {
      altSet.add(formatted);
    }
  }

  let baseId = dossierMatch ? dossierMatch.slug : slugify(brand || item.activeIngredient || 'drug');
  if (!baseId) baseId = 'drug';
  let id = baseId;
  if (usedIds.has(id)) {
    const dosagePart = slugify(item.dosageFamily || item.usApplType || '');
    id = dosagePart ? `${baseId}-${dosagePart}` : `${baseId}-2`;
    let n = 2;
    while (usedIds.has(id)) {
      id = `${baseId}-${n++}`;
    }
  }
  usedIds.add(id);

  // Only assign the full free dossier slug to the primary blockbuster match (highest spend)
  let slug = null;
  if (dossierMatch && !usedIds.has(`__slug:${dossierMatch.slug}`)) {
    slug = dossierMatch.slug;
    usedIds.add(`__slug:${dossierMatch.slug}`);
  }

  const usComp = Number.isFinite(Number(item.usActiveCompetitors)) ? Number(item.usActiveCompetitors) : 0;
  const caComp = Number.isFinite(Number(item.caActiveCompetitors)) ? Number(item.caActiveCompetitors) : 0;
  const euComp = Number.isFinite(Number(item.euCentralizedCompetitors)) ? Number(item.euCentralizedCompetitors) : 0;
  const usMonopoly = Boolean(item.usSoleSourceMonopoly);
  const exUsOpen = usMonopoly && (caComp > 0 || euComp > 0);
  const spend = Number.isFinite(Number(item.medicareTotalSpendUsd)) ? Math.round(Number(item.medicareTotalSpendUsd)) : 0;
  const spreadY = Number.isFinite(Number(item.globalLoeSpreadYears))
    ? Math.round(Number(item.globalLoeSpreadYears) * 10) / 10
    : 0;
  const iraStatus = item.iraSelectionStatus?.startsWith('EXCLUDED_IPAY_') ? 'excluded' : mapIraStatus(item);
  const iraDisc = item.iraNegotiatedDiscountPct != null && Number.isFinite(Number(item.iraNegotiatedDiscountPct))
    ? Math.round(Number(item.iraNegotiatedDiscountPct))
    : null;
  const iraYr = Number(item.iraSelectedIpayYear) || Number(item.iraEligibleYear) || null;
  const score = Number.isFinite(Number(item.trilateralArbitrageScore))
    ? Math.round(Number(item.trilateralArbitrageScore))
    : 0;

  return {
    id,
    brand,
    ...(altSet.size ? { alt: [...altSet] } : {}),
    ing: formatIngredient(item.activeIngredient),
    sponsor: formatSponsor(item.usSponsor || item.euMah || item.caSponsor),
    atc: item.euAtcCode ? String(item.euAtcCode).toUpperCase() : '',
    cat: mapCategory(item),
    dosage: item.dosageFamily
      ? String(item.dosageFamily)
          .replace(/_/g, ' ')
          .toLowerCase()
          .replace(/\b\w/g, (c) => c.toUpperCase())
      : '',
    usLoe: item.usTrueLoeDate || null,
    caLoe: item.caTrueLoeDate || null,
    euLoe: item.euStatutoryExclusivityEndDate || null,
    spreadY,
    earliestMkt: item.earliestGlobalLoeMarket || null,
    usComp,
    caComp,
    euComp,
    usMonopoly,
    exUsOpen,
    spend,
    iraStatus,
    iraDisc,
    iraYr,
    dualCliff: Boolean(item.dualCliffIraBeforeLoe),
    p4: Boolean(item.usParagraphIV),
    shortage: Boolean(item.usExactFormShortage || item.euActiveShortage),
    orphan: Boolean(item.euOrphanMedicine),
    score,
    slug,
  };
}

async function main() {
  console.log('Running live 13-database Global G3 Matrix query...');
  const started = Date.now();
  const res = await runGlobalG3MatrixQuery({
    query: '',
    includeMedicareValuation: true,
    maxResults: 1000,
    sortBy: 'highest_medicare_spend',
  });

  const items = Array.isArray(res.items) ? res.items : [];
  if (items.length < 400) {
    throw new Error(`Expected >=400 trilateral drugs from live 13-DB query, got ${items.length}`);
  }

  // Sort deterministically: highest Medicare spend, then highest arbitrage score, then brand A-Z
  const sorted = [...items].sort((a, b) => {
    const spDiff = (Number(b.medicareTotalSpendUsd) || 0) - (Number(a.medicareTotalSpendUsd) || 0);
    if (spDiff !== 0) return spDiff;
    const scDiff = (Number(b.trilateralArbitrageScore) || 0) - (Number(a.trilateralArbitrageScore) || 0);
    if (scDiff !== 0) return scDiff;
    return String(a.brandName || '').localeCompare(String(b.brandName || ''));
  });

  const usedIds = new Set();
  const drugs = sorted.map((it) => buildPublicRecord(it, usedIds));

  const totalSpend = drugs.reduce((acc, d) => acc + d.spend, 0);
  const dualCliffCount = drugs.filter((d) => d.dualCliff).length;
  const iraSelectedCount = drugs.filter((d) => d.iraStatus.startsWith('ipay_')).length;
  const exUsOpenCount = drugs.filter((d) => d.exUsOpen).length;
  const biologicsCount = drugs.filter((d) => d.cat === 'biologic').length;
  const fullDossierCount = drugs.filter((d) => Boolean(d.slug)).length;

  const publicPayload = {
    meta: {
      fetchedAt: res.meta?.fetchedAt || new Date().toISOString().slice(0, 10),
      sourcesCount: 13,
      totalDrugs: drugs.length,
      totalMedicareSpendUsd: totalSpend,
      dualCliffCount,
      iraSelectedCount,
      exUsOpenCount,
      biologicsCount,
      smallMoleculeCount: drugs.length - biologicsCount,
      fullDossierCount,
      lockedFieldsSummary: [
        'US FDA NDA/BLA application numbers, Orange Book compound vs. peripheral patent cliff split, Paragraph IV ANDA counts',
        'Health Canada DIN, Certificate of Supplementary Protection (+2yr) expiry & Patent Act s.116(4) lapse status, named marketed generics',
        'EU EMA product number, named centralized biosimilars/generics & statutory exclusivity basis',
        'CMS Part D vs. Part B spend split, beneficiary counts, YoY growth, 30-day negotiated MFP dollar amount where available',
      ],
    },
    drugs,
  };

  await fs.mkdir(path.dirname(PUBLIC_OUT), { recursive: true });
  await fs.mkdir(path.dirname(PRIVATE_OUT), { recursive: true });

  await fs.writeFile(PUBLIC_OUT, JSON.stringify(publicPayload), 'utf8');
  await fs.writeFile(
    PRIVATE_OUT,
    JSON.stringify({ meta: res.meta, total: sorted.length, items: sorted }, null, 2),
    'utf8'
  );

  const pubBytes = (await fs.stat(PUBLIC_OUT)).size;
  const privBytes = (await fs.stat(PRIVATE_OUT)).size;
  console.log(
    `Done in ${Date.now() - started}ms: ${drugs.length} drugs (${fullDossierCount} full dossiers, ` +
      `${dualCliffCount} dual-cliff, ${iraSelectedCount} IRA selected, ${exUsOpenCount} ex-US open, ` +
      `${biologicsCount} biologics, $${(totalSpend / 1e9).toFixed(1)}B CMS spend).`
  );
  console.log(`  Public index : ${PUBLIC_OUT} (${(pubBytes / 1024).toFixed(1)} KB)`);
  console.log(`  Private full : ${PRIVATE_OUT} (${(privBytes / 1024).toFixed(1)} KB)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('build_drug_index failed:', err);
    process.exit(1);
  });
}
