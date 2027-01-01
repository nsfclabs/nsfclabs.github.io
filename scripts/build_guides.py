"""Generate short comparisons from the public snapshot only."""
import json, re
from pathlib import Path
from html import escape
from urllib.parse import quote

root = Path(__file__).resolve().parents[1]
public = json.loads((root/'data/g3-index.json').read_text())
records = {d['id']:d for d in public['drugs']}
notes = {
'tradjenta': 'Why are there two Medicare prices?|The 30-day price moves from $78 in 2027 to $81 in 2028. CMS also changed the comparison from 2024 list price to 2025 Medicare gross spending per 30-day supply. Keep both events under one drug when summing spending.',
'xarelto':'Do the US matches contradict the late date?|The US record has multiple competitor matches alongside a later modeled expiry. Check formulation and patent scope for each application before treating that date as the first chance for competition.',
'enbrel':'What can the Canadian and EU matches establish?|Both markets have competitor matches, while this US snapshot has none. The early US regulatory date does not cover every patent affecting a biologic. Review the Purple Book alongside separate patent evidence.',
'humira':'Which market has more matched products?|The US and EU each show ten matches in this snapshot. Canada shows four. Count products separately from manufacturers and check the precise strength before comparing availability.',
'trulicity':'How does the US date relate to Medicare pricing?|The US model date falls before the 2028 Medicare price year. Canada has a much later date. Check actual competition and current CMS status independently before using this sequence.',
'trelegy-ellipta':'Which 2027 milestone comes first?|The Medicare price year starts in January. The EU regulatory model reaches its endpoint in November. Verify the full combination and inhaler before pairing any competing product.',
'farxiga':'Why check individual US patent claims?|The US model extends into 2041 despite matches in all three markets. Check substance and later product patents separately, then verify the route and the approved indication.',
'revlimid':'How should the EU date be interpreted?|The EU regulatory period ends well before the Canadian and US dates. Each region has competitor matches. Use authorization records to check which product and form each match represents.',
'januvia':'Do the US and Canadian counts line up?|Both sides show 15 matches. Equal counts do not establish a one-to-one correspondence. Compare application numbers with Canadian DINs and check strengths before combining rows.',
'prolia':'Why is the EMA count so high?|The centralized EU search returns more matches than either North American market. Check individual denosumab presentations and indications before counting distinct competing products.',
'vyndamax':'How should a missing Canadian date be handled?|Leave Canada unknown in any date ranking. The US age model points to 2029, which still requires a separate CMS review. Check the Canadian product identity and protection records first.',
'imbruvica':'Which two dates are closest?|The US and Canadian model dates are six months apart. Each falls much later than the EU regulatory date. Verify that formulations align before using this gap to prioritize diligence.',
'jakafi':'How close is the US date to January 2029?|The modeled US endpoint is March 22, 2029. A year-only comparison would hide that interval. Check orphan designations and approved uses before drawing conclusions from the age screen.',
'opdivo':'What needs checking before an IRA assessment?|Review orphan designations, indications and the relevant approval clock. The 2028 age model is a research lead. The US and Canadian regulatory dates describe a separate question.',
'repatha':'Does the modeled US date extend into 2029?|The September 2028 US date precedes the January 2029 reference point. With no competitor matches in this snapshot, check current authorizations and product status separately.',
'orencia':'Which US event falls later in 2028?|The published price year begins in January. The modeled US date falls in December. Verify the formulation and Medicare channel before placing both events on the same timeline.',
'verzenio':'How far apart are the North American dates?|The Canadian model reaches its endpoint in 2031, years before the US date in 2039. Compare patent types before interpreting this spread. The EU measure concerns regulatory protection.',
'xolair':'Why is there no negotiated price here?|CMS reports biosimilar entry for the 2028 cycle. Keep the missing negotiated price separate from historical spending. Check the specific product and reference biologic before matching competitors.'
}
apify='https://apify.com/nsfclabs/global-g3-matrix'
canon='https://labs.nsfc.app/drugs/'
base=(root/'drugs/ozempic/index.html').read_text()
header=base[base.index('  <script defer src="/analytics.js"'):base.index('        <h1>')].replace('All blockbuster dossiers','All drug records')
footer=base[base.index('  <footer'):]
def link(slug):
 d=records[slug]
 return f'<a class="drug-rel-card" href="/drugs/{slug}"><strong>{escape(d["brand"])}</strong><span>{escape(d["ing"])}</span><small>US model · {d["usLoe"] or "Unknown"}</small></a>'
def card(d,region,date,count,url):
 return f'''<article class="drug-mkt-card"><div class="mkt-top"><h3>{region}</h3></div>
 <dl class="drug-dl"><dt>Modeled date</dt><dd><strong>{d[date] or "Unknown"}</strong></dd>
 <dt>Competitor matches</dt><dd>{d[count]}</dd></dl><a class="text-link" href="{url}">Check source ↗</a></article>'''
cms={2026:'fact-sheet-negotiated-prices-initial-price-applicability-year-2026',2027:'fact-sheet-negotiated-prices-ipay-2027',2028:'fact-sheet-negotiated-prices-ipay-2028'}
for idx,(slug,note) in enumerate(notes.items()):
 d=records[slug]
 brand,ing=escape(d['brand']),escape(d['ing'])
 title=f'{brand} patent expiry and Medicare data | NSFC Labs'
 question,reason=note.split('|')
 desc=escape(f'{brand} comparison for the US, Canada and EU. {question} Review modeled protection dates, competitive matches and Medicare spending.')
 url=canon+slug
 ld=json.dumps({'@context':'https://schema.org','@type':'WebPage','name':title,'url':url,'description':desc,'dateModified':'2027-01-01','isPartOf':{'@type':'WebSite','url':'https://labs.nsfc.app/'}}).replace('<','\\u003c')
 years=[2027,2028] if slug=='tradjenta' else [2028] if slug=='xolair' else [d['iraYr']] if d['iraStatus'].startswith('ipay_') else []
 links=' · '.join(f'<a class="text-link" href="https://www.cms.gov/files/document/{cms[y]}.pdf">CMS {y}</a>' for y in years)
 status='No 2028 MFP' if slug=='xolair' else 'Published IPAY '+', '.join(map(str,years)) if years else 'Preliminary age screen' if d['iraStatus']=='eligible' else 'No price matched'
 cards=card(d,'United States','usLoe','usComp','https://purplebooksearch.fda.gov/' if d['cat'].startswith('bio') else 'https://www.accessdata.fda.gov/scripts/cder/ob/')+card(d,'Canada','caLoe','caComp','https://health-products.canada.ca/dpd-bdpp/index-eng.jsp')+card(d,'European Union','euLoe','euComp','https://www.ema.europa.eu/en/medicines')
 related=''.join(link(list(notes)[(idx+k)%len(notes)]) for k in range(1,5))
 page=f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title><meta name="description" content="{desc}"><link rel="canonical" href="{url}">
<meta property="og:url" content="{url}"><meta property="og:title" content="{title}"><meta property="og:description" content="{desc}">
<link rel="icon" href="/assets/mark.svg"><link rel="stylesheet" href="/assets/font.css"><link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">{ld}</script>
{header}<h1>{brand} <span>({ing})</span></h1>
<p>Patent and regulatory comparison · {public["meta"]["fetchedAt"]} snapshot · <a style="color:inherit;text-decoration:underline" href="#query">Query on Apify MCP</a></p></div></div>
<div class="wrap drug-body"><section class="drug-section"><div class="drug-sec-head"><h2>Protection dates by market</h2><span class="drug-stamp">{escape(d['dosage'])} · {escape(d['atc'] or 'ATC unavailable')}</span></div>
<div class="drug-tri-grid">{cards}</div><p class="sec-sub">US and Canadian dates are model estimates. The EU date measures regulatory exclusivity. Counts reflect matched records, with centralized coverage only in the EU. Verify patent scope and actual market entry independently.</p></section>
<section class="drug-two-col"><article class="drug-panel"><h2>{question}</h2><p>{reason}</p></article>
<article class="drug-panel"><h2>Medicare profile</h2><dl class="drug-dl"><dt>2024 gross spend</dt><dd>${d["spend"]:,.0f}</dd><dt>Price status</dt><dd>{status}</dd><dt>Sources</dt><dd><a class="text-link" href="https://data.cms.gov/">CMS data</a> {links}</dd></dl></article></section>
<section class="drug-cta-band drug-cta-sandbox" id="query"><div class="cta-sandbox-top"><div><h2>Query {brand} via Apify MCP</h2><p>Set query to {brand} and maxResults to 1. Confirm the identifiers before expanding your search. Base price $0.04 per dossier.</p></div><a class="btn secondary-light" href="{apify}">Open Global G3 on Apify</a></div>
<div data-mcp-sandbox data-brand="{brand}" data-ing="{ing}" data-server="g3"></div></section>
<section class="drug-section"><div class="drug-sec-head"><h2>More comparisons</h2><a class="text-link" href="/drugs?q={quote(d['brand'])}">Open in screener</a></div><div class="drug-rel-grid">{related}</div></section></div></main>
{footer.replace('/compare?a=ozempic','/compare?a='+slug)}'''
 path=root/'drugs'/slug
 path.mkdir(exist_ok=True)
 (path/'index.html').write_text(page)
p=root/'drugs/index.html'
s=re.sub(r'<!-- guides -->.*?<!-- /guides -->','',p.read_text(),flags=re.S)
extra='<!-- guides --><section class="drug-section" id="guides"><div class="drug-sec-head"><h2>Drug comparison guides</h2></div><div class="drug-rel-grid">'+''.join(map(link,notes))+'</div></section><!-- /guides -->'
p.write_text(s.replace('</div>\n<section id="research-pack"',extra+'</div>\n<section id="research-pack"'))
assert extra in p.read_text()
p=root/'sitemap.xml'
s=p.read_text()
for slug in notes:
 if canon+slug+'</loc>' not in s:s=s.replace('</urlset>',f'  <url><loc>{canon}{slug}</loc><lastmod>2027-01-01</lastmod></url>\n</urlset>')
p.write_text(re.sub('2026-12-3[01]','2027-01-01',s))
