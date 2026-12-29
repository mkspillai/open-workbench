# M03-R: Synthetic CV benchmark input

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:60299b734e04d6592c14200b71d1bac132e4f6a16e2d581d097c2babf662920b -->

Canonical scope and benchmark protocol: [issue #16](https://github.com/mkspillai/open-workbench/issues/16). The frozen research input was developed on a separate branch and is now included in the cumulative candidate.

<!-- /coderabbit-ai-generated:v1 -->

## Dataset

`cv-fixtures-v1.json` contains 30 fictional profiles, 20 English and 10 Spanish, 28 employment records, 21 project records, 10 education records and 72 skill entries. All names are explicitly fictional, email addresses use the reserved example.invalid domain, and all organizations are invented. The example location preference is not a statement about a real person. There are no real CVs, contact details, employers or credentials.

Run the standalone validator (Node.js, no dependencies):

    node --test research/validate-cv-fixtures.cjs

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:638425f30e1f98d2e25cafd2d143a3a32ee6668ebffa21fc0daae5ec8503d82b -->

The validators also run alongside the model tests in CI. Use the actual export and evidence replay suites for browser behavior.

<!-- /coderabbit-ai-generated:v1 -->

## Ground truth and evaluation

Fixture facts are the oracle, independent of future renderer output. `truthConstraints` and `workAuthorization` are test metadata, not resume text. Do not expose them as CV content automatically. `target` may be used for recommendations, never a claimed previous job title. Identity portfolio/location preference are optional facts; location preference must not be confused with physical location or work authorization. Education status "in-progress" must not be rendered as a completed qualification.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6b618b59da50409d8fcb343412623b25344cf813e2433ef5c6df42a244f1159c -->

For each template, the benchmark checks that the export preserves every approved fact and its record association. The fictional work records start in reverse chronological order; the app preserves the reviewed order rather than silently reordering entries. Empty sections can be omitted. All three layouts retain the same evidence and differ in section emphasis and order:

<!-- /coderabbit-ai-generated:v1 -->

- A chronological: identity, experience, projects, education, skills.
- B early-career: identity, education, projects, skills, experience.
- C hybrid/transition: identity, skills, projects, experience, education.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9d07cffdb53415d53ef32620613770ff1c01c741d63a9421311415593157938a -->

Within each role, project or education group, title, organization, dates and evidence must remain associated with the right record. The benchmark compares the complete extracted text in order with its localized expected output, normalizing whitespace and Unicode without removing accents. The fixture validator is not an export or ATS result.

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:fcd91a1446f7a55a17d3d1144c9f0b0628ae88539d735a72c73ef24463331856 -->

The export suite uses image-only and intentionally reordered PDFs as negative controls. It also exercises the long P30 profile across multiple pages. Native visual clipping and reading order still require manual checks. Follow the employer’s file instructions; the fixture test does not certify commercial ATS compatibility. DOCX remains unimplemented.

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6baf8ab796d157212a585625eebe969fa080ae35a81f7c4c1ae9c3744ee9845e -->

## Cumulative candidate status

- The fixture set remains fictional and unchanged. The [CV validator](validate-cv-fixtures.cjs) checks 30 profiles; the [job-pair validator](validate-job-pairs.cjs) checks 30 postings, 91 traceable criteria and 107 evidence references.
- The automated Chromium benchmark exercises 30 profiles across three templates (90 local text and print-to-PDF cases). It checks selected fields, complete normalized reading order and page bounds, with image-only and reordered-text negative controls. This does not validate an individual's saved file, a native browser print dialog or a commercial screening system.
- The browser evidence replay checks traceability, all fixture-selected decisions and designated suggestion controls. It supplies the expected user decisions; it does not measure automatic qualification assessment. Separate regression tests attempt unsupported claims and check that the report, download and plan reject them consistently.
- Human privacy, accessibility and usability review, consented fictional-data pilots, and delivery checks are still required. Career pathways and opportunity discovery remain a future phase.

<!-- /coderabbit-ai-generated:v1 -->
