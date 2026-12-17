# V47 Permanent Delete API

## Scope
This API is V47-only and uses Firebase Admin SDK from the isolated Node runtime. It never deletes global Firebase Authentication identities.

- Student: delete the student and verified school-scoped dependent records; rebuild shared roster data.
- Subject: delete the subject, all verified term settings, marks, components, assignments, attendance and supported assessment/CDC dependencies; rebuild supported shared records.
- Staff/Teacher: remove the school staff profile, membership, legacy school role and current duties. Preserve authored academic records and finance/payroll history unchanged.
- Membership: remove the school membership and verified school-owned role/activity records. Never delete the global Auth identity.

## Runtime configuration
Execution is disabled by default. The runtime requires all of:
- `V47_DELETE_REVIEW_ENABLED=true`
- `V47_DELETE_EXECUTION_ENABLED=true`
- `V47_DELETE_RULES_FREEZE_VERIFIED=true` (operator acknowledgement that the matching V47 Firestore Rules are deployed)
- `V47_DELETE_BACKUP_KEY` (exactly 64 hexadecimal characters; 32-byte AES-256-GCM key)
- `V47_FIREBASE_PROJECT_ID=smss-exam-portal-v47`

Do not place the backup key in source control, client code, or logs. Keep a separately secured copy for recovery. The runtime binds to loopback by default; expose it only through an authenticated HTTPS reverse proxy. Firebase Spark Static Hosting does not execute this Node Admin SDK process.

## Request protocol
1. Admin calls `POST /api/v47/delete/review` with a Firebase ID token and `{schoolId, kind, targetId}`.
2. UI displays the impact and blockers. A non-empty blocker list prevents execution.
3. Admin types the exact target confirmation:
   - `DELETE <schoolId>/<studentId>`
   - `DELETE SUBJECT <schoolId>/<subjectId>`
   - `DELETE STAFF <schoolId>/<staffId>`
   - `DELETE ROLE <schoolId>/<uid>`
4. UI calls `POST /api/v47/delete/execute` with the same scope, review fingerprint and exact confirmation.
5. Server verifies the active school Admin, inventories the school, obtains the temporary school write-freeze, repeats the inventory, checks the fingerprint, encrypts a pre-delete backup, executes bounded compare-and-swap writes, verifies every affected document and releases the lock only after successful verification.

## Failure handling
- Any incomplete or unknown dependency fails closed; no partial success is reported.
- If a commit occurs but read-back verification or lock release fails, the school remains write-frozen for Admin review.
- A failed pre-commit operation attempts to release only the lock it owns.
- The encrypted backup manifest and 500 KB ciphertext chunks are stored in the server-only `_v47_delete_backups` collection. Operation progress is stored in `_v47_delete_operations`. Recovery tooling must decrypt it with the separately held key; never delete backup evidence automatically.

## Release gate
Emulator tests are mandatory for Student, Subject (including all terms), Staff, backup persistence, verification and lock release. Run the complete V47 CI suite before merge. Never enable execution on a live school until the matching canonical Firestore Rules write-freeze has been deployed and the trusted HTTPS Node runtime is reachable from the portal. Do not use this API against V46.
