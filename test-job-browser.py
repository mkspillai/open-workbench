"""Exercise synthetic job review, correction, export and privacy in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

root=Path(__file__).parent
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/index.html'
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
        ctx=browser.new_context(viewport={'width':390,'height':844},accept_downloads=True)
        requests=[]
        def route(r):
            requests.append(r.request.url)
            if r.request.url==url:r.continue_()
            else:r.abort()
        ctx.route('**/*',route)
        page=ctx.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.goto(url)
        page.get_by_role('button',name='CV & Job Comparison',exact=True).click()
        before=page.evaluate("JSON.stringify({local:localStorage,session:sessionStorage,cookies:document.cookie})")
        requests.clear()
        builder=page.locator('#cv-builder');review=page.locator('#job-review')
        builder.get_by_role('button',name='Start from scratch').click()
        builder.get_by_role('button',name='Use full editor',exact=True).click()
        page.get_by_label('I confirm the details above; blank fields will be omitted.').check()
        builder.get_by_role('button',name='Next',exact=True).click()
        builder.get_by_role('button',name='Next',exact=True).click()
        builder.get_by_role('button',name='Add skill',exact=True).click()
        page.get_by_label('Skill you can honestly describe').fill('Excel CANARY')
        page.get_by_label('These facts are accurate and can appear in my CV.').check()
        builder.get_by_role('button',name='Next',exact=True).click()
        page.get_by_label('I checked the preview and approve the content for export.').check()
        posting='Benefits:\n- Paid leave\n- Applicants must be authorized to work in the United States.\nRequired qualifications:\n- Excel experience required; SQL preferred.\n- <img id="job-xss" src="https://example.invalid/x" onerror="window.jobExecuted=true">'
        field=page.get_by_label('Fictional job description');field.fill(posting)
        review.get_by_role('button',name='Review job text').click()
        rows=review.locator('fieldset')
        assert rows.count()==3
        assert rows.nth(0).get_by_label('Priority').input_value()=='required'
        assert rows.nth(1).get_by_label('Priority').input_value()=='unclear'
        assert page.locator('#job-xss').count()==0 and not page.evaluate('Boolean(window.jobExecuted)')
        rows.nth(1).get_by_label('Your assessment').select_option('documented')
        review.get_by_role('button',name='Show action report').click()
        assert 'Select confirmed CV evidence' in review.locator('#job-error').inner_text()
        rows.nth(1).get_by_label('Confirmed CV evidence').select_option(index=1)
        assert rows.nth(1).get_by_label('Your assessment').input_value()=='unreviewed'
        rows.nth(1).get_by_label('Priority').select_option('preferred')
        rows.nth(1).get_by_label('Your assessment').select_option('documented')
        review.get_by_role('button',name='Show action report').click()
        assert 'Excel CANARY' in review.locator('#job-report').inner_text()
        with page.expect_download() as result:
            review.get_by_role('button',name='Download action report').click()
        report=Path(result.value.path()).read_text(encoding='utf-8')
        assert 'Excel CANARY' in report and 'Priority: Preferred' in report
        start=posting.index('Paid leave')
        field.evaluate('(el,range)=>el.setSelectionRange(range[0],range[1])',[start,start+len('Paid leave')])
        review.get_by_role('button',name='Add selected job text').click()
        assert review.locator('fieldset').count()==4
        assert 'Paid leave' in review.locator('fieldset').last.inner_text()
        review.get_by_role('button',name='Remove requirement 4').click()
        assert review.locator('fieldset').count()==3
        review.locator('fieldset').nth(1).get_by_label('Your assessment').select_option('missing')
        review.get_by_label('Requirement you want to learn for').select_option(label='Excel experience required; SQL preferred.')
        review.get_by_label('I have confirmed this is a skill I want to develop.').check()
        review.get_by_role('button',name='Find free study').click()
        assert review.locator('#job-learning').inner_text()
        field.fill(posting+' changed')
        assert review.locator('fieldset').count()==0
        review.get_by_role('button',name='Review job text').click()
        assert review.locator('fieldset').count()==3
        builder.get_by_role('button',name='Back',exact=True).click()
        assert review.locator('fieldset').count()==0
        builder.get_by_role('button',name='Next',exact=True).click()
        page.get_by_label('I checked the preview and approve the content for export.').check()
        review.get_by_role('button',name='Review job text').click()
        assert review.locator('fieldset').count()==3
        page.evaluate("window.dispatchEvent(new Event('pagehide'))")
        assert field.input_value()=='' and review.locator('fieldset').count()==0
        assert 'CANARY' not in page.locator('#screen').inner_text()
        assert not requests,requests
        assert page.evaluate("JSON.stringify({local:localStorage,session:sessionStorage,cookies:document.cookie})")==before
        assert not errors,errors
        page.get_by_role('button',name='Clear private workspace').click()
        assert field.input_value()=='' and review.locator('fieldset').count()==0
        browser.close()
        print('Synthetic job review and privacy checks passed.')
finally:
    server.shutdown();server.server_close()
