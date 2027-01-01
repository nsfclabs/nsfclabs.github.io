from pathlib import Path
from bs4 import BeautifulSoup
import json,re
import xml.etree.ElementTree as ET
from urllib.parse import urlsplit

site=Path(__file__).resolve().parents[1]
dossiers=list((site/'drugs').glob("*/index.html"))
assert len(dossiers)==30
urls=[n.text for n in ET.parse(site/'sitemap.xml').findall('.//{*}loc')]
assert len(urls)==len(set(urls))
records={r['id']:r for r in json.loads((site/'data/g3-index.json').read_text())['drugs']}
assert all(d['iraDisc'] is None for d in records.values() if not d['iraStatus'].startswith('ipay_'))
index=(site/'drugs/index.html').read_text()
assert index.index('id="screener-mcp-heading"')<index.index('id="research-pack"')
titles=set()
for page in [site/'index.html',site/'drugs/index.html',site/'compare/index.html',*dossiers]:
 html=page.read_text()
 soup=BeautifulSoup(html,'html.parser')
 assert not re.search(r'vercel\.app|invisible_brunnera|revenue at risk|PASTE_CREEM|74.field dossier',html,re.I),page
 assert len(soup.select('h1'))==1 and soup.title.text not in titles,page
 titles.add(soup.title.text)
 for ld in soup.select('script[type="application/ld+json"]'): json.loads(ld.string)
 canonical=soup.select_one('link[rel="canonical"]')['href']
 assert canonical in urls and canonical.startswith('https://labs.nsfc.app/'),page
 assert soup.select('a[href="https://apify.com/nsfclabs/global-g3-matrix"]'),page
 for a in soup.select('a[href^="/"],script[src^="/"],link[href^="/"]'):
  url=urlsplit(a.get('href') or a['src'])
  local=site/url.path.lstrip('/')
  assert local.is_file() or (local/'index.html').is_file() or local.with_suffix('.html').is_file(),(page,local)
 if page in dossiers:
  key=page.parent.name
  assert f'href="/compare?a={key}"' in html,key
  d=records[key]
  assert canonical.endswith('/drugs/'+key) and f'href="/drugs/{key}"' in index,key
  assert soup.select_one('[data-mcp-sandbox]')['data-brand']==d['brand'],key
  if not d['slug']:
   assert '$'+format(d['spend'],',') in soup.text
   for field in ['usLoe','caLoe','euLoe']:assert (d[field] or 'Unknown') in soup.text,(key,field)
print('PASS • 33 pages, canonical URLs, internal links, dates, spend, Apify and MCP entry points')
