# V47 Accounting — verified test handoff, 2026-11-30

## Verified checkpoint (not release authorization)
- Exact tested commit: 85c6b316d24a4093aa732f7f538de391324375fa.
- [Accounting CI run 237](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46428921255), integration job 141883115493: success. 32 unit test files, zero failures; independent xlrd BIFF8 reader checked 200 synthetic rows / 800 typed values; hosting/PWA and academic regression passed.
- Firestore emulator finance grant/locked record assertions: 311; atomic transaction: 36; authenticated finance: 21; bounded ordinary: 44; separate fund identifier lifecycle: 34. Browser suite completed, including payroll documents, bank settings, bank letter, annual payroll, fund evidence, IRD XLS/XLSX, ledger mapping and fiscal-year-to-date report.
- Prior CI failure was ambiguous nested summary selectors; corrected and rerun. No live credentials, data writes or deployment in CI.
- Upstream V47 has one additional academic publication-design commit at this review; the above green result applies only to the exact checkpoint, not a later merge.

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
