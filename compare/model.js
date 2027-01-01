(() => {
  'use strict';
  const DAY = 86400000;
  const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
  const ENDPOINT = 'https://api.apify.com/v2/actors/nsfclabs~global-g3-matrix/run-sync-get-dataset-items?maxTotalChargeUsd=0.04';

  const parseIso = (v) => {
    if (typeof v !== 'string') return null;
    const m = ISO.exec(v);
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    const ms = Date.UTC(y, mo - 1, d);
    const dt = new Date(ms);
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? ms : null;
  };

  const label = (d, fb) => {
    for (const v of [d && d.brand, d && d.ing, d && d.id]) {
      if (v !== null && v !== undefined && String(v).trim()) return String(v).trim();
    }
    return fb;
  };

  const shQuote = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";

  const timeline = (d) => {
    const s = d || {};
    const rows = [
      ['US', s.usLoe, s.usComp],
      ['Canada', s.caLoe, s.caComp],
      ['EU', s.euLoe, s.euComp]
    ].map(([market, rawDate, rawCount], idx) => {
      const ts = parseIso(rawDate);
      return { market, date: ts === null ? null : rawDate, count: countOrNull(rawCount), ts, idx };
    });
    rows.sort((a, b) => (a.ts === null) - (b.ts === null) || (a.ts - b.ts) || (a.idx - b.idx));
    return rows.map(({ market, date, count }) => ({ market, date, count }));
  };

  const countOrNull = (v) => (Number.isSafeInteger(v) && v >= 0 ? v + 0 : null);
  const compText = (a, b) => {
    const ca = countOrNull(a?.usComp), cb = countOrNull(b?.usComp);
    return `US competitor matches are ${ca ?? "unavailable"} for ${label(a, "A")} and ${cb ?? "unavailable"} for ${label(b, "B")}.`;
  };
  const evidence = (a, b) => {
    const la = label(a, "A"), lb = label(b, "B");
    const ta = parseIso(a?.usLoe), tb = parseIso(b?.usLoe);
    const da = Number.isFinite(ta) ? new Date(ta).toISOString().slice(0, 10) : "unavailable";
    const db = Number.isFinite(tb) ? new Date(tb).toISOString().slice(0, 10) : "unavailable";
    let gap = "gap unavailable due to missing dates";
    if (Number.isFinite(ta) && Number.isFinite(tb)) {
      const diff = Math.round((ta - tb) / DAY), days = Math.abs(diff);
      gap = diff === 0 ? "same day, 0 days apart" : `${la} is ${days} ${days === 1 ? "day" : "days"} ${diff < 0 ? "earlier" : "later"} than ${lb}`;
    } else if (Number.isFinite(ta) || Number.isFinite(tb)) {
      gap = `gap unavailable due to missing date for ${Number.isFinite(ta) ? lb : la}`;
    }
    return `Modeled US dates are ${da} for ${la} and ${db} for ${lb} (${gap}). ${compText(a, b)}`;
  };

  const example = (d) => {
    const q = label(d, '');
    if (!q) throw new Error('A non-empty brand, ing, or id is required.');
    const body = JSON.stringify({ query: q, maxResults: 1 });
    return [
      ': "${APIFY_TOKEN:?APIFY_TOKEN must be set and non-empty}"',
      'curl -fsS -X POST \\',
      '  --max-time 315 \\',
      '  --retry 0 \\',
      '  -H "Authorization: Bearer ${APIFY_TOKEN}" \\',
      "  -H 'Content-Type: application/json' \\",
      `  -d ${shQuote(body)} \\`,
      `  ${shQuote(ENDPOINT)}`
    ].join('\n');
  };

  const api = Object.freeze({ timeline, evidence, example });
  globalThis.G3Compare = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})();
