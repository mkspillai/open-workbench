"""Run in an isolated Chromium browser with synthetic application records."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile
import os
import json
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
    page.set_viewport_size({'width':390,'height':844})
    goal=page.get_by_label('Learning goal')
    goal.focus()
    page.keyboard.press('Tab')
    submit=page.get_by_role('button',name='Find free resources')
    assert submit.evaluate('(el)=>document.activeElement===el')
    page.keyboard.press('Enter')
    page.get_by_role('heading',name='Inbound Sales').wait_for()
    assert page.evaluate('document.documentElement.scrollWidth === window.innerWidth')
    page.get_by_role('heading',name='INA Costa Rica').wait_for()
    assert page.get_by_role('link',name='Open free course or catalog').count()==2
    assert page.evaluate('JSON.stringify(localStorage)')==before
    assert not outbound,outbound
    page.get_by_label('Target skill').select_option('data')
    page.get_by_label('Learning goal').select_option('award')
    page.get_by_role('button',name='Find free resources').click()
    page.get_by_text('No matching confirmed free courses',exact=False).wait_for()
    assert not page.get_by_role('heading',name='INA Costa Rica').is_visible()
    reset=page.get_by_role('button',name='Clear preferences')
    reset.focus()
    page.keyboard.press('Enter')
    assert page.locator('#learning-results').inner_text()==''
    assert page.evaluate('JSON.stringify(localStorage)')==before
    assert not outbound,outbound
    page.set_viewport_size({'width':1280,'height':900})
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
            tab.on('dialog',lambda d:d.accept())  # Explicitly enable unencrypted tracker saving in each tab.
            tab.goto(url)
            tab.get_by_role('button',name='Add opportunity').first.click()
            tab.get_by_label('Opportunity title').fill(title)
        # Hold the cooperative write lock as a third operation, then queue both saves.
        first.evaluate("""() => {window.releaseQA=null;window.qaLock=navigator.locks.request('open-workbench.v1',()=>new Promise(resolve=>{window.releaseQA=resolve;}));}""")
        first.wait_for_function('() => window.releaseQA !== null')
        first.get_by_role('button',name='Save opportunity',exact=True).click()
        first.wait_for_function("() => navigator.locks.query().then(q=>q.pending.length===1)")
        second.get_by_role('button',name='Save opportunity',exact=True).click()
        first.wait_for_function("() => navigator.locks.query().then(q=>q.pending.length===2)")
        first.evaluate('window.releaseQA()')
        first.get_by_role('heading',name='First tab').wait_for()
        second.get_by_text('Saved records changed in another tab.').wait_for()
        assert first.evaluate("JSON.parse(localStorage.getItem('open-workbench.v1')).records.map(r=>r.title)")==['First tab']
        # Cancel the stale editor before navigating; preserve the unsaved stale-tab state.
        second.locator("#cancel-editor").click()
        assert not second.locator("#editor").is_visible()
        # Stale export must not download the old snapshot; reload exports current records.
        export_events=[]
        second.on('download',lambda d:export_events.append(d))
        second.get_by_role('button',name='Data & privacy').click()
        second.get_by_role('button',name='Export JSON backup').click()
        second.get_by_text('Saved records changed in another tab. Reload before exporting a backup.').wait_for()
        assert not export_events
        second.reload()
        second.get_by_role('button',name='Data & privacy').click()
        with second.expect_download() as dl:
            second.get_by_role('button',name='Export JSON backup').click()
        assert [r['title'] for r in json.loads(Path(dl.value.path()).read_text())['records']]==['First tab']
        # Queue a fresh export behind a writer and change the data while holding the lock.
        first.evaluate("""() => {window.releaseQA=null;window.qaLock=navigator.locks.request('open-workbench.v1',()=>new Promise(r=>window.releaseQA=r));}""")
        first.wait_for_function('() => window.releaseQA !== null')
        before=len(export_events)
        second.get_by_role('button',name='Export JSON backup').click()
        first.wait_for_function("() => navigator.locks.query().then(q=>q.pending.length===1)")
        first.evaluate("""() => {const raw=JSON.parse(localStorage.getItem('open-workbench.v1'));raw.records[0].company='Updated by another tab';localStorage.setItem('open-workbench.v1',JSON.stringify(raw));}""")
        first.evaluate('window.releaseQA()')
        second.get_by_text('Saved records changed in another tab. Reload before exporting a backup.').wait_for()
        assert len(export_events)==before
        second.reload()
        second.get_by_role('button',name='Explore an example').click()
        second.get_by_role('button',name='Data & privacy').click()
        second.get_by_text('Backups are unavailable in example mode').wait_for()
        assert second.get_by_role('button',name='Export JSON backup').count()==0
        assert second.get_by_role('button',name='Restore JSON backup').count()==0
        assert len(export_events)==before
        second.get_by_role('button',name='Exit example').click()
        second.get_by_role('button',name='Data & privacy').click()
        with second.expect_download() as dl:
            second.get_by_role('button',name='Export JSON backup').click()
        assert json.loads(Path(dl.value.path()).read_text())['records'][0]['company']=='Updated by another tab'
        second.reload()
        second.get_by_role('button',name='Application tracker').click()
        second.get_by_role('heading',name='First tab').wait_for()
        ctx.close()
        # Corrupt storage is recoverable only through a validated, confirmed backup.
        ctx=b.new_context()
        tab=ctx.new_page()
        tab.goto(url)
        corrupt='{"version":1,"records":['
        tab.evaluate("(raw)=>localStorage.setItem('open-workbench.v1',raw)",corrupt)
        tab.reload()
        tab.locator('#storage-warning').wait_for()
        tab.get_by_role('button',name='Add opportunity').first.click()
        assert not tab.locator('#editor').is_visible()
        tab.get_by_role('button',name='Data & privacy').click()
        corrupt_downloads=[]
        tab.on('download',lambda d:corrupt_downloads.append(d))
        tab.get_by_role('button',name='Export JSON backup').click()
        tab.get_by_text('Original readable records are unavailable; refusing to export an empty substitute.').wait_for()
        assert not corrupt_downloads
        recovered={"version":1,"records":[{"id":"restored","title":"Recovered job","company":"QA","type":"job","stage":"Saved","followup":"","notes":"","source":""}]}
        valid=json.dumps(recovered).encode()
        def load_file(t,content):
            t.locator('#backup-file').set_input_files({"name":"backup.json","mimeType":"application/json","buffer":content})
            t.wait_for_function("() => document.querySelector('#backup-file').value === ''")
        def raw(t):
            return t.evaluate("localStorage.getItem('open-workbench.v1')")
        prompts=[]
        def cancel(d):
            prompts.append(d.message)
            d.dismiss()
        def accept(d):
            prompts.append(d.message)
            d.accept()
        tab.on('dialog',cancel)
        for invalid in (b'{',b'{"version":1,"records":null}'):
            load_file(tab,invalid)
            assert raw(tab)==corrupt and not prompts
        load_file(tab,valid)
        assert raw(tab)==corrupt and tab.locator('#storage-warning').is_visible()
        assert 'unreadable saved data' in prompts[-1] and 'cannot be undone' in prompts[-1]
        tab.remove_listener('dialog',cancel)
        tab.on('dialog',accept)
        tab.evaluate("""() => {window.qaSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='open-workbench.v1')throw new DOMException('QA write denied','QuotaExceededError');return window.qaSet.call(this,k,v);};}""")
        load_file(tab,valid)
        tab.get_by_text('QA write denied').wait_for()
        assert raw(tab)==corrupt and tab.locator('#storage-warning').is_visible()
        tab.evaluate('() => {Storage.prototype.setItem=window.qaSet;}')
        denied=ctx.new_page()
        denied.add_init_script("""(() => {const get=Storage.prototype.getItem;Storage.prototype.getItem=function(k){if(k==='open-workbench.v1')throw new DOMException('QA read denied','SecurityError');return get.call(this,k);};})();""")
        denied.goto(url)
        denied.locator('#storage-warning').wait_for()
        denied.get_by_role('button',name='Data & privacy').click()
        denied_downloads=[]
        denied.on('download',lambda d:denied_downloads.append(d))
        denied.get_by_role('button',name='Export JSON backup').click()
        denied.get_by_text('Original readable records are unavailable; refusing to export an empty substitute.').wait_for()
        assert not denied_downloads
        load_file(denied,valid)
        denied.get_by_text('Browser storage is unavailable. Enable storage and reload before restoring a backup.').wait_for()
        assert raw(tab)==corrupt
        denied.close()
        holder=ctx.new_page()
        holder.goto(url)
        holder.evaluate("""() => {window.releaseQA=null;window.qaLock=navigator.locks.request('open-workbench.v1',()=>new Promise(r=>window.releaseQA=r));}""")
        holder.wait_for_function('() => window.releaseQA !== null')
        tab.locator('#backup-file').set_input_files({"name":"backup.json","mimeType":"application/json","buffer":valid})
        holder.wait_for_function("() => navigator.locks.query().then(q=>q.pending.length===1)")
        intervening='{"version":1,"records":[]}'
        holder.evaluate("(v)=>localStorage.setItem('open-workbench.v1',v)",intervening)
        holder.evaluate('window.releaseQA()')
        tab.get_by_text('Saved records changed in another tab.').wait_for()
        assert raw(tab)==intervening
        holder.close()
        tab.evaluate("(v)=>localStorage.setItem('open-workbench.v1',v)",corrupt)
        tab.reload()
        tab.get_by_role('button',name='Data & privacy').click()
        load_file(tab,valid)
        tab.get_by_text('Backup restored.').wait_for()
        assert not tab.locator('#storage-warning').is_visible()
        assert json.loads(raw(tab))==recovered
        tab.reload()
        tab.get_by_role('button',name='Application tracker').click()
        tab.get_by_role('heading',name='Recovered job').wait_for()
        # An old year-0000 record must not be silently cleared or normalized.
        legacy=json.dumps({"version":1,"records":[dict(recovered['records'][0],followup='0000-01-01')]})
        tab.evaluate("(v)=>localStorage.setItem('open-workbench.v1',v)",legacy)
        tab.reload()
        tab.locator('#storage-warning').wait_for()
        tab.get_by_role('button',name='Data & privacy').click()
        before=len(prompts)
        load_file(tab,legacy.encode())
        tab.get_by_text('Invalid follow-up date.').wait_for()
        assert raw(tab)==legacy and len(prompts)==before
        load_file(tab,valid)
        tab.get_by_text('Backup restored.').wait_for()
        assert json.loads(raw(tab))==recovered
        ctx.close()
        # A valid browser-stored multibyte backup exceeding the old 5 MB byte cap
        # must round-trip, while oversized malformed files and failed writes do not replace it.
        ctx=b.new_context()
        tab=ctx.new_page()
        tab.goto(url)
        tab.evaluate("""() => {const records=Array.from({length:600},(_,i)=>({id:'large-'+i,title:'Synthetic role '+i,company:'QA',type:'job',stage:'Saved',followup:'',notes:'漢'.repeat(3000),source:''}));localStorage.setItem('open-workbench.v1',JSON.stringify({version:1,records}));}""")
        tab.reload()
        tab.get_by_role('button',name='Data & privacy').click()
        with tab.expect_download() as dl:
            tab.get_by_role('button',name='Export JSON backup').click()
        with tempfile.TemporaryDirectory() as d:
            backup=Path(d)/'large.json'
            dl.value.save_as(backup)
            assert 5_000_000<backup.stat().st_size<=25_000_000
            expected=json.loads(backup.read_text(encoding='utf-8'))
            assert len(expected['records'])==600
            tab.evaluate("() => {localStorage.removeItem('open-workbench.v1');}")
            tab.reload()
            tab.get_by_role('button',name='Data & privacy').click()
            tab.on('dialog',accept)
            tab.locator('#backup-file').set_input_files(backup)
            tab.get_by_text('Backup restored.').wait_for()
            assert json.loads(raw(tab))==expected
            original=raw(tab)
            oversize=Path(d)/'oversized.json'
            with oversize.open('wb') as f:
                f.truncate(25_000_001)
            before=len(prompts)
            tab.locator('#backup-file').set_input_files(oversize)
            tab.get_by_text('Backup exceeds 25 MB.').wait_for()
            assert len(prompts)==before and raw(tab)==original
            tab.evaluate("""() => {const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='open-workbench.v1')throw new DOMException('QA quota denial','QuotaExceededError');return set.call(this,k,v);};}""")
            load_file(tab,valid)
            tab.get_by_text('Browser storage quota exceeded; prior records were not replaced. QA quota denial').wait_for()
            assert raw(tab)==original
        ctx.close()
    finally:
        server.shutdown(); server.server_close()
    b.close()
print('Browser smoke passed: project economics, warnings, edit, sample isolation, persistence, backup/restore, mobile and serialized cross-tab writes, corrupt-data recovery and denied/stale recovery protection, stale/private export and large UTF-8 backup round-trip.')
