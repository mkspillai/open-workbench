"""Synthetic end-to-end checks for the guided CV and pasted-fact workflow."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import unittest
import subprocess
import tempfile
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).parent

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass

class GuidedCV(unittest.TestCase):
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
        self.context=self.browser.new_context(viewport={'width':390,'height':844})
        self.requests=[];self.errors=[]
        def guard(route):
            if route.request.url==self.url:route.continue_()
            else:self.requests.append(route.request.url);route.abort()
        self.context.route('**/*',guard)
        self.page=self.context.new_page();self.page.set_default_timeout(3000)
        self.accept_dialogs=True
        self.page.on('dialog',lambda d:d.accept() if self.accept_dialogs else d.dismiss())
        self.page.on('pageerror',lambda e:self.errors.append(str(e)))
        self.page.goto(self.url)
        self.storage=self.snapshot()
        self.page.get_by_role('button',name='CV & Job Comparison',exact=True).click()
        self.cv=self.page.locator('#cv-builder');self.job=self.page.locator('#job-review')

    def tearDown(self):
        self.assertEqual(self.requests,[])
        self.assertEqual(self.errors,[])
        self.assertEqual(self.snapshot(),self.storage)
        self.context.close()

    def snapshot(self):
        return self.page.evaluate("""async()=>({local:JSON.stringify(localStorage),session:JSON.stringify(sessionStorage),cookies:document.cookie,dbs:await indexedDB.databases(),caches:await caches.keys()})""")
    def click(self,name): self.cv.get_by_role('button',name=name,exact=True).click()
    def next(self):
        self.assertEqual(self.cv.locator('[data-cv-field]').count(),1)
        self.click('Next')
        self.assertTrue(self.cv.locator('#cv-step-title').evaluate('(el)=>document.activeElement===el'))
    def header(self,context='unspecified',goal='',name='',email=''):
        self.page.get_by_label('Which situation is closest to yours?').select_option(context);self.next()
        self.page.get_by_label('What kind of work are you interested in? (optional)').fill(goal);self.next()
        self.page.get_by_label('What name would you like on the CV? (optional)').fill(name);self.next()
        self.page.get_by_label('How can someone contact you by email? (optional)').fill(email);self.next()
        self.next();self.click('Confirm these details')
    def start(self,**kwargs):
        self.click('Start from scratch');self.header(**kwargs)
    def add_activity(self,project,title,action,organization='',start='',end='',method='',outcome=''):
        self.click('Add a project or informal activity' if project else 'Add work or volunteering')
        for label,value in [('What would you call this activity?',title),('Who was the activity for? (optional)',organization),('When did you start? (optional)',start),('When did you finish? (optional)',end),('What did you actually do? (optional)',action),('How did you do it? (optional)',method),('What happened as a result? (optional)',outcome)]:
            self.page.get_by_label(label).fill(value);self.next()
        self.click('Confirm entry')
    def add_education(self,title,status):
        self.click('Add education or training')
        self.page.get_by_label('What course, training or qualification would you like to include?').fill(title);self.next()
        self.next();self.next()
        self.page.get_by_label('What is its status?').select_option(status);self.next()
        self.click('Confirm entry')
    def preview(self):
        self.click('Review my CV')
        self.page.get_by_label('I checked the preview and approve the content for export.').check()
    def report(self,posting,evidence='cv1',status='documented'):
        self.page.get_by_label('Fictional job description').fill(posting)
        self.job.get_by_role('button',name='Review job text').click()
        row=self.job.locator('fieldset').first
        self.assertEqual(row.get_by_label('Your assessment').input_value(),'unreviewed')
        row.get_by_label('Confirmed CV evidence').select_option(evidence)
        row.get_by_label('Your assessment').select_option(status)
        self.job.get_by_role('button',name='Show action report').click()
        return row

    def test_dashboard_tasks_and_reflow(self):
        page=self.page
        for width in (320,390,768,1440):
            page.set_viewport_size({'width':width,'height':844})
            page.get_by_role('button',name='Overview',exact=True).click()
            self.assertEqual(page.locator('.metrics').count(),0)
            self.assertEqual(page.locator('.task').count(),7)
            self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
            page.get_by_role('button',name='Create a CV',exact=True).click()
            self.assertTrue(self.cv.locator('#cv-step-title:focus').is_visible())
            self.assertTrue(page.locator('#private-profile').is_hidden())
            self.assertTrue(page.locator('#private-job').is_hidden())
            self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
        for title,target in [('Develop my skills','learning'),('Track applications','tracker'),
                             ('Check a work opportunity','check'),('Calculate freelance earnings','evaluate')]:
            page.get_by_role('button',name='Overview',exact=True).click()
            page.get_by_role('button',name=title,exact=True).click()
            self.assertEqual(page.locator('nav [aria-current=page]').get_attribute('data-view'),target)
        page.get_by_role('button',name='Overview',exact=True).click()
        page.get_by_role('button',name='Improve an existing CV',exact=True).click()
        self.assertTrue(page.get_by_label('Fictional CV text or career notes').is_visible())

    def test_fresh_revisit_progress(self):
        def progress(step,label):
            bar=self.cv.locator('progress')
            self.assertEqual(bar.get_attribute('max'),'3')
            self.assertEqual(bar.get_attribute('value'),str(step))
            self.assertIn(f'Step {step} of 3 · {label}',self.cv.inner_text())
        self.start()
        self.click('Add a skill')
        self.page.get_by_label('What can you do that you could explain to someone?').fill('Scheduling')
        self.next();self.click('Confirm entry')
        progress(2,'Your entries')
        self.click('Review pasted lines')
        progress(2,'Review notes')
        self.page.get_by_label('Fictional CV text or career notes').fill('Fictional scheduling')
        self.click('Review pasted lines')
        progress(2,'Review notes')
        self.click('Finish reviewing lines')
        progress(2,'Your entries')
        self.click('Review my CV')
        progress(3,'Preview')

    def test_job_first_keyboard_round_trip(self):
        page=self.page
        downloads=[]
        page.on('download',lambda d:downloads.append(d))
        for width in (320,390,768,1440):
            page.set_viewport_size({'width':width,'height':844})
            def activate(label):
                page.get_by_role('button',name=label,exact=True).press('Enter')
            def focused(selector):
                self.assertTrue(page.locator(selector+':focus').is_visible(),selector)
                self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= innerWidth'),width)
            activate('Overview');activate('Compare my CV with a job')
            focused('#private-job')
            text='Required: Scheduling'
            page.keyboard.insert_text(text)
            activate('Start or review my CV')
            focused('[data-action="cv-start:fresh"]')
            self.start(name='Fictional Candidate')
            self.click('Add a skill')
            page.get_by_label('What can you do that you could explain to someone?').fill('Scheduling')
            self.next();self.click('Confirm entry')
            self.click('Review my CV')
            self.assertTrue(self.cv.locator('#cv-compare').is_disabled())
            page.get_by_label('I checked the preview and approve the content for export.').press('Space')
            page.keyboard.press('Tab');focused('#cv-compare')
            page.keyboard.press('Enter');focused('[data-job-action="analyze"]')
            self.assertEqual(page.locator('#private-job').input_value(),text)
            self.report(text)
            self.assertIn('Scheduling',self.job.locator('#job-report').inner_text())
            activate('Start or review my CV');focused('#cv-step-title')
            activate('Edit personal details')
            self.header(name='Fictional Revision');self.preview()
            activate('Continue to job comparison')
            focused('[data-job-action="analyze"]')
            self.assertEqual(page.locator('#private-job').input_value(),text)
            self.assertEqual(self.job.locator('[data-job-action="download"]').count(),0)
            self.assertIn('previous review is paused',self.job.inner_text())
        self.assertEqual(downloads,[])

    def test_job_first_edit_and_reapprove(self):
        page=self.page
        page.get_by_role('button',name='Overview',exact=True).click()
        page.get_by_role('button',name='Compare my CV with a job',exact=True).click()
        job=page.locator('#private-job')
        self.assertTrue(page.locator('#private-job:focus').is_visible())
        job.fill('Required: Scheduling')
        page.locator('#draft-job summary').click()
        self.assertTrue(job.is_hidden())
        self.start(name='Fictional Candidate')
        self.click('Add a skill')
        page.get_by_label('What can you do that you could explain to someone?').fill('Scheduling')
        self.next();self.click('Confirm entry');self.preview()
        self.assertTrue(job.is_visible())
        self.assertEqual(job.input_value(),'Required: Scheduling')
        self.click('Edit personal details')
        self.assertEqual(self.cv.locator('progress').get_attribute('value'),'1')
        self.next();self.click('Skip for now')
        name=self.page.get_by_label('What name would you like on the CV? (optional)')
        self.assertEqual(name.input_value(),'Fictional Candidate')
        name.fill('Fictional Revision')
        self.click('Back');self.next()
        self.assertEqual(name.input_value(),'Fictional Revision')
        for _ in range(3):self.next()
        self.click('Confirm these details');self.click('Review my CV')
        self.assertIn('Fictional Revision',self.cv.locator('.cv-preview').inner_text())
        self.assertTrue(self.cv.locator('#cv-download').is_disabled())
        self.click('Edit CV entries')
        self.assertIn('Scheduling',self.cv.inner_text())

    def test_first_job_project_flows_to_confirmed_evidence(self):
        self.assertTrue(self.page.evaluate("Boolean(document.querySelector('#cv-builder').compareDocumentPosition(document.querySelector('#private-profile')) & Node.DOCUMENT_POSITION_FOLLOWING)"))
        self.assertIn('lost when you leave, clear or reload',self.cv.inner_text())
        self.start(context='early-career',goal='Entry-level event helper')
        self.add_activity(True,'Community event project','Helped organize a sign-in table',method='A paper checklist',outcome='Visitors knew where to go')
        self.preview()
        text=self.cv.locator('.cv-preview').inner_text()
        self.assertIn('trusted local viewer',self.cv.inner_text())
        self.assertIn('local text editor',self.cv.inner_text())
        self.assertIn('PDF accessibility tags may be missing',self.cv.inner_text())
        self.assertIn('Helped organize a sign-in table',text);self.assertIn('Visitors knew where to go',text)
        self.assertNotIn('%',text);self.assertNotIn('Completed',text)
        with self.page.expect_download() as downloaded:self.click('Download CV text')
        self.assertIn('Helped organize a sign-in table',Path(downloaded.value.path()).read_text())
        downloaded.value.delete()
        self.page.evaluate('window.print=()=>{}');self.click('Print / Save as PDF')
        with tempfile.TemporaryDirectory() as tmp:
            pdf=Path(tmp)/'fictional-guided.pdf';self.page.pdf(path=str(pdf),prefer_css_page_size=True)
            extracted=subprocess.check_output(['pdftotext',str(pdf),'-'],text=True)
            self.assertIn('Helped organize a sign-in table',extracted)
        self.report('Required qualifications:\n- Organize a sign-in table.')
        self.assertIn('Selected CV evidence [cv1]',self.job.locator('#job-report').inner_text())

    def test_experienced_professional_keeps_dates_and_evidence(self):
        self.start(context='experienced',name='Fictional Candidate')
        self.add_activity(False,'Operations associate','Prepared weekly reports','Example Cooperative','2018','2025',method='Spreadsheet')
        self.preview();text=self.cv.locator('.cv-preview').inner_text()
        self.assertIn('2018 – 2025',text);self.assertIn('Prepared weekly reports',text)

    def test_career_changer_can_describe_transferable_experience(self):
        self.start(context='transition',goal='Office support')
        self.add_activity(False,'Retail team member','Answered customer questions')
        self.preview();self.assertIn('Answered customer questions',self.cv.locator('.cv-preview').inner_text())
        self.report('Required qualifications:\n- Communicate with customers.',status='transferable')
        self.assertIn('Transferable — confirm',self.job.locator('#job-report').inner_text())

    def test_gap_requires_no_sensitive_explanation(self):
        self.start(context='transition')
        self.add_activity(False,'Volunteer helper','Sorted donated books',start='2015',end='2017')
        self.add_activity(True,'Community project','Organized donated supplies',start='2024',end='2025')
        self.preview();text=self.cv.locator('.cv-preview').inner_text()
        self.assertIn('2015 – 2017',text);self.assertIn('2024 – 2025',text)
        self.assertNotIn('gap explanation',text.lower())

    def test_incomplete_education_is_not_promoted_to_completed(self):
        self.start(context='early-career');self.add_education('Fictional degree course','in-progress');self.preview()
        text=self.cv.locator('.cv-preview').inner_text()
        self.assertIn('In progress',text);self.assertNotIn('Completed',text)
        row=self.report('Required qualifications:\n- Completed degree.')
        self.assertIn('In-progress study alone cannot confirm',self.job.locator('#job-error').inner_text())
        row.get_by_label('Your assessment').select_option('partial')
        self.job.get_by_role('button',name='Show action report').click()
        self.assertIn('does not establish a completed credential',self.job.locator('#job-report').inner_text())

    def test_pasted_text_is_corrected_confirmed_and_unsupported_lines_skipped(self):
        self.click('Use existing CV notes')
        self.page.get_by_label('Fictional CV text or career notes').fill('Volunteer event helper\nI led 99 people\n<img id="paste-xss" src=x onerror="window.pasteExecuted=true">')
        self.click('Review pasted lines')
        self.page.get_by_label('Correct this line before using it').fill('Community volunteer helper')
        self.click('Choose how to use this line');self.click('Project or informal activity');self.click('Confirm and add this detail')
        self.click('Skip this line');self.click('Skip this line')
        self.header(context='early-career');self.preview()
        text=self.cv.locator('.cv-preview').inner_text()
        self.assertIn('Community volunteer helper',text);self.assertNotIn('99 people',text);self.assertNotIn('paste-xss',text)
        self.assertEqual(self.page.locator('#paste-xss').count(),0)
        self.assertFalse(self.page.evaluate('Boolean(window.pasteExecuted)'))

    def test_pasted_detail_is_appended_and_requires_entry_reconfirmation(self):
        self.click('Use existing CV notes')
        self.page.get_by_label('Fictional CV text or career notes').fill('Community volunteer\nSet out chairs')
        self.click('Review pasted lines');self.click('Choose how to use this line');self.click('Project or informal activity');self.click('Confirm and add this detail')
        self.click('Choose how to use this line');self.click('Detail for an existing activity');self.click('Community volunteer');self.click('Confirm and add this detail')
        self.header();self.assertIn('needs review',self.cv.inner_text())
        self.click('Review my CV');self.assertIn('confirm your details and every entry',self.cv.locator('#cv-feedback').inner_text())
        self.cv.get_by_role('button',name='Edit Projects or informal experience: Community volunteer').click()
        for _ in range(7):self.next()
        self.click('Confirm entry');self.preview()
        text=self.cv.locator('.cv-preview').inner_text()
        self.assertIn('Community volunteer',text);self.assertIn('Set out chairs',text)
        self.report('Required qualifications:\n- Set out chairs.')
        self.assertIn('[cv1]',self.job.locator('#job-report').inner_text())

    def test_changed_source_cannot_silently_transfer_old_line(self):
        self.click('Use existing CV notes');self.page.get_by_label('Fictional CV text or career notes').fill('Original fictional line')
        self.click('Review pasted lines');self.page.locator('#draft-notes summary').click();self.page.get_by_label('Fictional profile notes').fill('Changed fictional line')
        self.click('Choose how to use this line')
        self.assertIn('pasted text changed',self.cv.locator('#cv-feedback').inner_text())
        self.click('Edit pasted text');self.assertIn('Changed fictional line',self.page.get_by_label('Fictional CV text or career notes').input_value())
        self.click('Review pasted lines');self.assertIn('Changed fictional line',self.cv.inner_text())

    def test_required_entry_can_be_skipped_and_completed_later(self):
        self.start();self.click('Add a skill');self.click('Skip for now')
        self.click('Confirm entry')
        self.assertIn('Check the entry name',self.cv.locator('#cv-feedback').inner_text())
        self.click('Back')
        self.page.get_by_label('What can you do that you could explain to someone?').fill('Organizing supplies')
        self.next();self.click('Confirm entry');self.preview()
        self.assertIn('Organizing supplies',self.cv.locator('.cv-preview').inner_text())

    def test_combined_description_limit_explains_how_to_recover(self):
        self.start();self.click('Add a project or informal activity')
        self.page.get_by_label('What would you call this activity?').fill('Fictional project');self.next()
        for _ in range(3):self.next()
        self.page.get_by_label('What did you actually do? (optional)').fill('x'*1990);self.next()
        self.page.get_by_label('How did you do it? (optional)').fill('checklist');self.next();self.next()
        self.assertIn('together must fit within 2,000 characters',self.cv.inner_text())
        self.click('Confirm entry');self.assertIn('Go back and shorten',self.cv.locator('#cv-feedback').inner_text())
        self.click('Back');self.click('Back')
        self.page.get_by_label('How did you do it? (optional)').fill('');self.next();self.next()
        self.click('Confirm entry');self.preview()
        self.assertIn('Fictional project',self.cv.locator('.cv-preview').inner_text())

    def test_cancelled_editor_switch_preserves_unadded_paste_edit(self):
        self.click('Use existing CV notes');self.page.get_by_label('Fictional CV text or career notes').fill('Original fictional line')
        self.click('Review pasted lines');self.page.get_by_label('Correct this line before using it').fill('Corrected fictional line')
        self.click('Edit pasted text');self.accept_dialogs=False;self.click('Use full editor')
        self.assertTrue(self.page.get_by_label('Fictional CV text or career notes').is_visible())
        self.click('Continue without pasted text');self.header();self.click('Review pasted lines')
        self.assertEqual(self.page.get_by_label('Correct this line before using it').input_value(),'Corrected fictional line')

    def test_pasted_fact_can_be_added_later_without_replacing_confirmed_cv(self):
        self.start();self.add_activity(False,'Fictional work','Sorted supplies')
        self.click('Review pasted lines')
        self.page.get_by_label('Fictional CV text or career notes').fill('Organizing schedules')
        self.click('Review pasted lines');self.click('Choose how to use this line');self.click('Skill');self.click('Confirm and add this detail')
        self.assertIn('Your experience, learning and skills',self.cv.inner_text())
        self.assertIn('Fictional work — confirmed',self.cv.inner_text())
        self.assertIn('Organizing schedules — confirmed',self.cv.inner_text())
        self.preview();text=self.cv.locator('.cv-preview').inner_text()
        self.assertIn('Sorted supplies',text);self.assertIn('Organizing schedules',text)

    def test_editing_confirmed_cv_suspends_old_job_assessment(self):
        self.start();self.add_activity(True,'Community project','Sorted books');self.preview()
        self.report('Required qualifications:\n- Sort books.')
        self.assertIn('[cv1]',self.job.locator('#job-report').inner_text())
        self.click('Back to your entries')
        self.cv.get_by_role('button',name='Edit Projects or informal experience: Community project').click()
        for _ in range(4):self.next()
        self.page.get_by_label('What did you actually do? (optional)').fill('Sorted supplies instead')
        for _ in range(3):self.next()
        self.click('Confirm entry');self.preview()
        self.assertEqual(self.job.locator('fieldset').count(),0)
        self.assertIn('previous review is paused',self.job.inner_text())
        self.click('Back to your entries')
        self.cv.get_by_role('button',name='Edit Projects or informal experience: Community project').click()
        for _ in range(4):self.next()
        self.page.get_by_label('What did you actually do? (optional)').fill('Sorted books')
        for _ in range(3):self.next()
        self.click('Confirm entry');self.preview()
        row=self.job.locator('fieldset').first
        self.assertEqual(row.get_by_label('Your assessment').input_value(),'documented')
        self.assertEqual(row.locator('[data-selected-for="0"] li').count(),1)

    def test_focus_contrast_and_checkbox_label_target(self):
        self.page.set_viewport_size({'width':1280,'height':844})
        self.start();self.click('Add a skill')
        self.page.get_by_label('What can you do that you could explain to someone?').fill('Fictional scheduling')
        self.next();self.click('Confirm entry');self.click('Review my CV')
        checkbox=self.page.get_by_label('I checked the preview and approve the content for export.')
        label=checkbox.locator('..');box=label.bounding_box()
        self.assertGreaterEqual(box['height'],24)
        label.click(position={'x':5,'y':23});self.assertTrue(checkbox.is_checked())
        self.page.keyboard.press('Tab')
        self.page.locator('#draft-notes summary').press('Enter')
        self.assertTrue(self.page.locator('#private-profile').is_visible())
        field=self.page.get_by_label('Fictional profile notes');field.focus()
        self.assertEqual(field.evaluate('(el)=>getComputedStyle(el).outlineColor'),'rgb(17, 99, 71)')
        nav=self.page.get_by_role('button',name='CV & Job Comparison',exact=True);nav.focus()
        self.assertEqual(nav.evaluate('(el)=>getComputedStyle(el).outlineColor'),'rgb(94, 185, 154)')

    def test_keyboard_completion_focus_and_zoom(self):
        self.cv.get_by_role('button',name='Start from scratch',exact=True).focus()
        self.page.keyboard.press('Enter')
        self.page.evaluate("document.documentElement.style.fontSize='200%'")
        title=self.cv.locator('#cv-step-title')
        self.assertEqual(title.evaluate('(el)=>getComputedStyle(el).outlineColor'),'rgb(17, 99, 71)')
        self.assertEqual(title.evaluate('(el)=>getComputedStyle(el).outlineWidth'),'3px')
        def tab_to(label):
            for _ in range(80):
                if self.page.evaluate('(label)=>document.activeElement?.getAttribute("aria-label")===label || document.activeElement?.textContent.trim()===label || Boolean(document.activeElement?.labels?.[0]?.textContent.trim().startsWith(label))',label):return
                self.page.keyboard.press('Tab')
            self.fail('Could not reach '+label+' by keyboard')
        for _ in range(5):
            tab_to('Next')
            self.assertEqual(self.page.evaluate('getComputedStyle(document.activeElement).outlineColor'),'rgb(17, 99, 71)')
            self.page.keyboard.press('Enter')
        tab_to('Confirm these details');self.page.keyboard.press('Enter')
        tab_to('Add a skill');self.page.keyboard.press('Enter')
        self.page.keyboard.press('Tab');self.page.keyboard.type('Organizing schedules')
        tab_to('Next');self.page.keyboard.press('Enter')
        tab_to('Confirm entry');self.page.keyboard.press('Enter')
        tab_to('Review my CV');self.page.keyboard.press('Enter')
        self.assertIn('Organizing schedules',self.cv.locator('.cv-preview').inner_text())
        tab_to('I checked the preview and approve the content for export.');self.page.keyboard.press('Space')
        tab_to('Continue to job comparison');self.page.keyboard.press('Enter')
        self.assertTrue(self.page.locator('#private-job:focus').is_visible())
        tab_to('Fictional job description');self.page.keyboard.insert_text('Required qualifications:\n- Organizing schedules.')
        tab_to('Review job text');self.page.keyboard.press('Enter')
        tab_to('Confirmed CV evidence');self.page.keyboard.press('ArrowDown')
        tab_to('Your assessment');self.page.keyboard.press('ArrowDown')
        tab_to('Show action report');self.page.keyboard.press('Enter')
        self.assertIn('Selected CV evidence [cv1]',self.job.locator('#job-report').inner_text())
        self.assertTrue(self.page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'))

    def test_simulated_200_percent_zoom_reflows_guided_preview(self):
        self.page.set_viewport_size({'width':780,'height':844})
        self.page.evaluate("document.body.style.zoom='2'")
        self.start();self.click('Add a skill')
        self.page.get_by_label('What can you do that you could explain to someone?').fill('Organizing supplies')
        self.next();self.click('Confirm entry');self.preview()
        self.assertIn('Organizing supplies',self.cv.locator('.cv-preview').inner_text())
        self.assertTrue(self.page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'))

    def test_control_boundaries_have_non_text_contrast(self):
        def contrast(locator):
            return locator.evaluate("""el=>{
              const s=getComputedStyle(el),parse=x=>x.match(/\\d+/g).slice(0,3).map(Number),lum=rgb=>{
                const c=rgb.map(x=>x/255).map(x=>x<=0.04045?x/12.92:Math.pow((x+0.055)/1.055,2.4));
                return .2126*c[0]+.7152*c[1]+.0722*c[2];};
              const a=lum(parse(s.borderTopColor)),b=lum(parse(s.backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
            }""")
        self.assertGreaterEqual(contrast(self.page.locator('#private-profile')),3)
        self.assertGreaterEqual(contrast(self.page.get_by_role('button',name='Clear private workspace')),3)
        self.page.get_by_role('button',name='Data & privacy',exact=True).click()
        self.assertGreaterEqual(contrast(self.page.get_by_role('button',name='Clear tracker records')),3)


if __name__=='__main__':unittest.main()
