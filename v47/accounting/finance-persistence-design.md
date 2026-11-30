# Accounting persistence design — sandbox only, not deployed

All paths are in the V47 Firebase project, scoped by validated school and fiscal year:
- schools/{schoolId}/accounting_members/{uid}: finance role and active status, provisioned by a separately authorized process.
- schools/{schoolId}/accounting_years/{yyyy-yy}: year status, revision, record count, settings snapshot (sandbox).
- .../records/{recordId}: source transaction, review state and revision.
- .../references/ref-{encodedReference}: unique reference ownership within the year.
- .../audit/{recordId}-r{revision}: before/after review evidence, actor, timestamp and year revision.

The planner never executes writes. The in-memory simulator checks reference ownership, existing audit IDs and revision preconditions and returns a new map only when all operations succeed. Actual persistence, concurrency, timestamp enforcement, immutable audit records and authorization require a separately verified Firestore transaction implementation. Do not deploy these modules or remove the existing deny rules.

The 200-record limit is a temporary sandbox bound, not the intended school capacity. The full-year scan and growing review history are not appropriate for a production free-plan ledger. Before release, use bounded reads, paginated record queries, transactional per-account/subledger aggregates, immutable audit events, server-enforced role checks, safe idempotency and quota analysis. Do not require paid services without owner approval. Actual inventory/payroll persistence, backup, previous-year balances, fiscal closing and real account provisioning are not included.

Acceptance: run current-branch full Hosting regression, Firestore emulator (including cross-tenant and concurrent transactions), real browser sign-in, and tested backup/restore on synthetic school data before activating any write rules. No real data, auth grants, billing or rules changes in this stage.

## Backup and rollover preview
`finance-backup-preview.mjs` validates scoped year records, reference indexes, audit correspondence, and approved trial balance before generating or reviewing an unencrypted synthetic JSON snapshot. It rejects an existing target year and never executes restoration. This is not a cryptographic integrity check, encrypted production backup, or complete disaster recovery (inventory, payroll, grants, credentials and external evidence are excluded). `finance-year-rollover-preview.mjs` proposes balanced next-year openings only after all reviews are approved, no outstanding advances/deposits or warnings remain, and the cutoff is in Asar. It cannot verify the exact BS year-end day, official fund treatment, bank confirmation, or close a year. Next-year budget must be configured separately. Both modules are excluded from Hosting. Before actual backup/restore/closing, verify authorized actors, official calendar, restricted grants, subledger carryforward, encryption and retention, atomic persistence, scalability and emulator regressions.

## Bounded ordinary-voucher candidate
The separate `bounded-ordinary-sandbox-v1` planner holds per-account debit/credit totals instead of scanning every voucher. It supports ordinary income/expense only, up to 100 configured accounts and 50 revisions per record. Its reference and audit preconditions require an atomic adapter; the current test models them in memory. Approval dates must be nondecreasing to preserve historical cash checks without replay. This is not a migration of the existing 200-record emulator, not a complete ledger, and not a production release. Backdated approval, subledgers, paginated reads, aggregate repair/reconciliation, live quota analysis and verified production authorization remain required.
