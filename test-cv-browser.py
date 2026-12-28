"""Exercise the actual synthetic CV browser workflow and exported artifacts."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
import subprocess, tempfile, json, unicodedata, re, shutil, base64, os, xml.etree.ElementTree as ET
from collections import Counter

root=Path(__file__).parent
source=json.loads((root/'research'/'cv-fixtures-v1.json').read_text(encoding='utf-8'))
assert source['syntheticOnly'] and len(source['profiles'])==30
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


def visual_pages(pdf,key,page_count):
    # Explicitly only for public synthetic fixtures; no actual user records are read.
    if os.environ.get('CV_VISUAL_PROBE')!='1' or key not in ('P01-B','P26-C','P30-A'):return
    prefix=pdf.with_suffix('')
    subprocess.run(['pdftoppm','-r','72','-gray','-png',str(pdf),str(prefix)],check=True,capture_output=True)
    pngs=sorted(prefix.parent.glob(prefix.name+'-*.png'))
    assert len(pngs)==page_count
    for i,image in enumerate(pngs,1):
        raw=base64.b64encode(image.read_bytes()).decode('ascii')
        chunks=[raw[j:j+3500] for j in range(0,len(raw),3500)]
        for j,chunk in enumerate(chunks):
            print(f'CV_VISUAL:{key}:{i}:{j}:{len(chunks)}:{chunk}')
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/index.html'
counts=Counter();fields_total=0;fields_exact=0;pages_by_case={}
try:
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
        ctx=browser.new_context(viewport={'width':390,'height':844},accept_downloads=True)
        requests=[]
        def guard(route):
            requests.append(route.request.url)
            if route.request.url==url:route.continue_()
            else:route.abort()
        ctx.route('**/*',guard)
        page=ctx.new_page();errors=[];decisions=[];downloads=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('download',lambda d:downloads.append(d.suggested_filename))
        def decide(dialog):
            response=decisions.pop(0) if decisions else True
            if response:dialog.accept()
            else:dialog.dismiss()
        page.on('dialog',decide)
        page.goto(url)
        page.get_by_role('button',name='CV & Job Comparison',exact=True).click()
        builder=page.locator('#cv-builder')
        def click(name):builder.get_by_role('button',name=name,exact=True).click()
        def set_fields(mapping):
            # Use only real DOM form controls and their input events; never inject candidate state.
            page.evaluate("""fields=>{for(const [key,value] of Object.entries(fields)){
                const el=document.getElementById(key);if(!el)throw Error('Missing test field '+key);
                el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));
            }}""",mapping)
        def approve_all():
            for cb in builder.locator('[data-cv-confirm]').all():cb.check()
        def storage():
            return page.evaluate("""async()=>({local:JSON.stringify(localStorage),session:JSON.stringify(sessionStorage),cookies:document.cookie,dbs:await indexedDB.databases(),caches:await caches.keys()})""")
        before=storage()
        assert before['dbs']==[] and before['caches']==[]
        requests.clear()
        # Shim only the native print dialog. The user's print action populates the actual
        # print DOM; Chromium's PDF path then renders the same print stylesheet.
        page.evaluate("window.print=()=>{}")
        # Manual novice-style keyboard/locator path, confirmation invalidation, unsafe text.
        builder.get_by_role('button',name='Start from scratch',exact=True).focus()
        page.keyboard.press('Enter')
        click('Use full editor')
        assert builder.get_by_role('heading',name='About your CV',exact=True).evaluate('(el)=>document.activeElement===el')
        page.get_by_label('Name (optional)',exact=True).fill('CV-CANARY-Álvarez')
        page.get_by_label('I confirm the details above; blank fields will be omitted.',exact=True).check()
        click('Next')
        click('Add project')
        page.get_by_label('Role or project title',exact=True).fill('Volunteer project')
        builder.get_by_text('Help me write a factual statement',exact=True).click()
        page.get_by_label('What action did you take?',exact=True).fill('Organized event check-in')
        page.get_by_label('Tools or methods (optional)',exact=True).fill('Spreadsheet')
        click('Use these facts in the CV entry')
        assert page.get_by_label('What did you actually do? Include tools, responsibilities or a result you know.',exact=True).input_value()=='Organized event check-in\nTools or methods: Spreadsheet'
        malicious='<img id="cv-xss" src="https://example.invalid/cv" onerror="window.cvExecuted=true">'
        page.get_by_label('What did you actually do? Include tools, responsibilities or a result you know.',exact=True).fill(malicious)
        approve_all()
        page.get_by_label('Role or project title',exact=True).fill('Revised project')
        assert not builder.locator('[data-cv-confirm]').first.is_checked()
        approve_all()
        click('Next');click('Next')
        assert page.get_by_role('button',name='Download CV text',exact=True).is_disabled()
        assert page.locator('#cv-xss').count()==0
        assert not page.evaluate('Boolean(window.cvExecuted)')
        assert malicious in page.locator('.cv-preview').inner_text()
        assert page.evaluate('document.documentElement.scrollWidth === window.innerWidth')
        page.get_by_label('I checked the preview and approve the content for export.',exact=True).check()
        decisions.append(False);click('Download CV text');assert downloads==[]
        decisions.append(False);click('Print / Save as PDF');assert page.locator('#cv-print').inner_text()==''
        ctx.set_offline(True)
        with page.expect_download() as offline:
            click('Download CV text')
        assert 'CV-CANARY-Álvarez' in Path(offline.value.path()).read_text(encoding='utf-8')
        offline.value.delete()
        ctx.set_offline(False)
        click('Back');click('Back');click('Back')
        page.get_by_label('Name (optional)',exact=True).fill('CV-CANARY-New')
        assert not builder.locator('[data-cv-confirm="header"]').is_checked()
        click('Next');click('Next');click('Next')
        assert builder.get_by_role('button',name='Download CV text',exact=True).count()==0
        click('Back');click('Back');click('Back');approve_all();click('Next');click('Next');click('Next')
        page.get_by_label('I checked the preview and approve the content for export.',exact=True).check()
        click('Print / Save as PDF')
        assert 'CV-CANARY-New' in page.locator('#cv-print').text_content()
        page.evaluate("window.dispatchEvent(new Event('pagehide'))")
        assert builder.get_by_role('button',name='Start from scratch',exact=True).is_visible()
        assert 'CV-CANARY' not in page.locator('#screen').text_content()
        assert page.locator('#cv-print').text_content()==''
        assert storage()==before
        # Navigation cancel must retain the CV; accepted departure discards it.
        click('Start from scratch')
        click('Use full editor')
        page.get_by_label('Name (optional)',exact=True).fill('CV-CANARY-Leave')
        decisions.append(False);page.get_by_role('button',name='Application tracker',exact=True).click()
        assert page.get_by_label('Name (optional)',exact=True).input_value()=='CV-CANARY-Leave'
        page.get_by_role('button',name='Application tracker',exact=True).click()
        page.get_by_role('button',name='CV & Job Comparison',exact=True).click()
        assert builder.get_by_role('button',name='Start from scratch',exact=True).is_visible()
        # All 30 fixtures through actual builder input/approval. Verify 3 layouts each.
        buttons={'experience':'Add work or volunteer role','projects':'Add project','education':'Add education or training','skills':'Add skill'}
        for pfile in source['profiles']:
            click('Use existing CV notes' if pfile['id']=='P02' else 'Start from scratch')
            click('Use full editor')
            i=pfile['identity']
            set_fields({'identity.name':i['name'],'identity.email':i['email'],'identity.portfolio':i.get('portfolio',''),'identity.locationPreference':i.get('locationPreference',''),'target':pfile['target'],'language':pfile['language']})
            approve_all();click('Next')
            serial=0
            for groups in [('experience','projects'),('education','skills')]:
                for group in groups:
                    for r in pfile[group]:
                        # Add button is a real user-facing action; all fields are accessed by DOM.
                        click(buttons[group]);serial+=1;rid='cv'+str(serial)
                        keys=('title','organization','start','end','evidence') if group in ('experience','projects') else ('title','organization','date','status') if group=='education' else ('text',)
                        set_fields({rid+'.'+k:r[k] for k in keys})
                approve_all();click('Next')
            for v in 'ABC':
                page.evaluate("""v=>{const el=document.getElementById('cv-layout');el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));}""",v)
                page.get_by_label('I checked the preview and approve the content for export.',exact=True).check()
                key=pfile['id']+'-'+v;want,n=expected(pfile,v);fields_total+=n
                with page.expect_download() as dl:
                    click('Download CV text')
                d=dl.value
                assert d.suggested_filename=='open-workbench-cv.txt',key
                assert Path(d.path()).read_text(encoding='utf-8')=='\n'.join(want)+'\n',key+' text mismatch'
                d.delete()
                click('Print / Save as PDF')
                assert norm(page.locator('#cv-print').text_content())==norm(page.locator('.cv-preview .cv-document').text_content()),key+' print DOM mismatch'
                path=Path(tmp)/(key+'.pdf')
                page.pdf(path=str(path),prefer_css_page_size=True,print_background=False,display_header_footer=False)
                assert norm(extract(path))==norm('\n'.join(want)),key+' PDF extraction/order mismatch'
                pages_by_case[key]=inspect_boxes(path);counts[v]+=1;fields_exact+=n
                visual_pages(path,key,pages_by_case[key])
                # Explicit cleanup; standard page.pdf can dispatch afterprint already.
                page.evaluate("window.dispatchEvent(new Event('afterprint'))")
                assert page.locator('#cv-print').text_content()==''
                assert storage()==before
            page.get_by_role('button',name='Clear private workspace',exact=True).click()
            assert builder.get_by_role('button',name='Start from scratch',exact=True).is_visible()
        # Independent rendered negative controls: prove the PDF extractor detects
        # an image-only document and a reordered text document rather than passing both.
        control=ctx.new_page()
        control.set_content('<html><body><p>Identity Fixture</p><p>Critical role evidence</p></body></html>')
        png=base64.b64encode(control.screenshot()).decode('ascii')
        control.set_content('<html><body><img alt="" src="data:image/png;base64,'+png+'"></body></html>')
        assert control.locator('img').evaluate('(el)=>el.complete && el.naturalWidth>0')
        img=Path(tmp)/'image-only.pdf';control.pdf(path=str(img))
        assert norm(extract(img))!=norm('Identity Fixture Critical role evidence')
        control.set_content('<html><body><p>Critical role evidence</p><p>Identity Fixture</p></body></html>')
        swap=Path(tmp)/'order-swap.pdf';control.pdf(path=str(swap))
        assert norm(extract(swap))==norm('Critical role evidence Identity Fixture')
        assert norm(extract(swap))!=norm('Identity Fixture Critical role evidence')
        control.close()
        assert not requests,requests
        assert not errors,errors
        assert all(pages_by_case['P30-'+v]>=2 for v in 'ABC')
        print('CV_BROWSER_RESULT '+json.dumps({'cases':sum(counts.values()),'byVariant':dict(counts),'fieldsExpected':fields_total,'fieldsInExactPassingCases':fields_exact,'p30Pages':{k:v for k,v in pages_by_case.items() if k.startswith('P30-')},'negativeControls':2,'requests':len(requests),'chromium':browser.version},ensure_ascii=False))
        assert sum(counts.values())==90
        browser.close()
finally:
    server.shutdown();server.server_close()
