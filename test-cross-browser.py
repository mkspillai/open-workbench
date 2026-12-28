"""Representative synthetic private workflow on a selected Playwright engine."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import argparse,json
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).parent
parser=argparse.ArgumentParser();parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium');args=parser.parse_args()
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/index.html'
try:
    with sync_playwright() as p:
        browser=getattr(p,args.engine).launch(headless=True)
        ctx=browser.new_context(viewport={'width':390,'height':844},accept_downloads=True)
        unexpected=[];errors=[]
        def guard(route):
            if route.request.url in (url,url+'?history=1'):route.continue_()
            else:unexpected.append(route.request.url);route.abort()
        ctx.route('**/*',guard)
        page=ctx.new_page();page.set_default_timeout(10000)
        page.on('dialog',lambda d:d.accept());page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url)
        def storage():
            return page.evaluate("""async()=>({local:JSON.stringify(localStorage),session:JSON.stringify(sessionStorage),cookies:document.cookie,
                dbs:typeof indexedDB.databases==='function'?await indexedDB.databases():null,caches:typeof caches!=='undefined'?await caches.keys():null})""")
        before=storage()
        page.get_by_role('button',name='CV & Job Comparison',exact=True).click()
        page.locator('#draft-notes summary').click()
        page.get_by_label('Fictional profile notes').fill('S4-CROSS-PROFILE')
        cv=page.locator('#cv-builder');job=page.locator('#job-review')
        def click(name):cv.get_by_role('button',name=name,exact=True).click()
        click('Start from scratch')
        for _ in range(5):click('Next')
        click('Confirm these details');click('Add a skill')
        page.get_by_label('What can you do that you could explain to someone?').fill('S4-CROSS-SKILL')
        click('Next');click('Confirm entry');click('Review my CV')
        page.get_by_label('I checked the preview and approve the content for export.').check()
        field=page.get_by_label('Fictional job description');posting='Required qualifications:\n- S4-CROSS-SKILL';field.fill(posting)
        job.get_by_role('button',name='Review job text').click();row=job.locator('fieldset').first
        row.get_by_label('Confirmed CV evidence').select_option('cv1');row.get_by_label('Role of selected entry 1').select_option('supporting')
        row.get_by_label('Your assessment').select_option('confirm');job.get_by_role('button',name='Show action report').click()
        assert 'Selected CV evidence [cv1]' in job.locator('#job-report').inner_text()
        row.get_by_label('Next action').select_option('clarify');row.get_by_label('Development plan choice').select_option('include')
        job.get_by_role('button',name='Show development plan').click();assert 'Clarify existing experience' in job.locator('#job-plan').inner_text()
        field.fill(posting+' changed');assert job.locator('fieldset').count()==0
        field.fill(posting);assert job.locator('fieldset').first.get_by_label('Your assessment').input_value()=='confirm'
        assert job.locator('fieldset').first.get_by_label('Development plan choice').input_value()=='undecided' and job.locator('#job-plan').inner_text()==''
        page.evaluate('window.print=()=>{}');click('Print / Save as PDF')
        assert 'S4-CROSS-SKILL' in page.locator('#cv-print').text_content()
        page.evaluate("window.dispatchEvent(new Event('afterprint'))");assert page.locator('#cv-print').text_content()==''
        offline='passed'
        try:ctx.set_offline(True)
        except Exception:offline='unsupported by test engine'
        if offline=='passed':
            with page.expect_download() as dl:click('Download CV text')
            assert 'S4-CROSS-SKILL' in Path(dl.value.path()).read_text(encoding='utf-8');dl.value.delete()
            ctx.set_offline(False)
        other=ctx.new_page();other.goto(url);other.get_by_role('button',name='CV & Job Comparison',exact=True).click()
        assert other.get_by_label('Fictional profile notes').input_value()=='';other.close()
        framed=ctx.new_page();framed.set_content('<iframe title="Synthetic frame" src="'+url+'"></iframe>')
        frame=framed.frame_locator('iframe');frame.get_by_role('button',name='CV & Job Comparison',exact=True).click()
        assert frame.locator('#private-profile').count()==0;framed.close()
        page.evaluate("window.dispatchEvent(new Event('pagehide'))")
        assert page.get_by_label('Fictional profile notes').input_value()=='' and field.input_value()==''
        assert page.evaluate('jobReviewState===null && cvMode==="" && !privateSession.hasText()')
        page.goto(url+'?history=1');page.go_back();page.get_by_role('button',name='CV & Job Comparison',exact=True).click()
        assert page.get_by_label('Fictional profile notes').input_value()==''
        assert storage()==before and not unexpected and not errors,(unexpected,errors)
        locks=page.evaluate("typeof navigator.locks !== 'undefined'")
        print('CROSS_BROWSER_RESULT '+json.dumps({'engine':args.engine,'version':browser.version,'workflow':'passed','offlineDownload':offline,'webLocksAvailable':locks,'indexedDbEnumeration':before['dbs'] is not None,'cacheEnumeration':before['caches'] is not None,'unexpectedRequests':len(unexpected)}))
        browser.close()
finally:server.shutdown();server.server_close()
