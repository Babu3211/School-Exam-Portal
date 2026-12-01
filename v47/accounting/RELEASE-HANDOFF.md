# V47 Accounting — verified test handoff, 2026-12-01

## Verified checkpoint (not release authorization)
- Exact tested commit: 616a12c6e6d101bb61e45d00e5669b5b2d7cc34e.
- [Full Accounting CI](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46562700043), job 142353918028: success; 39 unit files, zero failures; 44 static security assertions; 476 Firebase emulator finance grant/locked-record assertions.
- Independent xlrd BIFF8 validation: generic review 200 rows/800 typed cells; historical IRD seven-column rehearsal 200 rows/1400 typed cells. Both passed. These are synthetic fixtures, not actual portal import evidence.
- Approved synthetic EPF register + member to BIFF8: 16 assertions; SSF to Collection: 20; insurance to Annex 2: 20; KBB to entry/deposit: 23; CIT pension to entry/deposit: 22 (government pension separate). Browser: KBB 16, CIT 17, historical IRD 11; full evidence at the tested checkpoint. Populated fund browser fixtures are synthetic; empty/role denial and separate authenticated register tests use emulators.
- Historical IRD pure layout: 32 assertions. Preserve the full evidence-bearing review XLS/XLSX; the separate seven-column historical workbook is REVIEW ONLY.
- [Upstream synchronization PR 114](https://github.com/Babu3211/School-Exam-Portal/pull/114) merged to isolated accounting integration at d40fb0c43cc3a2cd530c7d86684607c20c93e371. Zero missing upstream commits at inspection; the newer merge requires its own CI verification.
- No actual school data writes, billing upgrade or deployment in this work.

## Portal source status
- EPF: official .xls sample layout independently tested, actual import not certified; no assumed ID format beyond tested candidate.
- SSF: Collection review from approved payroll and member IDs, portal evidence values entered by reviewer; no certified bulk import.
- Teacher insurance: Annex 2 review candidate, not certified upload or exact visual reproduction; additional premium split requires evidence.
- KBB: consent-backed entry and deposit review candidate, employee-only; actual portal entry number, deposit evidence and applicable deadline must be verified. No certified bulk import.
- CIT citizen pension: official [program](https://www.nlk.org.np/program/citizen-pension-scheme) describes voluntary contributions. [Procedure listing](https://www.nlk.org.np/content/working-procedure) lists third amendment published 2083-01-02; full amended text unavailable in current verification. [Online Fatwari instructions](https://www.nlk.org.np/content/detail/online-phatwari-sending-process-manula) are listed, but embedded document not independently inspected. Do not infer exact rates, template or institutional payer authorization from those listings.
- IRD: full evidence review XLS/XLSX plus historical seven-column BIFF8 rehearsal, independently read by xlrd. Current authenticated Download Sample, exact data types, allowed TDS codes, actual calendar and authorized portal test remain unverified. No upload-ready claim.

## Production blockers: do not waive
1. Production runtime: current persistent payroll, evidence and ledger UI/API is emulator-only. Hosted preview assets are intentionally restricted. Do not point browser requests at emulator endpoints, enable direct finance collection writes, or expose Admin SDK credentials. Keep all active school and academic rules unchanged.
2. Spark-compatible operating model: evaluate a manually approved, bounded GitHub operator for immutable reviewed finance packets as a candidate, not an always-on API or approved implementation. A school must be able to review a packet, identify the exact school/year/record/revision, independently authorize an operation, reconcile its effect, and reject replay. Never use GitHub public artifacts/logs for real payroll, PAN, bank details or private backup content. Verify actual quotas and operator access before recommending production.
3. Official Nepal 2083/84 pay policy, classification and forms: obtain current authoritative teacher/staff scales, allowances, tax/fund rules, and municipal accounting chart/form confirmation. Existing policy and mapping are sandbox candidates. Do not replace uncertain rates with guessed values.
4. Government import templates: obtain blank official IRD, EPF, SSF, teacher insurance and savings growth/CIT samples and test format compatibility with authorized sample data. Existing review XLS/XLSX files are not certified portal upload files. Never submit actual tax or remittance without separate authorization.
5. Accounting integrity: ensure exactly-once payroll posting, distinct liability clearing, reconciliation with approved bank evidence, fiscal dates, opening/carryforward balances, budget and earmarked grant controls, two-school acceptance and privacy. Existing projections remain read-only.
6. Backup/recovery: obtain authorized, private backup and prove isolated restore for actual school scope before live release. Synthetic backup tests are not actual restore evidence.
7. Release: merge current academic changes into test branch, rerun complete CI, obtain owner acceptance and explicit release approval. No V46/main changes, billing upgrade, live activation or deployment from this checkpoint.

## Next action
Prioritize the actual Spark-compatible production operating model, private backup/restore and owner-approved policy evidence. Do not repeatedly add synthetic UI features or claim the test checkpoint is a production accounting system. Preserve the existing application and all school records.
