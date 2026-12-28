# Contributing to Open Workbench

Open Workbench is an MIT-licensed, local-first career toolkit. We welcome honest reviews, reproducible bugs, accessibility feedback and focused patches. The current CV/job workflow is a fictional-data prototype, not a service for real applicants.

## Start here

- [Master roadmap](https://github.com/mkspillai/open-workbench/issues/10)
- [Independent reviewer recruitment](https://github.com/mkspillai/open-workbench/issues/24)
- [Development commands](README.md#development)
- [Threat model](docs/open-workbench-threat-model.md)
- [Independent review checklist](docs/open-workbench-independent-review-checklist.md)

Choose an existing issue or discuss the proposed change before implementing. Use a separate branch and a clean checkout. Keep changes small; explain the user benefit, scope, risks and test evidence. Do not alter the frozen integration candidate or expected fixture outcomes merely to get a passing test.

## Data and testing

Use fictional names, addresses such as candidate@example.invalid, jobs and records only. Never submit actual CVs, private correspondence, credentials, tokens, or personal/financial data in issues, patches, logs or screenshots. Use an isolated browser profile. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

Follow the README's build and test instructions; development uses Python and Node, plus Playwright and Poppler for relevant browser/PDF checks. Inspect the diff and confirm generated index.html matches its source. List commands actually run, results, environments, and any skipped checks. For UI changes cover keyboard, zoom, narrow screens and relevant user workflow failure paths. Automated checks cannot substitute for manual accessibility or privacy review.

Respect the MIT license and third-party licenses. Disclose material AI assistance when submitting a contribution and verify every change yourself. No fabricated review, user feedback, adoption metrics or security claims. No new paid services, tracking, or external runtime calls without prior maintainer agreement.

A passing check does not authorize merge or deployment. Maintainers retain release decisions; required approvals must come from eligible independent reviewers.
