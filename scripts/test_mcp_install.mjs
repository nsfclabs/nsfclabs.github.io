#!/usr/bin/env node
/**
 * Automated unit tests for Task 2: Cursor & VS Code MCP deeplink encoding/decoding,
 * OAuth/Bearer/stdio config snippets, dynamic drug prompt presets, and XSS escaping.
 *
 * Run: node --test nsfclabs-site/scripts/test_mcp_install.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mcp from '../mcp-install.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');

test('Cursor deeplinks strictly follow cursor://anysphere.cursor-deeplink/mcp/install base64 spec for all 6 server configs', () => {
  for (const key of Object.keys(mcp.SERVERS)) {
    const srv = mcp.SERVERS[key];
    const link = mcp.buildCursorDeeplink(key);
    assert.ok(
      link.startsWith('cursor://anysphere.cursor-deeplink/mcp/install?'),
      `unexpected Cursor scheme for ${key}: ${link}`
    );

    const parsed = new URL(link);
    assert.equal(parsed.searchParams.get('name'), srv.name);
    const b64 = parsed.searchParams.get('config');
    assert.ok(b64 && b64.length > 10, `missing base64 config for ${key}`);

    const decoded = JSON.parse(mcp.fromBase64(b64));
    assert.deepEqual(decoded, { url: srv.url });
  }
});

test('VS Code deeplinks strictly follow vscode:mcp/install URL-encoded JSON spec with name, type=http, and url', () => {
  for (const key of Object.keys(mcp.SERVERS)) {
    const srv = mcp.SERVERS[key];
    const link = mcp.buildVscodeDeeplink(key);
    assert.ok(link.startsWith('vscode:mcp/install?'), `unexpected VS Code scheme for ${key}: ${link}`);

    const rawQuery = link.slice('vscode:mcp/install?'.length);
    const decoded = JSON.parse(decodeURIComponent(rawQuery));
    assert.deepEqual(decoded, {
      name: srv.name,
      type: 'http',
      url: srv.url,
    });
  }
});

test('buildConfigJson generates valid JSON for bearer, oauth, and Claude Desktop npx stdio formats', () => {
  const bearer = JSON.parse(mcp.buildConfigJson('g3', 'bearer'));
  assert.equal(bearer.mcpServers['nsfclabs-global-g3'].url, mcp.SERVERS.g3.url);
  assert.equal(bearer.mcpServers['nsfclabs-global-g3'].headers.Authorization, 'Bearer YOUR_APIFY_TOKEN');

  const oauth = JSON.parse(mcp.buildConfigJson('fda', 'oauth'));
  assert.deepEqual(oauth, {
    mcpServers: {
      'nsfclabs-us-fda': { url: mcp.SERVERS.fda.url },
    },
  });

  const stdio = JSON.parse(mcp.buildConfigJson('suite', 'stdio'));
  const entry = stdio.mcpServers['nsfclabs-pharma-suite'];
  assert.equal(entry.command, 'npx');
  assert.deepEqual(entry.args, ['-y', 'github:nsfclabs/pharma-mcp', '--server', 'all']);
  assert.equal(entry.env.APIFY_TOKEN, 'YOUR_APIFY_TOKEN');
});

test('dynamic drug prompt generator adapts cleanly to full, arbitrage, and ira styles', () => {
  const drug = { brand: 'Xarelto', ing: 'Rivaroxaban' };

  const full = mcp.buildDrugPrompt(drug, 'full');
  assert.ok(full.includes('Xarelto') && full.includes('Rivaroxaban') && full.includes('Paragraph IV'));

  const arb = mcp.buildDrugPrompt(drug, 'arbitrage');
  assert.ok(arb.includes('Xarelto (Rivaroxaban)') && arb.includes('s.116(4)') && arb.includes('Health Canada'));

  const ira = mcp.buildDrugPrompt(drug, 'ira');
  assert.ok(ira.includes('Xarelto (Rivaroxaban)') && ira.includes('CMS Medicare') && ira.includes('MFP'));
});

test('renderPromptSandboxHtml includes valid Cursor + VS Code deeplinks and escapes untrusted brand strings', () => {
  const html = mcp.renderPromptSandboxHtml({
    brand: '<script>evil()</script>',
    ing: 'Drug & Co',
  });
  assert.equal(html.includes('<script>evil()</script>'), false);
  assert.ok(html.includes('&lt;script&gt;evil()&lt;/script&gt;'));
  assert.ok(html.includes('cursor://anysphere.cursor-deeplink/mcp/install?'));
  assert.ok(html.includes('vscode:mcp/install?'));
  assert.ok(html.includes('Copy prompt'));
});

test('all 12 drug dossier pages, /drugs, and / wire mcp-install.js and valid deeplinks', () => {
  const indexData = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'data', 'g3-index.json'), 'utf8'));
  const featured = indexData.drugs.filter((d) => Boolean(d.slug));
  assert.equal(featured.length, 12);

  for (const d of featured) {
    const html = fs.readFileSync(path.join(SITE_DIR, 'drugs', d.slug, 'index.html'), 'utf8');
    assert.ok(html.includes('/mcp-install.js'), `missing /mcp-install.js on /drugs/${d.slug}`);
    assert.ok(html.includes('data-mcp-sandbox'), `missing data-mcp-sandbox on /drugs/${d.slug}`);
    assert.ok(html.includes(`data-brand="${d.brand}"`), `wrong data-brand on /drugs/${d.slug}`);
  }

  const homeHtml = fs.readFileSync(path.join(SITE_DIR, 'index.html'), 'utf8');
  assert.ok(homeHtml.includes('/mcp-install.js'));
  assert.ok(homeHtml.includes('id="btn-install-cursor"'));
  assert.ok(homeHtml.includes('id="btn-install-vscode"'));
  assert.ok(homeHtml.includes('data-format="stdio"'));

  const drugsHtml = fs.readFileSync(path.join(SITE_DIR, 'drugs', 'index.html'), 'utf8');
  assert.ok(drugsHtml.includes('/mcp-install.js'));
  assert.ok(drugsHtml.includes('data-mcp-sandbox'));
});
