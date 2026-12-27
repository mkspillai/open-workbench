"""Run in an isolated Chromium browser with synthetic application records."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile
import os
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=['--no-sandbox'],executable_path=os.environ.get('CHROMIUM_PATH'))
    page=b.new_page(viewport={'width':1280,'height':900},accept_downloads=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto((Path(__file__).parent/'index.html').as_uri())
    page.get_by_role('heading',name='Find better work').wait_for()
    # Fixed date keeps the catalog freshness test independent of CI clock.
    page.clock.set_fixed_time(__import__('datetime').datetime(2026,12,27,12))
    outbound=[]
    page.on('request',lambda req:outbound.append(req.url) if req.url.startswith(('http://','https://')) else None)
    before=page.evaluate('JSON.stringify(localStorage)')
    page.get_by_role('button',name='Free learning').click()
    page.get_by_label('Course language').select_option('es')
    page.get_by_label('Country (optional)').select_option('CR')
    page.get_by_role('button',name='Find free resources').click()
    page.get_by_role('heading',name='Inbound Sales').wait_for()
    page.get_by_role('heading',name='INA Costa Rica').wait_for()
    assert page.get_by_role('link',name='Open free course or catalog').count()==2
    assert page.evaluate('JSON.stringify(localStorage)')==before
    assert not outbound,outbound
    page.get_by_label('Target skill').select_option('data')
    page.get_by_label('Learning goal').select_option('award')
    page.get_by_role('button',name='Find free resources').click()
    page.get_by_text('No matching confirmed free courses',exact=False).wait_for()
    assert not page.get_by_role('heading',name='INA Costa Rica').is_visible()
    page.get_by_role('button',name='Clear preferences').click()
    assert page.locator('#learning-results').inner_text()==''
    page.get_by_role('button',name='Freelance calculator').click()
    page.locator('#estimate').get_by_text('USD 17.50').wait_for()
    page.get_by_label('Gross project pay').fill('500')
    page.locator('#estimate').get_by_text('USD 36.25').wait_for()
    page.get_by_label('Delivery hours').fill('0')
    page.get_by_label('Research, bidding & admin hours').fill('0')
    page.get_by_text('Enter more than zero total hours.').wait_for()
    page.get_by_role('button',name='Opportunity check').click()
    page.get_by_text('More information needed.').wait_for()
    page.get_by_label('Asked to pay to get the job or unlock earnings').select_option('yes')
    page.get_by_text('Pause and independently verify.').wait_for()
    page.get_by_role('button',name='Application tracker').click()
    page.get_by_role('button',name='Add opportunity').click()
    page.get_by_label('Opportunity title').fill('QA job')
    page.get_by_label('Company or client').fill('QA company')
    page.get_by_label('Notes').fill('<img id="qa-xss" src=x onerror=alert(1)>')
    page.get_by_role('button',name='Save opportunity',exact=True).click()
    page.get_by_role('heading',name='QA job').wait_for()
    assert page.locator('#qa-xss').count()==0
    page.get_by_role('button',name='Edit',exact=True).click()
    page.locator('#editor').get_by_role('combobox',name='Stage',exact=True).select_option('Interview')
    page.get_by_role('button',name='Save opportunity',exact=True).click()
    page.locator('.entry .pill',has_text='Interview').wait_for()
    page.get_by_role('button',name='Explore an example').click()
    page.get_by_text('Example mode',exact=False).first.wait_for()
    page.get_by_role('button',name='Application tracker').click()
    page.get_by_role('heading',name='Reporting dashboard project').wait_for()
    assert not page.get_by_role('heading',name='QA job').is_visible()
    page.get_by_role('button',name='Exit example').click()
    page.get_by_role('button',name='Application tracker').click()
    page.get_by_role('heading',name='QA job').wait_for()
    page.reload()
    page.get_by_role('button',name='Application tracker').click()
    page.get_by_role('heading',name='QA job').wait_for()
    page.get_by_role('button',name='Data & privacy').click()
    with page.expect_download() as dl:
        page.get_by_role('button',name='Export JSON backup').click()
    with tempfile.TemporaryDirectory() as d:
        backup=Path(d)/'backup.json';dl.value.save_as(backup)
        page.get_by_role('button',name='Application tracker').click()
        page.get_by_role('button',name='Delete',exact=True).click()
        page.get_by_text('No matching opportunities').wait_for()
        page.get_by_role('button',name='Data & privacy').click()
        page.locator('#backup-file').set_input_files(backup)
        page.get_by_text('Backup restored.').wait_for()
        page.get_by_role('button',name='Application tracker').click()
        page.get_by_role('heading',name='QA job').wait_for()
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth === window.innerWidth')
    assert not errors,errors
    # Same-origin tabs must serialize writes and reject a stale queued mutation.
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path(__file__).parent)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        url=f'http://127.0.0.1:{server.server_port}/index.html'
        ctx=b.new_context()
        first=ctx.new_page(); second=ctx.new_page()
        for tab,title in [(first,'First tab'),(second,'Stale tab')]:
            tab.goto(url)
            tab.get_by_role('button',name='Add opportunity').first.click()
            tab.get_by_label('Opportunity title').fill(title)
        # Hold the cooperative write lock as a third operation, then queue both saves.
        first.evaluate("""() => {window.releaseQA=null;window.qaLock=navigator.locks.request('open-workbench.v1',()=>new Promise(resolve=>{window.releaseQA=resolve;}));}""")
        first.wait_for_function('window.releaseQA !== null')
        first.get_by_role('button',name='Save opportunity',exact=True).click()
        first.wait_for_function("navigator.locks.query().then(q=>q.pending.length===1)")
        second.get_by_role('button',name='Save opportunity',exact=True).click()
        first.wait_for_function("navigator.locks.query().then(q=>q.pending.length===2)")
        first.evaluate('window.releaseQA()')
        first.get_by_role('heading',name='First tab').wait_for()
        second.get_by_text('Saved records changed in another tab.').wait_for()
        assert first.evaluate("JSON.parse(localStorage.getItem('open-workbench.v1')).records.map(r=>r.title)")==['First tab']
        second.reload()
        second.get_by_role('button',name='Application tracker').click()
        second.get_by_role('heading',name='First tab').wait_for()
        ctx.close()
    finally:
        server.shutdown(); server.server_close()
    b.close()
print('Browser smoke passed: project economics, warnings, edit, sample isolation, persistence, backup/restore, mobile and serialized cross-tab writes.')
