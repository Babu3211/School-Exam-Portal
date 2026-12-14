# Production-format salary activation transaction rehearsal

The proposed separate payroll-year tree now has an atomic configuration-update plus immutable receipt-create rehearsal. It uses ten document reads per attempt and at most two writes, five transaction attempts, current authenticated maker/checker grants and active staff, exact revision, draft/decision digest and the monthly reader's size/structure validation. It cannot overwrite an existing receipt. Only the explicitly guarded local demo Firestore/Auth project can execute the writing adapter. Actual tests use fictitious staff and references.

A separate production-targeted private function performs the same checks in a read-only transaction; it emits aggregate status, not amounts or identifiers, and does not certify referenced policy or backup evidence. It is not exposed by a route. No production writing adapter, configuration provisioning, live receipt, monthly salary payment or ledger posting is authorized. The actual host, approved production schema, policy/backup evidence and release approval remain mandatory.

## Private read-only operator command

On an authorized private computer with the existing V47 Admin SDK and appropriately scoped ADC, run:

    V47_FIREBASE_PROJECT_ID=smss-exam-portal-v47 node v47-runtime/finance-salary-activation-preflight.mjs < /private/path/activation-input.json

Input must contain only idToken (the original approver's own short-lived Firebase token) and request (schoolId, fiscalYear, draftId, expectedDigest, expectedConfigRevision). No credentials or input go into public GitHub, chat or command-line arguments. The ten-read transaction checks the exact proposed activation without writing. Aggregate success does not certify policy, backup, or actual production readiness. A missing configuration or grant is a blocker, not permission to create it. The command has not been run against a real school.
