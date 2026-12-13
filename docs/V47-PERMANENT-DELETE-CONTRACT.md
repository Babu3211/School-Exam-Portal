# V47 permanent deletion acceptance contract — 2026-12-10

Owner clarification: Delete means permanent removal, not a flag or an inactive replacement. A warning and explicit confirmation are required. This is a development requirement, NOT authorization to delete any existing school record now.

## Required outcomes

- Student: remove selected student by stable school ID and student ID, not by name. Remove all of that student's marks, daily and subject attendance, CDC assessment, assignments, certificates, roster links, private drafts, and every related historical/public result reference. Shared class records must be rebuilt with only the selected student's contribution removed, preserving other students and valid totals/digests. No inactive student placeholder.
- Subject: remove selected subject ID from its verified class and school, all term settings, marks, attendance, assignments, and related report entries. Preserve unrelated subjects and their marks. No inactive subject placeholder.
- User Role: permanently remove selected school's membership/role and exclusively owned assignments and account-specific records; do not merely deactivate it. If deleting the entire global Auth account, verify absence of membership in every other school and separately protect shared student/school records. Removing a departing teacher or staff member must never erase any student work they entered, including private marks and CDC drafts, attendance and historical authorship. Preserve exact records and verify continuing Admin access or a lossless handover before live deletion. Delete the account profile, school membership and current duties; do not retain an inactive roster placeholder. Preserve accounting and payroll history. Shared Auth account deletion must be blocked until cross-school ownership is established. School Admin cannot delete own or protected administrator membership.
- Staff: remove the selected staff profile and, when exactly one matching Teacher/Viewer membership is verified, plan its removal and current duty/activity removal together. Preserve all academic evidence, including former teacher drafts. Conflicting or duplicate account links and unknown dependencies must stop. Global Auth deletion, handover availability and finance dependencies need independently approved handling. Do not silently erase shared salary/payment records or change Accounting/Salary.
- Exams and settings: remove the selected term/scope and related records without deleting other terms or classes. Rebuild shared reports correctly.

## Required warning

"चेतावनी: यो अभिलेख र यससँग सम्बन्धित डाटा स्थायी रूपमा मेटिनेछन्। यो कार्य सामान्य रूपमा Undo गर्न मिल्दैन। साँच्चै Delete गर्ने हो?"

Display verified identity and impact counts before final confirmation. Cancel means zero writes. A stale or incomplete inventory means stop, not partial deletion. Successful completion requires verifying absence of all in-scope references, not merely setting active=false. Historic immutable publication snapshots, public lookup data, audit, and backups require a controlled rebuild/retention policy; no claim of complete removal while those remain unresolved. Keep only a non-personal operation receipt where allowed. A rollback backup is not an operational inactive record; backup retention/purge must be explicitly addressed.

## Current status

The dependency review functions are read-only; no actual deletion, Rules activation, production deployment, or real data access is authorized by this contract. Implement trusted execution, comprehensive paginated/nested inventory, shared document rebuilding, identity safeguards, backup/restore, stale-inventory checks and synthetic multi-school tests before release. Free Plan only; do not enable billing. V46, accounting/salary and Question Paper remain unchanged.

## Candidate academic write fence

The existing school registry field `academicWriteFrozen: true` is a candidate trusted-only maintenance fence for academic browser writes, including Super Admin. Reads and other schools remain available; missing/false preserves ordinary behavior. This PR does not activate Rules or set the field. Admin SDK and privileged workflows bypass Rules; independently fence every such writer before treating inventory as stable. Finance rules remain unchanged. Tested rollback, fresh inventory, transaction verification, Spark quota and release approval remain required.

The fence candidate is isolated at `v47/diagnostics/academic-delete-firestore.rules` and loaded only by emulator tests. The existing `v47/firestore.rules` and its exact-source release approval are unchanged. A separate reviewed promotion and activation are required.

The trusted academic write fence is also checked inside transactions for canonical teacher assignment, the legacy verified student writer, atomic student import, atomic attendance, reviewed first-term settings creation and the Admin publication adapter (each staging/commit transaction). This does not attest that all external privileged scripts, migration jobs or older running processes honor the fence; those still require independent shutdown/verification before a deletion is authorized. No live activation or deletion is included.

## Admin SDK execution rehearsal

The local-only Admin SDK rehearsal reads the actual nested school inventory, requires a frozen synthetic school and exact review fingerprint/confirmation, applies a bounded transaction, and separately verifies deleted and preserved records. It is hard-gated to the emulator project, port and fixture school; synthetic Auth is not live authentication. It does not certify complete inventory under concurrent external writers or authorize real deletion. No live route or release gate is modified.

The local Admin SDK rehearsal now requires a private encrypted rollback file before any destructive transaction. It writes only exact before/after images for the planned mutations, authenticates the file, checks a readback, preserves supported Firestore timestamp precision, rejects unsupported values and refuses overwrite. Restore requires explicit scope/digest confirmation and an unchanged affected post-image in a frozen fixture; it is not a live restore tool, not a guarantee about all unrelated records or backup retention. No real credentials, keys, personal data, or backup files are committed/uploaded. Production retention, owner-approved recovery custody and privileged writer isolation remain unresolved.

## Class 3 Science decision boundary

Live read-only audit 49077438421 reports zero in 30 available queries and five known nested school-path fallbacks. Collection-group queries remain unavailable and this evidence is explicitly incomplete. Exact Class 3 Science subject-only and dependent-mark deletion, encrypted rollback, stale-review rejection and preservation of Computer Science, another class and another school are added to the local Admin SDK test. No real record deletion or authorization follows from a passing fixture. Before a real operation, independently verify current Spark quota, exact active target identity, full nested inventory and legacy references, approved Rules activation and exclusion of concurrent privileged writers, private rollback custody and an exact operator approval. No new Firebase index, billing, migration or actual marks publication is needed for this rehearsal.

## Reviewed temporary maintenance Rules operation

The candidate is now connected to a separately gated Rules-only workflow, using the exact Dec 13 baseline pointer and both source fingerprints. Branch push runs only read-only baseline/rollback/registry verification and refreshes the existing read-only Spark billing/usage diagnostic. Activation and restore require manual protected environment, separate exact owner approval, matching integrated commit and (activation) successful current browser evidence and independently verified backup/quota/rollback. No school can be frozen at either pointer switch. The candidate is temporary maintenance policy, not the canonical normal-operating Rules source. Ordinary Preview/Production diagnostics intentionally refuse a candidate mismatch until the exact baseline is restored; no override is installed. The operator must exclude concurrent privileged Rules and academic writers. No actual deletion, production release or real freeze is authorized by this change. The default branch is unchanged; manual dispatch registration is unverified.
