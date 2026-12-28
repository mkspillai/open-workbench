"""Replay the frozen synthetic oracle through the actual user-confirmed workflow.

Expected statuses are explicitly selected by the test, not inferred by the product.
Evidence references include positive and limiting facts; all remain user-selected.
"""
from collections import Counter
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).parent
profiles = json.loads((ROOT / 'research/cv-fixtures-v1.json').read_text())
pairs = json.loads((ROOT / 'research/job-pairs-v1.json').read_text())
assert profiles['syntheticOnly'] and pairs['syntheticOnly']
by_id = {profile['id']: profile for profile in profiles['profiles']}
status = {'documented': 'documented', 'transferable': 'transferable',
          'needs confirmation': 'confirm', 'not evidenced': 'missing'}
labels = {'documented': 'Demonstrated evidence', 'transferable': 'Transferable — confirm',
          'confirm': 'Uncertain — needs clarification', 'missing': 'No confirmed evidence'}
buttons = {'experience': 'Add work or volunteer role', 'projects': 'Add project',
           'education': 'Add education or training', 'skills': 'Add skill'}
counts = Counter()
missing_hints = []
missing_reference_hints = []

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/index.html'
try:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, args=['--no-sandbox'])
        context = browser.new_context(viewport={'width': 390, 'height': 844})
        requests = []
        def guard(route):
            if route.request.url == url: route.continue_()
            else:
                requests.append(route.request.url)
                route.abort()
        context.route('**/*', guard)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('dialog', lambda dialog: dialog.accept())
        page.goto(url)
        page.get_by_role('button', name='CV & Job Comparison', exact=True).click()
        builder = page.locator('#cv-builder')
        review = page.locator('#job-review')
        def click(name): builder.get_by_role('button', name=name, exact=True).click()
        def set_fields(fields):
            page.evaluate("""fields=>{for(const [key,value] of Object.entries(fields)){
                const el=document.getElementById(key);if(!el)throw Error('Missing '+key);
                el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));
            }}""", fields)
        def approve():
            for cb in builder.locator('[data-cv-confirm]').all(): cb.check()
        def storage():
            return page.evaluate("""async()=>({local:JSON.stringify(localStorage),session:JSON.stringify(sessionStorage),cookies:document.cookie,dbs:await indexedDB.databases(),caches:await caches.keys()})""")
        before = storage()
        for pair in pairs['pairs']:
            p = by_id[pair['profileId']]
            click('Start from scratch')
            click('Use full editor')
            identity = p['identity']
            set_fields({'identity.name': identity['name'], 'identity.email': identity['email'],
                        'identity.portfolio': identity.get('portfolio', ''),
                        'identity.locationPreference': identity.get('locationPreference', ''),
                        'target': p['target'], 'language': p['language']})
            approve(); click('Next')
            serial = 0
            refs = {}
            for groups in [('experience', 'projects'), ('education', 'skills')]:
                for group in groups:
                    for entry in p[group]:
                        click(buttons[group]); serial += 1
                        rid = 'cv' + str(serial)
                        refs[entry['id']] = rid
                        keys = (('title', 'organization', 'start', 'end', 'evidence')
                                if group in ('experience', 'projects') else
                                ('title', 'organization', 'date', 'status')
                                if group == 'education' else ('text',))
                        set_fields({rid + '.' + key: entry[key] for key in keys})
                approve(); click('Next')
            page.get_by_label('I checked the preview and approve the content for export.', exact=True).check()
            page.get_by_label('Fictional job description').fill(pair['postingText'])
            review.get_by_role('button', name='Review job text').click()
            actual = page.evaluate("""()=>jobReviewState.rows.map(r=>({span:r.sourceSpan,priority:r.designation,
                part:document.querySelector('#private-job').value.slice(r.start,r.end)}))""")
            assert len(actual) == len(pair['criteria']), (pair['id'], actual)
            for criterion in pair['criteria']:
                matches = [i for i, row in enumerate(actual) if row['span'] == criterion['sourceSpan']]
                assert len(matches) == 1, criterion['id']
                i = matches[0]
                assert actual[i]['part'] == criterion['sourceSpan'], criterion['id']
                assert actual[i]['priority'] == criterion['designation'], criterion['id']
                row = review.locator('fieldset').nth(i)
                assert row.get_by_label('Your assessment').input_value() == 'unreviewed', criterion['id']
                expected_refs = [refs[ref] for ref in criterion['evidenceRefs']]
                suggested = set(row.locator('[data-suggestion-id]').evaluate_all('(els)=>els.map(e=>e.dataset.suggestionId)'))
                # Check discovery before injecting the oracle's associations or answers.
                if criterion['id'] == 'J01.criterion.1':
                    assert refs['P01.project.1'] in suggested, 'event project suggestion missing'
                if criterion['id'] == 'J01.criterion.2':
                    # Overlapping "event" wording does not establish paid employment.
                    assert row.locator('[data-selected-for] li').count() == 0
                if criterion['expectedStatus'] in ('documented', 'transferable'):
                    counts['positive_cases'] += 1
                    counts['positive_refs'] += len(expected_refs)
                    counts['positive_cases_with_hint'] += int(bool(suggested.intersection(expected_refs)))
                    counts['positive_refs_with_hint'] += len(suggested.intersection(expected_refs))
                    if not suggested.intersection(expected_refs): missing_hints.append(criterion['id'])
                    missing_reference_hints.extend(criterion['id'] + ':' + ref for ref in criterion['evidenceRefs'] if refs[ref] not in suggested)
                elif suggested:
                    counts['uncertain_or_missing_cases_with_hint'] += 1
                for ref in expected_refs:
                    row.get_by_label('Confirmed CV evidence').select_option(ref)
                assert row.locator('[data-selected-for] li').count() == len(expected_refs), criterion['id']
                row.get_by_label('Your assessment').select_option(status[criterion['expectedStatus']])
                counts['references'] += len(expected_refs)
                counts['requirements'] += 1
            review.get_by_role('button', name='Show action report').click()
            error = review.locator('#job-error').inner_text()
            assert not error, (pair['id'], error)
            report = review.locator('#job-report').inner_text()
            for criterion in pair['criteria']:
                marker = 'Requirement: ' + criterion['sourceSpan'] + '\n'
                assert marker in report, criterion['id']
                block = report.split(marker, 1)[1].split('\nRequirement: ', 1)[0]
                assert 'Your assessment: ' + labels[status[criterion['expectedStatus']]] in block, criterion['id']
                for ref in criterion['evidenceRefs']:
                    assert 'Selected CV evidence [' + refs[ref] + ']:' in block, (criterion['id'], ref)
            page.get_by_role('button', name='Clear private workspace', exact=True).click()
            assert storage() == before, pair['id']
            counts['profiles'] += 1
        assert not requests, requests
        assert not errors, errors
        assert counts['profiles'] == 30 and counts['requirements'] == 91
        result = dict(counts, positive_cases_without_hint=missing_hints, positive_refs_without_hint=missing_reference_hints)
        print('EVIDENCE_ORACLE_RESULT ' + json.dumps(result, sort_keys=True))
        browser.close()
finally:
    server.shutdown(); server.server_close()
