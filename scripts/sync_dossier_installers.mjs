#!/usr/bin/env node
/**
 * Syncs the 1-Click MCP Installer & Dynamic Drug Prompt Sandbox onto all
 * individual drug dossier pages under `nsfclabs-site/drugs/<slug>/index.html`.
 * Idempotent and deterministic.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const INDEX_DATA = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'data', 'g3-index.json'), 'utf8'));

function escAttr(v) {
  return String(v || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escText(v) {
  return String(v || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const featured = INDEX_DATA.drugs.filter((d) => Boolean(d.slug));
let updated = 0;

for (const drug of featured) {
  const filePath = path.join(SITE_DIR, 'drugs', drug.slug, 'index.html');
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing dossier page: ${filePath}`);
  }
  let html = fs.readFileSync(filePath, 'utf8');

  // 1. Ensure /analytics.js and /mcp-install.js script tags are loaded in <head>
  if (!html.includes('/analytics.js')) {
    html = html.replace(
      '<script defer src="/site.js"></script>',
      '<script defer src="/analytics.js"></script>\n  <script defer src="/site.js"></script>'
    );
  }
  if (!html.includes('/mcp-install.js')) {
    html = html.replace(
      '<script defer src="/site.js"></script>',
      '<script defer src="/site.js"></script>\n  <script defer src="/mcp-install.js"></script>'
    );
  }

  // 2. Replace the bottom CTA band cleanly with our editorial 1-Click Install + Drug Prompt Sandbox
  const ctaStart = html.indexOf('<section class="drug-cta-band');
  if (ctaStart === -1) {
    throw new Error(`Could not locate .drug-cta-band in ${filePath}`);
  }
  const ctaEnd = html.indexOf('</section>', ctaStart);
  if (ctaEnd === -1) {
    throw new Error(`Unclosed .drug-cta-band in ${filePath}`);
  }

  const newCta = `<section class="drug-cta-band drug-cta-sandbox" aria-labelledby="mcp-sandbox-heading">
        <div class="cta-sandbox-top">
          <div>
            <h2 id="mcp-sandbox-heading">Query ${escText(drug.brand)} live via MCP</h2>
            <p>Connect the 13-database Global G3 MCP server to Cursor, VS Code, or Claude Desktop in one click, then paste the ${escText(drug.brand)} prompt below ($0.008/dossier; Apify&#39;s free monthly credits cover test runs).</p>
          </div>
          <a class="btn secondary-light" href="/drugs">Screen all 571 drugs</a>
        </div>
        <div data-mcp-sandbox data-brand="${escAttr(drug.brand)}" data-ing="${escAttr(drug.ing)}" data-server="g3"></div>
      </section>`;

  html = html.slice(0, ctaStart) + newCta + html.slice(ctaEnd + '</section>'.length);
  fs.writeFileSync(filePath, html, 'utf8');
  updated++;
}

console.log(`Synced 1-Click MCP installer + Prompt Sandbox across ${updated} drug dossier pages.`);
