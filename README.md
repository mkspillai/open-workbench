# Open Workbench

A free, MIT-licensed, local-first browser toolkit for people seeking jobs and freelance work. **Early alpha (0.1.0).** No paid API, account, installation or tracking service required.

## Try it

Download the standalone [index.html](index.html) from the repository and open it in a modern browser supporting Web Locks (writes require a secure context such as HTTPS or localhost). The synthetic example mode is separate from your saved records. You can also open it with a local static server.

## What works today

- **Freelance calculator:** gross project pay less entered platform fees and expenses; total hours include delivery and unpaid admin/bidding. Compare estimated effective hourly earnings with your own target. No taxes, exchange-rate conversion, refunds or guarantees; all figures use one selected currency.
- **Opportunity check:** explicit Yes/No/Not sure answers for five warning signs, with verification steps. It does not certify employers, identify scams automatically or perform a background check. See [FTC job scams guidance](https://consumer.ftc.gov/articles/job-scams).
- **Application tracker:** add, edit, filter and delete job/freelance opportunities, track stages, add follow-up dates and optional notes, and export/restore validated JSON backups.
- **Free learning advisor (prototype):** curated official course links matched locally to topic, course language, experience and two explicitly selected countries. Free tuition is distinguished from free completion awards; no profile storage or external inference. No paid courses are listed. Details and catalog maintenance: [LEARNING_CATALOG.md](LEARNING_CATALOG.md).
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:67489be53befb2f7653ad675de35078aa59ae702a7a74fc396d4d9e0d39bea94 -->

- **Private workspace (synthetic-only safety prototype):** fictional CV facts and job text stay in the current session. A guided CV preview, plain-text check, user-reviewed job requirements and local action report are available for testing. The learning catalog can be opened from a user-confirmed learning need. Leaving, clearing or reloading discards the draft; exports are unencrypted. Do not enter real personal data before the integrated privacy and pilot gates are complete.

<!-- /coderabbit-ai-generated:v1 -->
- **Example mode:** isolated synthetic entries; your saved records are unchanged.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4ab97f5d60a6b79a5349e0c3424d61a480a7c97b3f3f9f52c882fe3a91af6e8c -->

The prototype does not search job boards, automatically decide whether a candidate is qualified, generate proposals, send applications, predict hiring, verify businesses, or make employment decisions. Job evidence classifications are chosen by the user. The private workflow remains for fictional testing and must be validated before real-user use. The app never asks for passwords or API keys.

<!-- /coderabbit-ai-generated:v1 -->

## Privacy

Legacy tracker records are stored in browser local storage, not transmitted to a server. The separate private workspace uses memory and visible form fields only, with no tracker migration or persistence. Use a trusted device; browser/OS features, extensions, crash recovery, downloads or sync may retain information outside application control. Local storage and exported JSON are not app-encrypted; avoid sensitive data or credentials. Save backups securely. Clearing browser data or changing devices/origins may remove access. Corrupt or changed storage blocks ordinary writes. If saved data is unreadable but storage can be accessed, a valid backup can be restored only after explicit confirmation and a locked comparison against the original raw value. Cancellation, invalid backups, inaccessible storage and failed writes do not intentionally replace the prior value. Writes are serialized with the Web Locks API and rejected if a different tab changed the saved records since this tab loaded. Exports verify the current raw value under the same cooperative lock; stale tabs must reload before exporting. Example mode does not offer personal backup export or restore. Browsers without Web Locks cannot change records, but a fresh, readable snapshot can still be exported through a synchronous read. Backups are point-in-time snapshots, not a guarantee against later edits. Version 1 accepts at most 1,000 validated records, each with bounded text fields (notes up to 3,000 UTF-16 code units); import and compact export share a 25,000,000-byte UTF-8 limit. This accommodates all valid record shapes including escaped text and legacy pretty-printed backups. Browser storage quota is separate and can be much lower; a restore may still fail on a device without sufficient storage, preserving the prior value. Keep the backup file until restore succeeds. Follow-up dates must be blank or real calendar dates from year 0001 through 9999. Older backups containing year 0000 are rejected; keep the original backup and correct the invalid follow-up date (or make it blank) in a separate copy before restoring. Unreadable browser data is never silently replaced; recovery requires a valid backup and explicit confirmation. This protects cooperating tabs running this version on the same origin, not older versions or other scripts modifying storage.

The standalone page uses a hash-based Content Security Policy restricting network connections, embedding of resources, workers and arbitrary scripts. The private workspace refuses input when framed; hosted anti-framing headers will need verification at release. Local draft export is unencrypted and clearing the workspace cannot remove a downloaded file. Explicit user-clicked external reference/listing links open third-party sites; their privacy policies apply. GitHub hosting, if enabled, may receive normal page-request information.

## Development

Requires Python 3 and Node.js; no runtime dependencies.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a555915f1b4c589142cae945aa444796f660e0830d1ac300e8a9d43a8e0d43c2 -->

```sh
python3 build.py
node --test test-core.cjs test-cv.cjs test-job.cjs research/validate-cv-fixtures.cjs research/validate-job-pairs.cjs
python3 test-security.py
# Browser tests require Playwright and the selected browser binaries:
python3 smoke-test.py
python3 test-private.py
python3 test-hardening.py
python3 test-tracker-opt-in.py
node catalog-export.cjs --check
python3 test-cross-browser.py --engine chromium
python3 test-cross-browser.py --engine firefox
python3 test-cross-browser.py --engine webkit
python3 test-job-browser.py
python3 test-job-audit.py
python3 test-evidence-oracle.py
# The guided and CV export checks also require Poppler pdftotext:
python3 test-guided-browser.py
python3 test-cv-browser.py
```

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c750dfab6ac22b1fa9c102a96378ee7a2f0d5d95d808a86a36b1536cb9dad881 -->

Tracker saving requires explicit unencrypted-storage consent for the current tab and resets on reload. Existing records remain readable and exportable without enabling saving; a confirmed restore also enables saving for that tab. Disabling saving does not delete stored records. Tracker records containing fields this version does not recognize are protected from normal writes. Export the readable original before explicitly replacing it with a compatible backup. Some corrupt, oversized or malformed originals cannot be exported by the app; preserve the original browser data. Tracker notes remain unencrypted and can contain whatever a user enters.

Backup import requires valid UTF-8 JSON and validates the full structure before requesting replacement. Legacy IDs are preserved exactly through tracker edit and delete controls, including IDs containing nested punctuation or internal line breaks. Invalid backups leave existing records and the saving preference unchanged.

CI runs the full Chromium suite plus representative Firefox and WebKit workflows on separate jobs. Static checks enforce the expected CSP directives and generated script hashes, including rejecting unexpected script/style element directives. The generated HTML is reproducible. Hosted response security, native PDF and screen-reader checks remain separate release requirements.

<!-- /coderabbit-ai-generated:v1 -->

See the [threat model](docs/open-workbench-threat-model.md) and [independent review checklist](docs/open-workbench-independent-review-checklist.md) for data flows, known limitations and outstanding manual checks. The [screening registry](docs/screening-research-registry.md), [learning catalog](docs/verified-learning-resource-catalog.md) and [future pathways proposal](docs/career-pathways-architecture.md) record source dates, current unknowns and maintenance responsibilities.

<!-- /coderabbit-ai-generated:v1 -->

Never commit actual job applicant data, private URLs, employer records or credentials. Synthetic fixtures only. Check generated HTML consistency and tests before opening a PR.

## Pilot

We welcome specific, honest usability feedback and reproducible bug reports from genuine users. Test with the example mode first. Please do not include resumes, contact details, private correspondence or bank/account data in public issues. Free core access is the starting principle; no commercial features or commitments currently exist.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1264532e0fcb9376dbc5a8f41e3c44216b468cb30cf70044060844cd9feac62b -->

## Integration and release

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:689c674d3c7fa951b72103fb022bb8dc7b638fefee8e67827a7f61545ee7c98f -->

Use [PR #23](https://github.com/mkspillai/open-workbench/pull/23) as the single cumulative integration into `main`. Review the layers in order (#1 → #9 → #20 → #17 → #18 → #21 → #19), then the previous cumulative candidate (#22) and the Sprint 7/7.1 changes. Keep these eight earlier PRs as review records; do not merge them separately or retarget them.

Before owner approval, confirm that pushing or merging will not deploy the app, resolve review findings, and verify passing push and pull request checks for the cumulative branch. Check that the proposed merge tree matches the reviewed candidate. Repeat these checks if the base or head changes. Once approved, use a merge commit to preserve the original history; do not squash or rebase.

Integration does not authorize a pilot or public release. Use fictional data only. Follow the [independent review checklist](docs/open-workbench-independent-review-checklist.md), [manual checks](docs/release-owner-checklist.md) and [novice pilot protocol](docs/novice-pilot-protocol.md). Obtain separate owner authorization and participant consent before testing with novices.

<!-- /coderabbit-ai-generated:v1 -->

Public release also requires the roadmap's privacy, security, hosting and user-value gates and authorization. See [the master roadmap](https://github.com/mkspillai/open-workbench/issues/10) for current status.

MIT license.

<!-- /coderabbit-ai-generated:v1 -->
