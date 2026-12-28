# Volunteer quick start — Sprint 7.1 candidate

Review recruitment: https://github.com/mkspillai/open-workbench/issues/24

Exact frozen revision: `bdad8f6fef01276be2f93f03594b0bf46a749c71` (draft PR #23). Work locally, using fictional inputs only. No credentials, administrative access or third-party probing is needed.

To inspect the source in an isolated working directory:
```sh
git clone --no-checkout https://github.com/mkspillai/open-workbench.git open-workbench-review
cd open-workbench-review
git fetch origin integration/sprint-7-1
git checkout --detach bdad8f6fef01276be2f93f03594b0bf46a749c71
git rev-parse HEAD
git rev-parse HEAD:index.html
```
The expected index.html Git blob is `9c28cef7a24e8a90ac28efc183ec8289e0ec1d51`. On Windows, checkout line-ending conversion may change working-file bytes; check the Git blob as shown above, and do not rely on a transformed export as byte-identical evidence.

Read the existing [independent checklist](open-workbench-independent-review-checklist.md), [owner checks](release-owner-checklist.md), and [README](../README.md#development). Choose one area for an approximately 1–2 hour review: privacy/security, accessibility/PDF, or functional/evidence quality. Follow the documented tests relevant to your area; use a clean browser profile and do not enter actual personal information. Avoid any test that could affect other people or services.

Record revision, environment, steps, expected and actual outcome, severity, and what you did not test. Passing observations and limitations are equally useful. Submit non-sensitive findings via issue #24 or focused issues; vulnerability details go to https://github.com/mkspillai/open-workbench/security/advisories. Do not post sensitive logs. This review is voluntary; a report is not an endorsement or release approval.
