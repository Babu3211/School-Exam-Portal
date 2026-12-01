# V47 Accounting — verified test handoff, 2026-12-01

## Verified checkpoint (not release authorization)
- Exact tested commit: c8f3b99708ada066ce6ec864c2adc2843465792a.
- [Full Accounting CI](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46553397984), job 142322278634: success; 37 unit files, zero failures; 42 static security assertions.
- Approved synthetic EPF register + member to BIFF8: 16 assertions; SSF register + member to Collection: 20; insurance register + member to Annex 2: 20. KBB entry/deposit browser review: 16 (populated response fixture, actual empty/role denial); KBB pure report: 29; insurance pure report: 24; payroll atomic overlay: 28.
- [EPF public sample check](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46457817631) verified official sample structure and independent reader. No actual portal acceptance has been tested.
- Newer changes after this checkpoint: KBB authenticated register/member review test (4f0385c60f4f2a482a05ce63f9d76e8943e84d73), CIT voluntary pension source/readiness (ee7da0a47df7d7716c193d5356d4a208a462d612). Their full CI is not yet verified at this handoff.
- Main V47 academic development branch had zero missing upstream commits at inspection. No live credentials, real school data writes, billing upgrade or deployment.

## Portal source status
- EPF: official .xls sample layout independently tested, actual import not certified; no assumed ID format beyond tested candidate.
- SSF: Collection review from approved payroll and member IDs, portal evidence values entered by reviewer; no certified bulk import.
- Teacher insurance: Annex 2 review candidate, not certified upload or exact visual reproduction; additional premium split requires evidence.
- KBB: consent-backed entry and deposit review candidate, employee-only; actual portal entry number, deposit evidence and applicable deadline must be verified. No certified bulk import.
- CIT citizen pension: official [program](https://www.nlk.org.np/program/citizen-pension-scheme) describes voluntary contributions. [Procedure listing](https://www.nlk.org.np/content/working-procedure) lists third amendment published 2083-01-02; full amended text unavailable in current verification. [Online Fatwari instructions](https://www.nlk.org.np/content/detail/online-phatwari-sending-process-manula) are listed, but embedded document not independently inspected. Do not infer exact rates, template or institutional payer authorization from those listings.
- IRD: review XLS/XLSX only; official exact schema and authorized test still needed.

## Production blockers: do not waive
1. Production runtime: current persistent payroll, evidence and ledger UI/API is emulator-only. Hosted preview assets are intentionally restricted. Do not point browser requests at emulator endpoints, enable direct finance collection writes, or expose Admin SDK credentials. Keep all active school and academic rules unchanged.
2. Spark-compatible operating model: evaluate a manually approved, bounded GitHub operator for immutable reviewed finance packets as a candidate, not an always-on API or approved implementation. A school must be able to review a packet, identify the exact school/year/record/revision, independently authorize an operation, reconcile its effect, and reject replay. Never use GitHub public artifacts/logs for real payroll, PAN, bank details or private backup content. Verify actual quotas and operator access before recommending production.
3. Official Nepal 2083/84 pay policy, classification and forms: obtain current authoritative teacher/staff scales, allowances, tax/fund rules, and municipal accounting chart/form confirmation. Existing policy and mapping are sandbox candidates. Do not replace uncertain rates with guessed values.
4. Government import templates: obtain blank official IRD, EPF, SSF, teacher insurance and savings growth/CIT samples and test format compatibility with authorized sample data. Existing review XLS/XLSX files are not certified portal upload files. Never submit actual tax or remittance without separate authorization.
5. Accounting integrity: ensure exactly-once payroll posting, distinct liability clearing, reconciliation with approved bank evidence, fiscal dates, opening/carryforward balances, budget and earmarked grant controls, two-school acceptance and privacy. Existing projections remain read-only.
6. Backup/recovery: obtain authorized, private backup and prove isolated restore for actual school scope before live release. Synthetic backup tests are not actual restore evidence.
7. Release: merge current academic changes into test branch, rerun complete CI, obtain owner acceptance and explicit release approval. No V46/main changes, billing upgrade, live activation or deployment from this checkpoint.

## Next action
Review the operating model and official source evidence first. Do not repeatedly add synthetic UI features or claim the test checkpoint is a production accounting system. Preserve the existing application and all school records.
