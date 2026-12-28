# Security policy

Open Workbench is an early alpha. The frozen CV and job-comparison candidate is for fictional testing only. No production support or response-time guarantee is offered.

## Report a vulnerability privately

Use GitHub's [private vulnerability reporting](https://github.com/mkspillai/open-workbench/security/advisories) and choose **Report a vulnerability**. Do not post exploitable details, private data or logs in a public issue or PR. Include the affected revision, environment, minimal fictional reproduction, observed impact, and possible remediation if known. Redact tokens, identity information and any third-party data.

If private reporting is unavailable, avoid publishing the details; ask the maintainer publicly for a private route without describing the vulnerability.

## Scope and responsible testing

Review your own local copy and isolated synthetic test environment only. Do not probe third-party services, other users' data or infrastructure, attempt service disruption, or test a live host without separate explicit permission. Stop immediately if sensitive information appears. No bounty or payment is promised.

See the [threat model](docs/open-workbench-threat-model.md) for actual data boundaries. The legacy tracker and downloaded files are not app-encrypted; device/browser features may retain data. Automated tests do not establish comprehensive privacy or security.

Maintainers should acknowledge reports, assess severity and affected versions, coordinate a fix and agree disclosure timing with the reporter. Do not publish a reporter's identity without permission. 
