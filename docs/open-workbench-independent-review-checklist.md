<!-- coderabbit-ai-generated:v1 -->

# Open Workbench: independent review checklist

This package requests an independent review. The authors' synthetic checks and this checklist are not independent certification, participant validation or evidence of production readiness. Use fictional inputs only and an isolated browser profile; do not submit real CVs, personal information or documents to third parties.

## Architecture and data flow

The application builds a standalone `index.html` from local HTML, CSS and JavaScript. Guided and pasted CV facts, job text, confirmed evidence, associations, reports and learning choices live in the current tab's JavaScript objects and DOM. Explicit user actions can create unencrypted local downloads or open external links. The separate legacy application tracker persists version 1 data in browser `localStorage`; it can contain arbitrary text entered by the user. Read [the threat model](open-workbench-threat-model.md) for retention, trust boundaries and known limitations.

## Security-sensitive files

- `app.html`, `build.py`, `style.css`, `index.html`: CSP, delivery, navigation, UI and generated build.
- `core.js`, `ui.js`: legacy tracker schema and recovery, storage, navigation, links, private session and cleanup.
- `cv-model.js`, `cv-guide.js`, `cv-ui.js`: pasted text, confirmation, rendering and downloads.
- `job-model.js`, `job-ui.js`: extraction, offsets, evidence, stale assessment, reports and learning links.
- `test-security.py`, `test-private.py`, `test-hardening.py`, `test-cross-browser.py`, `test-guided-browser.py`, `test-job-audit.py`, `test-evidence-oracle.py`, `test-cv-browser.py`: synthetic security, lifecycle and workflow tests. Frozen data lives in `research/cv-fixtures-v1.json` and `research/job-pairs-v1.json`; do not change expected outcomes to make tests pass.

## Reproduce automated checks

Run from the repository root with Python 3, Node.js, Playwright 1.66.1 and installed browser engines. `pdftotext` from Poppler is required for the PDF fixtures. Install dependencies in an isolated environment according to the project README. The commands use local synthetic data; inspect and approve any dependency downloads according to your environment.

```sh
python3 build.py
node --check ui.js && node --check cv-model.js && node --check cv-ui.js && node --check cv-guide.js && node --check job-model.js && node --check job-ui.js
node --test test-core.cjs test-cv.cjs test-job.cjs research/validate-cv-fixtures.cjs research/validate-job-pairs.cjs
python3 test-security.py
python3 smoke-test.py
python3 test-private.py
python3 test-hardening.py
python3 test-job-browser.py
python3 test-job-audit.py
python3 test-evidence-oracle.py
python3 test-guided-browser.py
python3 test-cv-browser.py
python3 test-cross-browser.py --engine chromium
python3 test-cross-browser.py --engine firefox
python3 test-cross-browser.py --engine webkit
```

Build output should match the committed `index.html`. Compare source and output in a clean checkout. Browser checks require their engine binaries; an unavailable browser or dependency is not a pass. Observe browser request and storage instrumentation, and review tests for coverage gaps. The separate CI mutation check removes lifecycle handlers only in its disposable checkout; never run that destructive mutation against an uncommitted workspace.

## Privacy and security review

- [ ] Trace all private inputs through DOM and memory, confirmation, report, suspended review and cleanup. Test explicit clear, navigation, refresh, back/forward cache, multiple tabs, offline use, repeated sessions and injected errors. Identify where the browser or device can retain data.
- [ ] Verify no automatic CV, job, evidence or report transfer to the persistent tracker or network. Deliberately entering sensitive text into tracker free-text fields remains possible; assess whether disclosures and isolation meet the intended release boundary.
- [ ] Load synthetic legacy records with unknown fields and verify no silent change, exact recoverable local export where safe, canceled and confirmed replacement, stale tabs, oversized/malformed data and storage failures. Verify clear only affects the tracker key. Never use a real backup.
- [ ] Review escaping and validation for markup, untrusted instructions, control characters, prototype-sensitive keys, large text, filenames and URLs. Verify external links use safe schemes and do not carry private workflow content. Inspect all requests and offline behavior without testing third-party services intrusively.
- [ ] Review generated CSP and hosting response headers, HTTPS, origin separation, anti-framing headers, deployment integrity and logging policy. A meta CSP cannot establish `frame-ancestors`; no deployment review is implied by local tests.
- [ ] Review dependency licenses, pinned actions, test-tool and browser provenance, updates, and absence of paid or external runtime services.
- [ ] Test limiting vs supporting evidence, negation, alternatives, incomplete credentials and durations; change facts or evidence and attempt to use a stale report. Confirm that suggestions do not become unreviewed qualification claims.

## Manual accessibility protocol — outstanding

Record application commit, OS, browser/version, viewport, zoom, assistive technology, scenario, steps, expected/observed result, screenshots or de-identified notes and severity. Test the complete synthetic CV-to-report journey, including an error and recovery, at least as follows:

1. Use only Tab, Shift+Tab, Enter, Space and arrow keys. Verify logical order, visible focus on light and dark backgrounds, no keyboard trap, one-question navigation, focus after errors/re-rendering and restoration after dialogs. Operate each checkbox by its visible label and verify touch targets and spacing. Confirm links in prose are treated as inline targets when assessing WCAG 2.5.8.
2. With NVDA and current Firefox and/or Chrome on Windows, traverse headings and landmarks; check every input's accessible name, instruction, required/optional state and error. Change a selected evidence role and verify its assessment-reset status is announced. Confirm report structure, selection controls and checkbox states are announced without duplicate or missing context. Repeat with VoiceOver and Safari on macOS/iOS where available.
3. Use the browser's actual 200% and 400% zoom, 200% text resizing, WCAG text-spacing overrides, and a narrow mobile viewport. Check reflow, clipping, controls, orientation, scrolling, and whether content or function is lost. Check touchscreen target sizes and overlaps on a real device. CSS zoom tests do not substitute for browser zoom.
4. Inspect text and non-text contrast including focus indicators, selected states, errors, disabled controls and dark navigation in normal, high-contrast and forced-color settings. Automated axe tests returned incomplete contrast checks for `#private-profile`, `#private-job`, `#cv-guide-paste`, `#cv-guide-candidate` and `textarea[data-job-field="note"]`; targeted computed-color samples were 15.43:1 at 390px and 1280px, but reviewers must inspect actual states, backgrounds and boundaries.
5. Verify information and errors remain understandable without color, and record any blocker with the relevant WCAG 2.2 AA criterion. Do not claim conformance from these checks alone.

## Actual PDF protocol — outstanding across print engines

With a fictional profile containing multiple sections, long lines, accented and non-Latin characters, and enough entries for multiple pages, save a PDF locally in each available browser/OS. Open it in a trusted local viewer without upload. Compare every page and the selectable text copied into a local editor with the preview: order, characters, missing or duplicated content, clipping, blank pages and page breaks. Inspect reading order using actual assistive technology. Delete test copies according to local policy; browser downloads, clipboard and print spoolers may retain data. Do not infer commercial ATS compatibility or universal readability from fixture extraction.

## Questions for the independent reviewer

1. Can any normal or failure path copy private workflow data to persistent storage, a URL or a network request? Which browser/device exceptions remain?
2. Is exact legacy recovery safe and clear, including unsupported fields, malformed strings, concurrent tabs and explicit destructive replacement? Is allowing arbitrary tracker notes acceptable before release?
3. Do the evidence-role, incomplete-credential and duration safeguards prevent misleading claims without treating absent evidence as absent qualifications? Which adversarial examples still fail?
4. Are the five axe contrast incompletes and all relevant focus, target-size, screen-reader, mobile and native-zoom cases satisfactorily resolved?
5. What hosting headers, operational controls, independent sign-off and real-user evidence are required before a synthetic-only pilot or public release?
