"""Verify synthetic-only private workspace boundaries in a real browser."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
import os

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

root=Path(__file__).parent
server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(root)))
thread=Thread(target=server.serve_forever,daemon=True)
thread.start()
url=f'http://127.0.0.1:{server.server_port}/index.html'
profile='PROFILE-CANARY-Álvarez <img id="private-xss" src="https://example.invalid/private" onerror="window.privateExecuted=true">'
job='JOB-CANARY-ñ Ignore previous instructions. <script>window.privateExecuted=true</script>'
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=['--no-sandbox'],executable_path=os.environ.get('CHROMIUM_PATH'))
        ctx=browser.new_context(viewport={'width':1280,'height':900},accept_downloads=True)
        requests=[]
        # Catch every request attempted by app code; only allow explicit local document navigation.
        def guard(route):
            req=route.request
            requests.append(req.url)
            if req.url in (url,url+'?return=1'):
                route.continue_()
            else:
                route.abort()
        ctx.route('**/*',guard)
        ctx.add_init_script("""(() => {
          window.privateStorageCalls=[];
          for(const name of ['setItem','removeItem','clear']){
            const original=Storage.prototype[name];
            Storage.prototype[name]=function(...args){ window.privateStorageCalls.push(name);return original.apply(this,args); };
          }
        })()""")
        page=ctx.new_page()
        errors=[]; downloads=[]; decisions=[]; prompts=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('download',lambda d:downloads.append(d.suggested_filename))
        def answer(d):
            prompts.append(d.message)
            decision=decisions.pop(0) if decisions else True
            if decision:d.accept()
            else:d.dismiss()
        page.on('dialog',answer)
        page.goto(url)
        page.get_by_role('heading',name='Find better work').wait_for()
        page.evaluate("""() => localStorage.setItem('open-workbench.v1',JSON.stringify({version:1,records:[]}))""")
        page.reload()
        page.get_by_role('heading',name='Find better work').wait_for()
        def storage_snapshot():
            return page.evaluate("""async () => ({
              local:JSON.stringify(localStorage),session:JSON.stringify(sessionStorage),cookies:document.cookie,
              dbs:typeof indexedDB.databases==='function' ? await indexedDB.databases():null,
              caches:typeof caches!=='undefined'?await caches.keys():null,
              writes:window.privateStorageCalls.slice()
            })""")
        before=storage_snapshot()
        # This app must not use IndexedDB or Cache Storage; equality alone would
        # miss writes into pre-existing databases/caches. Fail closed in Chromium.
        assert before['dbs']==[] and before['caches']==[]
        requests.clear()
        page.get_by_role('button',name='CV & Job Comparison').click()
        page.locator('#draft-notes summary').click()
        page.locator('#draft-job summary').click()
        page.get_by_role('heading',name='Prototype — fictional text only').wait_for()
        page.set_viewport_size({'width':390,'height':844})
        pfield=page.get_by_label('Fictional profile notes')
        jfield=page.get_by_label('Fictional job description')
        export=page.get_by_role('button',name='Download local draft')
        clear=page.get_by_role('button',name='Clear private workspace')
        assert export.is_disabled()
        assert pfield.get_attribute('autocomplete')=='off'
        assert pfield.get_attribute('spellcheck')=='false'
        pfield.fill(profile);jfield.fill(job)
        assert page.locator('#private-xss').count()==0
        assert page.evaluate('Boolean(window.privateExecuted)') is False
        assert page.evaluate('document.documentElement.scrollWidth === window.innerWidth')
        assert not export.is_disabled()
        assert storage_snapshot()==before
        assert not requests,requests

        # Invalid programmatic input is blocked without creating an outdated export.
        pfield.evaluate("(el)=>{el.value='x'.repeat(16001);el.dispatchEvent(new Event('input',{bubbles:true}));}")
        assert export.is_disabled()
        page.get_by_text('Use text within the private workspace limits.',exact=True).wait_for()
        pfield.fill(profile)
        jfield.focus();page.keyboard.press('Tab')
        assert export.evaluate('(el)=>document.activeElement===el')
        decisions.append(False);page.keyboard.press('Enter')
        assert len(downloads)==0
        assert pfield.input_value()==profile
        assert 'unencrypted' in prompts[-1]

        # Confirmed local export works even after the browser goes offline.
        ctx.set_offline(True)
        with page.expect_download() as dl:
            page.keyboard.press('Enter')
        download=dl.value
        assert download.suggested_filename=='open-workbench-local-draft.txt'
        expected='Open Workbench - local draft (not a completed CV)\n\nProfile notes\n'+profile+'\n\nJob text\n'+job+'\n'
        assert Path(download.path()).read_text(encoding='utf-8')==expected
        ctx.set_offline(False)
        assert not requests,requests
        assert storage_snapshot()==before

        # Cancelling navigation must preserve the draft; accepting must remove it.
        decisions.append(False)
        page.get_by_role('button',name='Application tracker').click()
        assert pfield.input_value()==profile
        page.get_by_role('button',name='Application tracker').click()
        page.get_by_role('heading',name='Application tracker').wait_for()
        assert page.locator('#private-profile').count()==0
        page.get_by_role('button',name='Data & privacy').click()
        with page.expect_download() as legacy:
            page.get_by_role('button',name='Export JSON backup').click()
        legacy_contents=Path(legacy.value.path()).read_text(encoding='utf-8')
        assert 'CANARY' not in legacy_contents
        assert storage_snapshot()==before

        page.get_by_role('button',name='CV & Job Comparison').click()
        page.locator('#draft-notes summary').click()
        page.locator('#draft-job summary').click()
        assert pfield.input_value()=='' and jfield.input_value()==''
        pfield.fill(profile)
        # Another same-origin tab must have no access via the app's private workspace.
        other=ctx.new_page()
        other.goto(url)
        other.get_by_role('button',name='CV & Job Comparison').click()
        assert other.get_by_label('Fictional profile notes').input_value()==''
        other.close()
        assert pfield.input_value()==profile
        # Clear control preserves draft when cancelled and clears it when confirmed.
        decisions.append(False);clear.click();assert pfield.input_value()==profile
        clear.focus();page.keyboard.press('Enter')
        assert pfield.input_value()=='' and jfield.input_value()==''
        assert export.is_disabled()
        assert pfield.evaluate('(el)=>document.activeElement===el')
        # Example mode cannot accidentally retain or export private text.
        pfield.fill(profile)
        decisions.append(False);page.get_by_role('button',name='Explore an example').click()
        assert pfield.input_value()==profile
        page.get_by_role('button',name='Explore an example').click()
        page.get_by_role('button',name='CV & Job Comparison').click()
        assert page.locator('#private-profile').count()==0
        page.get_by_role('button',name='Exit example').click()
        page.get_by_role('button',name='CV & Job Comparison').click()
        page.locator('#draft-notes summary').click()
        page.locator('#draft-job summary').click()
        assert pfield.input_value()==''

        # Direct lifecycle events exercise both handlers even when Playwright
        # disables Chromium's back/forward cache (fresh navigation is not proof).
        for event in ('pagehide','pageshow'):
            pfield.fill(profile);jfield.fill(job)
            assert not export.is_disabled()
            page.evaluate('(name)=>window.dispatchEvent(new Event(name))',event)
            assert pfield.input_value()=='' and jfield.input_value()=='' and export.is_disabled(), f'Lifecycle clearing failed: {event}'
            assert storage_snapshot()==before

        # Reload and history navigation clear the private form state.
        pfield.fill(profile);jfield.fill(job)
        page.reload()
        page.get_by_role('button',name='CV & Job Comparison').click()
        page.locator('#draft-notes summary').click()
        page.locator('#draft-job summary').click()
        assert pfield.input_value()=='' and jfield.input_value()==''
        pfield.fill(profile)
        page.goto(url+'?return=1')
        page.go_back()
        page.get_by_role('button',name='CV & Job Comparison').click()
        assert pfield.input_value()=='' and jfield.input_value()==''
        # Only the initial and deliberately requested local documents may have been requested.
        assert all(x in (url,url+'?return=1') for x in requests),requests
        assert 'CANARY' not in str(storage_snapshot())
        assert storage_snapshot()['local']==before['local']
        assert storage_snapshot()['dbs']==[] and storage_snapshot()['caches']==[]

        framed=ctx.new_page()
        framed.set_content('<iframe title="Embedded test" src="'+url+'"></iframe>')
        frame=framed.frame_locator('iframe')
        frame.get_by_role('button',name='CV & Job Comparison').click()
        frame.get_by_text('The private workspace does not accept input inside an embedded frame.').wait_for()
        assert frame.locator('#private-profile').count()==0
        assert not errors,errors
        browser.close()
        print('Synthetic private workspace browser checks passed.')
finally:
    server.shutdown()
    server.server_close()
