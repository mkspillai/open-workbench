# Open Workbench

A free, MIT-licensed, local-first browser toolkit for people seeking jobs and freelance work. **Early alpha (0.1.0).** No paid API, account, installation or tracking service required.

## Try it

Download the standalone [index.html](index.html) from the repository and open it in a modern browser supporting Web Locks (writes require a secure context such as HTTPS or localhost). The synthetic example mode is separate from your saved records. You can also open it with a local static server.

## What works today

- **Freelance calculator:** gross project pay less entered platform fees and expenses; total hours include delivery and unpaid admin/bidding. Compare estimated effective hourly earnings with your own target. No taxes, exchange-rate conversion, refunds or guarantees; all figures use one selected currency.
- **Opportunity check:** explicit Yes/No/Not sure answers for five warning signs, with verification steps. It does not certify employers, identify scams automatically or perform a background check. See [FTC job scams guidance](https://consumer.ftc.gov/articles/job-scams).
- **Application tracker:** add, edit, filter and delete job/freelance opportunities, track stages, add follow-up dates and optional notes, and export/restore validated JSON backups.
- **Free learning advisor (prototype):** curated official course links matched locally to topic, course language, experience and two explicitly selected countries. Free tuition is distinguished from free completion awards; no profile storage or external inference. No paid courses are listed. Details and catalog maintenance: [LEARNING_CATALOG.md](LEARNING_CATALOG.md).
- **Private workspace (synthetic-only safety prototype):** bounded fictional text is held only while the private view is open; deliberate departure/reset asks before discarding. Reload or close clears the session. Local draft download is explicit and unencrypted; no actual CV workflow yet. Do not enter real personal data before the privacy gate is verified.
- **Example mode:** isolated synthetic entries; your saved records are unchanged.

The app does not search job boards, match resumes, generate proposals, send applications, predict hiring, collect information about applicants, verify businesses, or make employment decisions. Those are potential extensions only after validation with real users. It never asks for passwords or API keys.

## Privacy

Legacy tracker records are stored in browser local storage, not transmitted to a server. The separate private workspace uses memory and visible form fields only, with no tracker migration or persistence. Use a trusted device; browser/OS features, extensions, crash recovery, downloads or sync may retain information outside application control. Local storage and exported JSON are not app-encrypted; avoid sensitive data or credentials. Save backups securely. Clearing browser data or changing devices/origins may remove access. Corrupt or changed storage blocks ordinary writes. If saved data is unreadable but storage can be accessed, a valid backup can be restored only after explicit confirmation and a locked comparison against the original raw value. Cancellation, invalid backups, inaccessible storage and failed writes do not intentionally replace the prior value. Writes are serialized with the Web Locks API and rejected if a different tab changed the saved records since this tab loaded. Exports verify the current raw value under the same cooperative lock; stale tabs must reload before exporting. Example mode does not offer personal backup export or restore. Browsers without Web Locks cannot change records, but a fresh, readable snapshot can still be exported through a synchronous read. Backups are point-in-time snapshots, not a guarantee against later edits. Version 1 accepts at most 1,000 validated records, each with bounded text fields (notes up to 3,000 UTF-16 code units); import and compact export share a 25,000,000-byte UTF-8 limit. This accommodates all valid record shapes including escaped text and legacy pretty-printed backups. Browser storage quota is separate and can be much lower; a restore may still fail on a device without sufficient storage, preserving the prior value. Keep the backup file until restore succeeds. Follow-up dates must be blank or real calendar dates from year 0001 through 9999. Older backups containing year 0000 are rejected; keep the original backup and correct the invalid follow-up date (or make it blank) in a separate copy before restoring. Unreadable browser data is never silently replaced; recovery requires a valid backup and explicit confirmation. This protects cooperating tabs running this version on the same origin, not older versions or other scripts modifying storage.

The standalone page uses a hash-based Content Security Policy restricting network connections, embedding of resources, workers and arbitrary scripts. The private workspace refuses input when framed; hosted anti-framing headers will need verification at release. Local draft export is unencrypted and clearing the workspace cannot remove a downloaded file. Explicit user-clicked external reference/listing links open third-party sites; their privacy policies apply. GitHub hosting, if enabled, may receive normal page-request information.

## Development

Requires Python 3 and Node.js; no runtime dependencies.

```sh
python3 build.py
node --test test-core.cjs
# Optional real Chromium smoke test with Playwright installed:
python3 smoke-test.py
python3 test-private.py
# Synthetic research fixtures (no real applicant info):
node --test research/validate-cv-fixtures.cjs research/validate-job-pairs.cjs
```

Never commit actual job applicant data, private URLs, employer records or credentials. Synthetic fixtures only. Check generated HTML consistency and tests before opening a PR.

## Pilot

We welcome specific, honest usability feedback and reproducible bug reports from genuine users. Test with the example mode first. Please do not include resumes, contact details, private correspondence or bank/account data in public issues. Free core access is the starting principle; no commercial features or commitments currently exist.

MIT license.
