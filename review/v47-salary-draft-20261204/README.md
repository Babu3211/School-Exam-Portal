# Reviewed V47 salary draft release packet — NOT active configuration

Exact source inputs at 362d8e2e404ffdf3fd1d5b194eefa3a21f10e566 match successful candidate d9ceedd2519e03ef3283a86a1c790f046b1e337e, isolated CI 47348823184 and merged PR #135. These are the actual review rules and indexes, not a request to run the same synthetic tests again. The academic rules are unchanged outside the inserted finance fragment; the base indexes are preserved. The Git blob identifiers in manifest.json identify the exact content.

## Before activating
- Compare the live V47 academic rules and indexes to the source blobs; do not overwrite newer deployed rules.
- Obtain explicit approval for these exact files and for the school-specific finance roles. Do not alter academic membership, share credentials, or provision a fictional account. The current hosted flow needs two distinct existing active school-admin accounts, one finance accountant and one finance approver. Use only the real authorized pair.
- Keep the current V47 Firebase Spark plan. No Cloud Functions, service account key creation, or billing change is required by this draft-only design.
- Take a private authorized backup and confirm rollback of the exact prior rules/indexes and finance grants. Confirm current quota headroom. Do not store real identity details in this repository.
- Review rules/indexes separately from the existing Hosting release, which deploys Hosting only and requires its own exact-commit approval. No automatic deployment exists in this packet.

## School-specific records (schema illustration only; placeholders must not be provisioned)
All paths are below schools/{approvedSchoolId}. Existing academic members must remain unchanged.
1. accounting_members/{makerUid}: schoolId, uid, role = accountant, active = true.
2. accounting_members/{approverUid}: schoolId, uid, role = approver, active = true.
3. accounting_salary_draft_access/{makerUid}: schoolId, fiscalYear = 2083/84, makerUid, approverUid, active = true, schema = salary-draft-access-v1.
4. accounting_salary_full_profile_control/2083-84: schoolId, fiscalYear = 2083/84, status = closed, schema = browser-full-salary-inbox-v1.
Only after approved checks and an authorized deployment may the control be opened for the approved school. Keep every other school unprovisioned/closed. Closing it prevents new drafts/review notes while retaining scoped receipt access; revoke grants to remove read access.

This packet enables only draft intake, exact-ID readback and immutable human review/return after authorized activation. It does NOT enable active payroll, official approval, bank transmission, common-ledger posting or the full accounting workflow. Those must not be represented as live. No real data has been written and no rules deployed. V46 remains untouched.
