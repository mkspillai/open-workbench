# M03-R: Synthetic CV benchmark input

Canonical scope and benchmark protocol: [issue #16](https://github.com/mkspillai/open-workbench/issues/16). This branch contains research-only files and is based on integrated PR #9 commit 274c6860da0c3d55e0cba15f97fac26bb8b22db5. It does not change application code.

## Dataset

`cv-fixtures-v1.json` contains 30 fictional profiles, 20 English and 10 Spanish, 28 employment records, 21 project records, 10 education records and 72 skill entries. All names are explicitly fictional, email addresses use the reserved example.invalid domain, and all organizations are invented. The example location preference is not a statement about a real person. There are no real CVs, contact details, employers or credentials.

Run the standalone validator (Node.js, no dependencies):

    node --test research/validate-cv-fixtures.cjs

The fixture was validated directly in a JavaScript execution environment before and after committing. The Node test file is provided for subsequent local/CI runs; no Node execution or PDF test has been performed yet.

## Ground truth and evaluation

Fixture facts are the oracle, independent of future renderer output. `truthConstraints` and `workAuthorization` are test metadata, not resume text. Do not expose them as CV content automatically. `target` may be used for recommendations, never a claimed previous job title. Identity portfolio/location preference are optional facts; location preference must not be confused with physical location or work authorization. Education status "in-progress" must not be rendered as a completed qualification.

For each template, export every present approved identity, employment, education, project and skill fact, with consistent dates and correct field associations. Maintain the reverse chronological order of employment; project entries follow the fixture ordering. Empty sections can be omitted. All three variants must retain the same evidence; only emphasis/order may vary. Expected section order:

- A chronological: identity, experience, projects, education, skills.
- B early-career: identity, education, projects, skills, experience.
- C hybrid/transition: identity, skills, projects, experience, education.

Within each role, project or education group, title, organization, dates and evidence must remain associated with the right record. An extractor returning all text but interleaving elements from separate roles fails. The exact group heading text and localized date rendering will be locked before actual benchmark runs; compare normalized whitespace and canonical Unicode, not accent-stripped tokens. Check both field recovery and order in actual PDF outputs. Do not count the fixture validator as an export or ATS result.

Use negative controls (image-only PDF and intentionally interleaved ordering) to confirm the local checker detects those failures, and render actual pages to inspect clipping and legibility. P30 is designed for long content and multi-page stress; actual page count remains to be verified. Use source-specific employer file instructions first; do not claim commercial ATS certification. DOCX is conditional, not implemented by this checkpoint.

## Status

- 30 ground-truth profiles created and remote contents verified.
- 701 direct JavaScript assertions passed against persisted data (191 distinct stable field IDs; structure, chronology, privacy and edge-case coverage).
- 0 actual template PDF outputs; 0 extraction results. No applicant data or commercial ATS access.
- M06 fictional job-pair labels and matcher tests still pending.
- M04 privacy gate remains mandatory before implementing sensitive CV workflow.
