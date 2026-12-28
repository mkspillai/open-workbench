"""Research-only CV format probe. Actual PDF extraction, not commercial ATS evaluation."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess, tempfile, json, unicodedata, re, shutil, base64, xml.etree.ElementTree as ET
from collections import Counter

root=Path(__file__).parent
source=json.loads((root/'cv-fixtures-v1.json').read_text(encoding='utf-8'))
assert source['syntheticOnly'] and len(source['profiles'])==30
profiles={p['id']:p for p in source['profiles']}
outputs=json.loads(subprocess.check_output(['node',str(root/'cv-template-probe.cjs')],text=True,encoding='utf-8'))
assert len(outputs)==90 and len({(d['id'],d['variant']) for d in outputs})==90
assert shutil.which('pdftotext'), 'Poppler pdftotext unavailable'
print('Extractor:',subprocess.run(['pdftotext','-v'],capture_output=True,text=True).stderr.splitlines()[0])

# Independent oracle from source JSON; never derive expected order or fields from the render.
headings={
'en':{'experience':'Experience','projects':'Project experience','education':'Education','skills':'Skills','objective':'Career objective','location':'Work location preference','portfolio':'Portfolio','completed':'Completed','in-progress':'In progress'},
'es':{'experience':'Experiencia','projects':'Experiencia de proyectos','education':'Educación','skills':'Habilidades','objective':'Objetivo profesional','location':'Preferencia de ubicación laboral','portfolio':'Portafolio','completed':'Completado','in-progress':'En curso'}
}
section_order={'A':('experience','projects','education','skills'),'B':('education','projects','skills','experience'),'C':('skills','projects','experience','education')}
def expected(p,v):
    l=headings[p['language']]
    lines=[p['identity']['name'],p['identity']['email'],l['objective']+': '+p['target']]
    if 'locationPreference' in p['identity']:lines.append(l['location']+': '+p['identity']['locationPreference'])
    if 'portfolio' in p['identity']:lines.append(l['portfolio']+': '+p['identity']['portfolio'])
    field_count=len(lines)
    for k in section_order[v]:
        if not p[k]:continue
        lines.append(l[k])
        for x in p[k]:
            if k in ('experience','projects'):group=[x['title'],x['organization'],x['start']+' – '+x['end'],x['evidence']]
            elif k=='education':group=[x['title'],x['organization'],x['date'],l[x['status']]]
            else:group=[x['text']]
            lines.extend(group);field_count+=len(group)
    return lines,field_count
def norm(s):
    return re.sub(r'\s+',' ',unicodedata.normalize('NFC',s)).strip()
def extract(path):
    return subprocess.check_output(['pdftotext','-enc','UTF-8',str(path),'-'],text=True,encoding='utf-8')
def inspect_boxes(path):
    xml=subprocess.check_output(['pdftotext','-bbox',str(path),'-'],text=True,encoding='utf-8')
    doc=ET.fromstring(xml)
    pages=[e for e in doc.iter() if e.tag.split('}')[-1]=='page']
    assert pages
    for p in pages:
        w,h=float(p.attrib['width']),float(p.attrib['height'])
        for el in p.iter():
            if el.tag.split('}')[-1]!='word':continue
            x1,x2=float(el.attrib['xMin']),float(el.attrib['xMax'])
            y1,y2=float(el.attrib['yMin']),float(el.attrib['yMax'])
            assert -1<=x1<=x2<=w+1 and -1<=y1<=y2<=h+1, f'Out-of-page word box: {path.name}'
    return len(pages)

counts=Counter();pages_by_case={};failures=[];fields_total=0;fields_exact=0
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
    ctx=browser.new_context(viewport={'width':794,'height':1123})
    requests=[]
    def deny(route):
        requests.append(route.request.url);route.abort()
    ctx.route('**/*',deny)
    page=ctx.new_page()
    for d in outputs:
        key=d['id']+'-'+d['variant'];path=Path(tmp)/(key+'.pdf')
        want,n=expected(profiles[d['id']],d['variant'])
        fields_total+=n
        try:
            assert d['plainText']=='\n'.join(want)+'\n','plain text order/content differs'
            page.set_content(d['html'])
            assert page.locator('script,iframe,object,embed').count()==0
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            page.pdf(path=str(path),prefer_css_page_size=True,print_background=False,display_header_footer=False)
            got=extract(path)
            assert norm(got)==norm('\n'.join(want)), 'PDF text/order differs: '+repr(next(((x,y) for x,y in zip(norm('\n'.join(want)).split(),norm(got).split()) if x!=y),('length mismatch',len(norm(got)))))
            pages_by_case[key]=inspect_boxes(path)
            counts[d['variant']]+=1
            fields_exact+=n
        except Exception as e:
            failures.append({'case':key,'failure':str(e)})
    # Negative controls use fresh documents so the template CSP cannot block the image fixture.
    page.close()
    page=ctx.new_page()
    page.set_content('<html><body><p>Identity Fixture</p><p>Critical role evidence</p></body></html>')
    png=base64.b64encode(page.screenshot()).decode('ascii')
    page.set_content('<html><body><img alt="" src="data:image/png;base64,'+png+'"></body></html>')
    assert page.locator('img').evaluate('(el)=>el.complete && el.naturalWidth>0')
    img=Path(tmp)/'image-only.pdf';page.pdf(path=str(img))
    assert norm(extract(img))!=norm('Identity Fixture Critical role evidence')
    page.set_content('<html><body><p>Critical role evidence</p><p>Identity Fixture</p></body></html>')
    swap=Path(tmp)/'order-swap.pdf';page.pdf(path=str(swap))
    assert norm(extract(swap))==norm('Critical role evidence Identity Fixture')
    assert norm(extract(swap))!=norm('Identity Fixture Critical role evidence')
    assert not requests,requests
    browser.close()
report={'cases':len(outputs),'passed':sum(counts.values()),'byVariant':dict(counts),'fieldsExpected':fields_total,'fieldsInExactPassingCases':fields_exact,'p30Pages':{k:v for k,v in pages_by_case.items() if k.startswith('P30-')},'negativeControls':2,'failures':failures}
print('PROBE_RESULT '+json.dumps(report,ensure_ascii=False))
assert sum(counts.values())==90,failures
assert set(pages_by_case.get('P30-'+v,0)>=2 for v in 'ABC')=={True},'P30 must exercise a multi-page document in every format'
