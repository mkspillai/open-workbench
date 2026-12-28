"""Synthetic privacy, cleanup and tracker-boundary regression tests."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json,unittest
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).parent
TRACKER={'version':1,'records':[{'id':'synthetic-1','title':'Fictional application','company':'Example','type':'job','stage':'Saved','followup':'','notes':'non-sensitive example','source':''}]}
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_):pass

class Hardening(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
        Thread(target=cls.server.serve_forever,daemon=True).start()
        cls.url=f'http://127.0.0.1:{cls.server.server_port}/index.html'
        cls.playwright=sync_playwright().start()
        cls.browser=cls.playwright.chromium.launch(headless=True,args=['--no-sandbox'])
    @classmethod
    def tearDownClass(cls):
        cls.browser.close();cls.playwright.stop();cls.server.shutdown();cls.server.server_close()
    def setUp(self):
        self.context=self.browser.new_context(viewport={'width':390,'height':844},accept_downloads=True)
        self.page=self.context.new_page();self.page.set_default_timeout(3000)
        self.accept=True;self.prompts=[];self.requests=[]
        self.page.on('dialog',self.decide)
        def route(r):
            if r.request.url==self.url:r.continue_()
            else:self.requests.append(r.request.url);r.abort()
        self.context.route('**/*',route);self.page.goto(self.url)
    def decide(self,d):
        self.prompts.append(d.message)
        if self.accept:d.accept()
        else:d.dismiss()
    def tearDown(self):
        self.assertEqual(self.requests,[]);self.context.close()
    def seed(self):
        self.page.evaluate("v=>{localStorage.setItem('open-workbench.v1',JSON.stringify(v));localStorage.setItem('unrelated.synthetic','keep');}",TRACKER)
        self.page.reload()
    def private_profile(self):
        self.page.get_by_role('button',name='CV & Job Comparison',exact=True).click()
        self.page.locator('#draft-notes summary').click()
        self.page.locator('#draft-job summary').click()
        self.page.get_by_label('Fictional profile notes').fill('S4-PROFILE-CANARY')
        self.page.get_by_label('Fictional job description').fill('Required qualifications:\n- S4-JOB-CANARY')
        cv=self.page.locator('#cv-builder');cv.get_by_role('button',name='Start from scratch',exact=True).click();cv.get_by_role('button',name='Use full editor',exact=True).click()
        self.page.get_by_label('I confirm the details above; blank fields will be omitted.').check()
        cv.get_by_role('button',name='Next',exact=True).click();cv.get_by_role('button',name='Next',exact=True).click();cv.get_by_role('button',name='Add skill',exact=True).click()
        self.page.get_by_label('Skill you can honestly describe').fill('S4-CV-CANARY');self.page.get_by_label('These facts are accurate and can appear in my CV.').check()
        cv.get_by_role('button',name='Next',exact=True).click();self.page.get_by_label('I checked the preview and approve the content for export.').check()
        self.page.locator('#job-review').get_by_role('button',name='Review job text').click()
    def test_render_exception_does_not_stop_private_cleanup(self):
        self.private_profile()
        result=self.page.evaluate("""()=>{const original=jobRender;jobRender=()=>{throw Error('synthetic rendering failure')};
          const url=URL.createObjectURL(new Blob(['synthetic']));privateDownloads.add(url);let threw=false;
          try{clearPrivate()}catch(e){threw=true}finally{jobRender=original}
          return {threw,profile:document.querySelector('#private-profile').value,job:document.querySelector('#private-job').value,
            privateText:privateSession.hasText(),cv:JSON.stringify(cvDraft),jobState:jobReviewState,jobDom:document.querySelector('#job-review').textContent,
            cvDom:document.querySelector('#cv-builder').textContent,print:document.querySelector('#cv-print').textContent,urls:privateDownloads.size};}""")
        self.assertFalse(result['threw']);self.assertFalse(result['privateText']);self.assertEqual(result['profile'],'');self.assertEqual(result['job'],'')
        self.assertIsNone(result['jobState']);self.assertEqual(result['urls'],0)
        for field in ('cv','jobDom','cvDom','print'):self.assertNotIn('CANARY',result[field])
        self.assertIn('reload or close',self.page.locator('#private-error').inner_text())
    def test_failed_download_revocation_is_retained_for_retry(self):
        self.private_profile()
        result=self.page.evaluate("""()=>{const original=URL.revokeObjectURL;const u=URL.createObjectURL(new Blob(['synthetic']));privateDownloads.add(u);
          URL.revokeObjectURL=()=>{throw Error('synthetic revoke failure')};clearPrivate();const pending=privateDownloads.size;
          const warning=document.querySelector('#private-error').textContent;URL.revokeObjectURL=original;clearPrivate();
          return {pending,warning,remaining:privateDownloads.size};}""")
        self.assertEqual(result['pending'],1);self.assertIn('reload or close',result['warning']);self.assertEqual(result['remaining'],0)
    def test_private_flow_does_not_enter_tracker_or_backup(self):
        self.seed();before=self.page.evaluate("localStorage.getItem('open-workbench.v1')")
        self.private_profile()
        row=self.page.locator('#job-review fieldset').first
        row.get_by_label('Confirmed CV evidence').select_option('cv1');row.get_by_label('Your assessment').select_option('documented')
        self.page.locator('#job-review').get_by_role('button',name='Show action report').click()
        self.assertEqual(self.page.evaluate("localStorage.getItem('open-workbench.v1')"),before)
        self.page.get_by_role('button',name='Data & privacy',exact=True).click()
        with self.page.expect_download() as dl:self.page.get_by_role('button',name='Export JSON backup',exact=True).click()
        raw=Path(dl.value.path()).read_text();self.assertNotIn('CANARY',raw);self.assertEqual(json.loads(raw),TRACKER)
        dl.value.delete();self.assertEqual(self.page.evaluate("localStorage.getItem('open-workbench.v1')"),before)
    def test_tracker_disclosure_and_unexpected_private_editor_guard(self):
        self.page.get_by_role('button',name='Application tracker',exact=True).click()
        self.assertIn('unencrypted',self.page.locator('#screen').inner_text().lower())
        self.page.get_by_role('button',name='Add opportunity',exact=True).click()
        self.assertIn('unencrypted',self.page.locator('#editor').inner_text().lower())
        self.page.get_by_role('button',name='Cancel',exact=True).click()
        self.page.get_by_role('button',name='CV & Job Comparison',exact=True).click()
        self.page.evaluate('openEditor(null)')
        self.assertFalse(self.page.locator('#editor').evaluate('(el)=>el.open'))
        self.page.evaluate("document.querySelector('#record-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))")
        self.assertIsNone(self.page.evaluate("localStorage.getItem('open-workbench.v1')"))
    def test_tracker_clear_is_explicit_and_preserves_unrelated_data(self):
        self.seed();before=self.page.evaluate("localStorage.getItem('open-workbench.v1')")
        self.page.get_by_role('button',name='Data & privacy',exact=True).click()
        clear=self.page.get_by_role('button',name='Clear tracker records',exact=True)
        self.assertEqual(clear.count(),1)
        self.accept=False;clear.click();self.assertEqual(self.page.evaluate("localStorage.getItem('open-workbench.v1')"),before)
        self.accept=True;clear.click()
        self.page.get_by_text('Tracker records cleared from this browser.').wait_for()
        self.assertEqual(self.page.evaluate("JSON.parse(localStorage.getItem('open-workbench.v1'))"),{'version':1,'records':[]})
        self.assertEqual(self.page.evaluate("localStorage.getItem('unrelated.synthetic')"),'keep')
        self.assertIn('backup',self.prompts[-1].lower())
    def test_stale_tab_cannot_clear_changed_tracker(self):
        self.seed();other=self.context.new_page();other.goto(self.url)
        self.page.get_by_role('button',name='Data & privacy',exact=True).click()
        changed={**TRACKER,'records':[dict(TRACKER['records'][0],notes='changed in another tab')]}
        other.evaluate("v=>localStorage.setItem('open-workbench.v1',JSON.stringify(v))",changed)
        self.page.get_by_role('button',name='Clear tracker records',exact=True).click()
        self.page.get_by_text('Saved records changed in another tab. Reload before making changes.').wait_for()
        self.assertEqual(other.evaluate("JSON.parse(localStorage.getItem('open-workbench.v1'))"),changed)
        other.close()
    def test_bounded_job_review_rejects_excess_without_losing_previous_review(self):
        self.private_profile()
        lines=['- Fictional requirement %02d '%i+'x'*90 for i in range(80)]
        posting='Required qualifications:\n'+'\n'.join(lines)
        field=self.page.get_by_label('Fictional job description');field.fill(posting)
        review=self.page.locator('#job-review');review.get_by_role('button',name='Review job text').click()
        self.assertEqual(review.locator('fieldset').count(),80)
        field.fill(posting+'\n- One extra requirement')
        review.get_by_role('button',name='Review job text').click()
        self.assertIn('up to 80 criteria',review.locator('#job-error').inner_text())
        field.fill(posting,timeout=15000)
        self.assertEqual(review.locator('fieldset').count(),80)
    def test_unrecognized_tracker_fields_block_writes_and_export_original(self):
        extended={**TRACKER,'records':[dict(TRACKER['records'][0],legacyExtra='S4-PRESERVE-METADATA-😀')]}
        raw=json.dumps(extended,indent=2,ensure_ascii=False)
        self.page.evaluate("raw=>localStorage.setItem('open-workbench.v1',raw)",raw);self.page.reload()
        self.assertIn('fields this version does not recognize',self.page.locator('#storage-warning').inner_text())
        self.page.get_by_role('button',name='Application tracker',exact=True).click()
        self.page.get_by_role('button',name='Add opportunity',exact=True).click()
        self.assertFalse(self.page.locator('#editor').evaluate('(el)=>el.open'))
        self.page.get_by_role('button',name='Data & privacy',exact=True).click()
        self.page.get_by_role('button',name='Clear tracker records',exact=True).click()
        self.assertEqual(self.page.evaluate("localStorage.getItem('open-workbench.v1')"),raw)
        downloads=[];self.page.on('download',lambda d:downloads.append(d.suggested_filename))
        self.accept=False;self.page.get_by_role('button',name='Export JSON backup',exact=True).click()
        self.assertEqual(downloads,[]);self.assertEqual(self.page.evaluate("localStorage.getItem('open-workbench.v1')"),raw)
        self.accept=True
        with self.page.expect_download() as dl:self.page.get_by_role('button',name='Export JSON backup',exact=True).click()
        self.assertEqual(Path(dl.value.path()).read_text(),raw)
        self.assertIn('unencrypted',self.prompts[-1].lower());dl.value.delete()
        self.assertEqual(self.page.evaluate("localStorage.getItem('open-workbench.v1')"),raw)
        self.page.locator('#backup-file').set_input_files({'name':'fictional-known.json','mimeType':'application/json','buffer':json.dumps(TRACKER).encode()})
        self.page.get_by_text('Backup restored.').wait_for()
        self.assertIn('extra fields',self.prompts[-1].lower())
        self.assertEqual(self.page.evaluate("JSON.parse(localStorage.getItem('open-workbench.v1'))"),TRACKER)
    def test_original_export_rejects_malformed_unicode_without_changing_storage(self):
        self.page.evaluate("""()=>{const raw='{"version":1,"records":[],"extra":"'+String.fromCharCode(0xd800)+'"}';localStorage.setItem('open-workbench.v1',raw);}""")
        self.page.reload();self.page.get_by_role('button',name='Data & privacy',exact=True).click()
        downloads=[];self.page.on('download',lambda d:downloads.append(d.suggested_filename))
        self.page.get_by_role('button',name='Export JSON backup',exact=True).click()
        self.page.get_by_text('Original tracker data contains unsupported Unicode; no file was exported. Keep the browser data and seek help before replacing it.').wait_for()
        self.assertEqual(downloads,[])
        self.assertTrue(self.page.evaluate("localStorage.getItem('open-workbench.v1').includes(String.fromCharCode(0xd800))"))
    def test_unrecognized_backup_fields_are_not_silently_discarded(self):
        self.seed();before=self.page.evaluate("localStorage.getItem('open-workbench.v1')")
        self.page.get_by_role('button',name='Data & privacy',exact=True).click()
        extended={**TRACKER,'records':[dict(TRACKER['records'][0],legacyExtra='S4-PRESERVE-METADATA')]}
        self.page.locator('#backup-file').set_input_files({'name':'fictional.json','mimeType':'application/json','buffer':json.dumps(extended).encode()})
        self.page.get_by_text('Backup includes fields this version cannot preserve. No records were changed.').wait_for()
        self.assertEqual(self.page.evaluate("localStorage.getItem('open-workbench.v1')"),before)

if __name__=='__main__':unittest.main()
