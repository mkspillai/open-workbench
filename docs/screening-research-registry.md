<!-- coderabbit-ai-generated:v1 -->

# Screening research registry and maintenance

Updated 28 December 2026 from public official pages; no candidate data was used. The structured runtime registry is `screeningSources` in `core.js`; `screeningRegistry(date)` marks dates outside each review window stale. Provider behavior describes that provider and configuration only. Claims are not universal screening rules or hiring guarantees.

| Provider and official source | Supported claim | Scope and limitations | Checked | Review due | Status |
|---|---|---|---|---|---|
| Greenhouse: [Unsuccessful resume parse](https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse) | Imported resumes can be parsed into candidate-profile fields, and parsing can fail. | Greenhouse Recruiting, when an organization uses the import feature; not evidence of every employer workflow. | 2026-12-28 | 2027-01-28 | verified |
| Greenhouse: [Auto-reject](https://support.greenhouse.io/hc/en-us/articles/360000653472-Auto-reject) | An organization can configure automatic rejection based on answers to application questions. | Optional organization-configured Greenhouse feature; the employer decides whether and how to use it. | 2026-12-28 | 2027-01-28 | verified |
| LinkedIn: [Advanced AI Search in Recruiter](https://www.linkedin.com/help/recruiter/answer/a9655028) | Recruiters can search with role requirements, filters and AI-assisted qualification summaries. | Specific LinkedIn Recruiter products and English settings; describes recruiter search of LinkedIn profiles, not a universal CV screening rule. | 2026-12-28 | 2027-01-28 | verified |

## Broad advice and unknowns

Use truthful facts, readable text and honest application answers. A keyword may help a recruiter find relevant information, but exact keywords do not establish qualification or guarantee discovery. An employer may use structured questions, parsing, recruiter searches, AI-assisted search or human review; the actual configuration, assessment order and whether a person reviews an individual application are unknown. LinkedIn's cited search describes recruiter search of LinkedIn profiles, not proof of how an employer evaluates a submitted CV. Greenhouse's rejection rule is optional and configured by the employer.

Lever's [candidate search page](https://help.lever.co/s/article/Searching-the-Database-for-Candidates) returned a JavaScript error shell on this check; its specific behavior is **unverified in this review**. No unsupported claim is attributed to it. Other vendors and inaccessible or retired pages remain unverified until their primary documentation can be examined. Research-backed examples do not reveal proprietary ranking, causation or a universal standard.

## Maintenance procedure

**Proposed role:** a screening research maintainer, to be appointed by the owner. At least monthly and after a significant provider, product, pricing, legal or source-page change, open every official source, confirm the exact claim, product tier, language and limits, and review independent sources where relevant. Record actual review dates and evidence; never advance a date merely because a URL responds or a task ran. Update the structured `core.js` registry and this document together, run registry and browser tests, and get another reviewer to inspect changes.

A source becomes stale after its `due` date or when the device clock predates the check. Show the stale warning and recheck before relying on the claim. If retrieval fails, record the failed attempt as **unverified**, retain the previous dated evidence without falsely refreshing it, and narrow or remove claims that are no longer supported. Trigger an out-of-cycle review on material provider changes. Links open only when a user activates them; do not send CV text, job descriptions or evidence to providers.
