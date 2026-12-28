"""Synthetic consent and legacy tracker recovery regression tests."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json, unittest
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).parent
RECORD={'version':1,'records':[{'id':'fictional','title':'Existing fictional role','company':'Example','type':'job','stage':'Saved','followup':'','notes':'fictional note','source':''}]}
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_):pass
class TrackerOptIn(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
        Thread(target=cls.server.serve_forever,daemon=True).start()
        cls.url=f'http://127.0.0.1:{cls.server.server_port}/index.html'
        cls.p=sync_playwright().start();cls.browser=cls.p.chromium.launch(headless=True)
    @classmethod
    def tearDownClass(cls):
        cls.browser.close();cls.p.stop();cls.server.shutdown();cls.server.server_close()
    def setUp(self):
        self.ctx=self.browser.new_context(accept_downloads=True);self.page=self.ctx.new_page();self.page.set_default_timeout(3000)
        self.accept=False;self.dialogs=[];self.requests=[]
        self.page.on('dialog',self.answer)
        self.ctx.route('**/*',lambda r:r.continue_() if r.request.url==self.url else (self.requests.append(r.request.url),r.abort()))
        self.page.goto(self.url)
    def answer(self,d):
        self.dialogs.append(d.message)
        if self.accept:d.accept()
        else:d.dismiss()
    def tearDown(self):self.assertEqual(self.requests,[]);self.ctx.close()
    def raw(self):return self.page.evaluate("localStorage.getItem('open-workbench.v1')")
    def test_legacy_newline_ids_round_trip_and_target_exact_record(self):
        records=[dict(RECORD['records'][0],id='a\rb',title='Fictional CR'),
                 dict(RECORD['records'][0],id='a\nb',title='Fictional LF')]
        self.page.get_by_role('button',name='Data & privacy',exact=True).click()
        self.accept=True
        self.page.locator('#backup-file').set_input_files(
            {'name':'legacy.json','mimeType':'application/json','buffer':json.dumps({'version':1,'records':records}).encode()})
        expect(self.page.get_by_text('Backup restored.',exact=True)).to_be_visible()
        self.page.get_by_role('button',name='Application tracker',exact=True).click()
        row=self.page.locator('.entry').filter(has_text='Fictional CR')
        row.get_by_role('button',name='Edit',exact=True).click()
        expect(self.page.get_by_label('Opportunity title')).to_have_value('Fictional CR')
        self.page.get_by_label('Opportunity title').fill('Fictional CR edited')
        self.page.get_by_role('button',name='Save opportunity',exact=True).click()
        expect(row.get_by_role('heading',name='Fictional CR edited',exact=True)).to_be_visible()
        self.assertEqual(json.loads(self.raw())['records'][1],records[1])
        row.get_by_role('button',name='Delete',exact=True).click()
        expect(row).to_have_count(0)
        self.assertEqual(json.loads(self.raw())['records'],records[1:])

    def test_invalid_backup_fails_before_prompt_or_write(self):
        self.page.evaluate("v=>localStorage.setItem('open-workbench.v1',JSON.stringify(v))",RECORD)
        self.page.reload()
        self.page.get_by_role('button',name='Data & privacy',exact=True).click()
        original=self.raw()
        self.accept=True
        for contents,error in [
            (json.dumps(RECORD).encode().replace(b'fictional note',b'fictional \xffnote'),'valid UTF-8'),
            (b'{"version":1,"records":{}}','Invalid or oversized'),
            (json.dumps({'version':1,'records':RECORD['records']*2}).encode(),'Duplicate opportunity IDs')]:
            self.page.locator('#backup-file').set_input_files(
                {'name':'invalid.json','mimeType':'application/json','buffer':contents})
            expect(self.page.locator('#notice')).to_contain_text(error)
            self.assertEqual(self.dialogs,[])
            self.assertEqual(self.raw(),original)
            self.assertTrue(self.page.get_by_role('button',name='Enable tracker saving',exact=True).is_visible())

    def test_default_decline_and_explicit_enable(self):
        self.assertIsNone(self.raw());self.page.get_by_role('button',name='Application tracker',exact=True).click()
        self.page.get_by_role('button',name='Add opportunity',exact=True).click()
        self.assertFalse(self.page.locator('#editor').evaluate('(el)=>el.open'));self.assertIsNone(self.raw())
        self.assertIn('unencrypted',self.dialogs[-1].lower())
        self.accept=True;self.page.get_by_role('button',name='Enable tracker saving',exact=True).click()
        self.assertIsNone(self.raw());self.page.get_by_role('button',name='Add opportunity',exact=True).click()
        self.page.get_by_label('Opportunity title').fill('Fictional opportunity')
        self.page.get_by_role('button',name='Save opportunity',exact=True).click()
        self.page.get_by_role('heading',name='Fictional opportunity').wait_for()
        saved=self.raw();self.assertIn('Fictional opportunity',saved)
        self.page.get_by_role('button',name='Disable tracker saving',exact=True).click()
        self.assertEqual(self.raw(),saved);self.accept=False
        self.page.get_by_role('button',name='Add opportunity',exact=True).click()
        self.assertFalse(self.page.locator('#editor').evaluate('(el)=>el.open'));self.assertEqual(self.raw(),saved)
    def test_existing_records_survive_reload_read_and_export_without_enabling(self):
        self.page.evaluate("v=>localStorage.setItem('open-workbench.v1',JSON.stringify(v))",RECORD);self.page.reload()
        before=self.raw();self.page.get_by_role('button',name='Application tracker',exact=True).click()
        self.page.get_by_role('heading',name='Existing fictional role').wait_for()
        self.page.get_by_role('button',name='Edit',exact=True).click()
        self.assertFalse(self.page.locator('#editor').evaluate('(el)=>el.open'));self.assertEqual(self.raw(),before)
        self.page.get_by_role('button',name='Data & privacy',exact=True).click()
        with self.page.expect_download() as dl:self.page.get_by_role('button',name='Export JSON backup',exact=True).click()
        self.assertEqual(json.loads(Path(dl.value.path()).read_text()),RECORD);dl.value.delete();self.assertEqual(self.raw(),before)
    def test_restore_confirmation_explicitly_enables_unencrypted_saving(self):
        self.page.get_by_role('button',name='Data & privacy',exact=True).click()
        f={'name':'fictional.json','mimeType':'application/json','buffer':json.dumps(RECORD).encode()}
        self.page.locator('#backup-file').set_input_files(f);self.page.wait_for_function("() => document.querySelector('#backup-file').value === ''")
        self.assertIsNone(self.raw());self.assertIn('unencrypted',self.dialogs[-1].lower())
        self.accept=True;self.page.locator('#backup-file').set_input_files(f)
        self.page.get_by_text('Backup restored.').wait_for();self.assertEqual(json.loads(self.raw()),RECORD)
        self.assertEqual(self.page.get_by_role('button',name='Disable tracker saving',exact=True).count(),1)
    def test_enablement_is_per_tab_and_resets_on_reload(self):
        self.accept=True;self.page.get_by_role('button',name='Application tracker',exact=True).click()
        self.page.get_by_role('button',name='Enable tracker saving',exact=True).click()
        other=self.ctx.new_page();other.on('dialog',lambda d:d.dismiss());other.goto(self.url)
        other.get_by_role('button',name='Application tracker',exact=True).click()
        other.get_by_role('button',name='Add opportunity',exact=True).click();self.assertFalse(other.locator('#editor').evaluate('(el)=>el.open'))
        self.page.reload();self.page.get_by_role('button',name='Application tracker',exact=True).click()
        self.assertEqual(self.page.get_by_role('button',name='Enable tracker saving',exact=True).count(),1)
        self.assertIsNone(self.raw());other.close()
    def test_accepting_from_editor_updates_status_and_toggle_restores_focus(self):
        self.accept=True;self.page.get_by_role('button',name='Application tracker',exact=True).click()
        self.page.get_by_role('button',name='Add opportunity',exact=True).click()
        self.assertTrue(self.page.locator('#editor').evaluate('(el)=>el.open'))
        self.page.get_by_role('button',name='Cancel',exact=True).click()
        self.assertIn('enabled for this tab',self.page.locator('#screen').inner_text())
        self.page.get_by_role('button',name='Disable tracker saving',exact=True).click()
        self.assertTrue(self.page.get_by_role('button',name='Enable tracker saving',exact=True).evaluate('(el)=>document.activeElement===el'))
        self.assertIsNone(self.raw())
    def test_internal_write_refuses_without_enablement(self):
        result=self.page.evaluate("""async v=>{try{await persist(v);return 'unexpected save'}catch(e){return e.message}}""",RECORD)
        self.assertIn('Enable tracker saving',result);self.assertIsNone(self.raw())


    def test_corrupt_records_are_not_described_as_readable(self):
        corrupt='{"version":1,"records":['
        self.page.evaluate("v=>localStorage.setItem('open-workbench.v1',v)",corrupt);self.page.reload()
        self.page.get_by_role('button',name='Application tracker',exact=True).click()
        self.assertIn('saved data was not changed',self.page.locator('#screen').inner_text().lower())
        self.assertIn('could not be decoded',self.page.locator('#storage-warning').inner_text())
        self.assertEqual(self.raw(),corrupt)


    def test_pr19_tracker_clear(self):
        self.accept=True
        self.page.evaluate("v=>localStorage.setItem('open-workbench.v1',JSON.stringify(v))",RECORD)
        self.page.reload()
        def click(name):self.page.get_by_role('button',name=name,exact=True).click()
        click('Application tracker')
        self.page.locator('#search').fill('Existing')
        self.page.locator('#filter-stage').select_option('Saved')
        self.page.locator('#filter-type').select_option('job')
        click('Edit')
        self.page.get_by_label('Opportunity title').fill('Unsaved draft')
        self.page.evaluate("localStorage.setItem('open-workbench.v1','{}')")
        click('Save opportunity')
        expect(self.page.locator("#record-error")).to_contain_text("changed in another tab", timeout=3000)
        self.assertEqual(self.page.get_by_label('Opportunity title').input_value(),'Unsaved draft')
        self.page.locator('#cancel-editor').click()
        click('Data & privacy')
        click('Clear tracker records')
        self.page.get_by_text('changed in another tab',exact=False).filter(visible=True).first.wait_for()
        self.assertEqual(self.raw(),'{}')
        click('Application tracker')
        self.assertEqual(self.page.locator('#search').input_value(),'Existing')
        self.page.evaluate("v=>localStorage.setItem('open-workbench.v1',JSON.stringify(v))",RECORD)
        click('Data & privacy')
        click('Clear tracker records')
        self.page.get_by_text('Tracker records cleared from this browser.').wait_for()
        self.assertEqual(json.loads(self.raw())['records'],[])
        click('Application tracker')
        self.assertEqual(self.page.locator('#search').input_value(),'')
        for field in ['stage','type']:
            self.assertEqual(self.page.locator('#filter-'+field).input_value(),'all')
        self.assertEqual(self.page.locator('#record-error').text_content(),'')
        self.assertIsNone(self.page.evaluate('editing'))
        for name in ['title','company','notes']:
            self.assertEqual(self.page.locator('#record-form [name='+name+']').input_value(),'')

if __name__=='__main__':unittest.main()
