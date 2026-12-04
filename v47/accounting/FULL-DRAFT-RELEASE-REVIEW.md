# Salary draft-only Spark release review

This candidate separates the exact previously tested full-profile inbox from the broader emulator-only payroll/posting rules. It adds only an own-grant read and a create-only, exact-ID read salary draft inbox. The payload is untrusted; server financial validation, approval, activation, payroll, ledger posting, payment and fund remittance remain disabled. No list or update is allowed. Both existing school membership and independent finance grants are required, and a privileged school-specific closed-by-default control gates new drafts. No client can create its own finance grant or open the control.

The offline assembler preserves the current academic rules byte-for-byte outside the inserted fragment, preserves academic indexes, and excludes the large profile JSON from indexing. Run privately only:

    node v47/accounting/finance-full-draft-release-candidate.mjs /private/new-salary-draft-review

It produces three review-only files in a new directory. No deployment command. Do not replace active rules with these files without independent review of the exact deployed academic fingerprint, role provisioning, backup evidence, quota and explicit release approval. This is not a complete live salary system and does not yet wire the hosted sample form to actual financial data. Synthetic CI covers the exact narrow rules using the existing Save and read-only Verify Save adapter. Real school acceptance is separate.

## 2026-12-04 follow-up
Scoped assigned-accountant hosted form wiring passed 47338936069. Add exact-ID server readback for the assigned maker and reviewer within the same Salary Staff page; revalidate the current roster and recalculate the submitted profile, do not claim independent financial validation. No local financial storage or listing, no approval, no active salary or posting. This is a receipt lookup (not proof that a failed lookup means the original save failed). The user must retain the draft ID across reload; exact-input reconciliation remains limited to the original open form. No change to active production rules, control or grant records.

## Draft human review
The assigned approver may record one immutable review/return note with a reason against an existing exact-ID draft. Both authorized parties may read it. It is explicitly not an official approval or payroll activation, and no downstream ledger consumes it. Closed controls disable assignment reads and new intake/review writes; authorized existing receipt lookups remain possible. No active rules changed. This candidate must pass exact rules tests and independent production approval.

## One-admin school eligibility correction (Dec 4)
Actual read-only run 47352340647 reports exactly one enabled school admin, zero finance grants and no control. A teacher can be a maker only with a separately privileged accountant grant and exact assigned approver, active control, active academic membership, and scoped Firestore checks. The approver remains a distinct school admin. No academic promotion, no generic teacher or viewer finance access; only the existing Staff Salary draft page. The exact previous draft rules package is superseded if this candidate passes; no actual roles or rules changed.
