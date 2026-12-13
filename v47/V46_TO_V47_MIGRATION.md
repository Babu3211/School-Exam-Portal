# V46 → V47: Preserve the proven portal, add school isolation

**Source of truth:** repository root `index.html` (working V46). Do not rebuild its dashboard, reports, Excel, grading, or PWA from scratch. Do not change V46 production Firebase, branch or user records.

## Verified blockers in the actual source
- V46 still initializes `exam-portal-smss-95016` and contains one hard-coded `ADMIN_UID`.
- V46 uses approximately 90 `collection(db,...)` and 60 `doc(db,...)` call sites. Each needs an explicit school-scope review, including public branding, audit logs, activity, reports, settings and backups.
- A configuration-only switch to `smss-exam-portal-v47` is **not** a migration and is unsafe.
- The current `v47/index.html` is a development hub, not V46 parity.
- V47 marks writes remain deliberately disabled until complete-class save and security tests pass.

## Implementation sequence
1. **Fork V46 UI into V47 staging**, retaining the full interface and Excel/CDC/IEMIS logic. The staging page must not point at V46 Firebase. Keep all writes blocked until scoped.
2. Add a **school-session bootstrap**: authenticate against V47, select school, verify active school and `schools/{schoolId}/members/{uid}`, then initialize the V46 UI only for that school.
3. Route **every Firestore collection/document access** through audited school-scoped adapters. Include nested paths, transactions, batch writes, queries, real-time listeners and Storage. Never rely on a UI-selected school ID alone for authorization.
4. Replace single `ADMIN_UID` checks with verified per-school role checks. Super Admin may register schools; School Admin manages one school; Teacher permissions are assignment-scoped; Viewer is read-only.
5. Keep V46 **26-column student Excel**, staff Excel, mark-ledger Excel, samples/import validators, all class/term selectors, CDC/IEMIS 2083 calculations and print layouts unchanged except where school scoping requires changes.
6. Verify Firestore rules with two schools and real role matrices; ensure School A cannot read/write School B. Test existing student/mark/attendance data, 300–1500 student pagination, PWA, mobile, and Excel round-trip.
7. Build a separate V47 hosting output and pass release-readiness and browser end-to-end tests. Deploy **only** V47 after verified acceptance; do not deploy or delete V46.

Run `node v47/audit-v46-multischool-migration.mjs` to display blockers; nonzero exit is **expected** until every legacy access is safely migrated. Do not remove or bypass this gate merely to obtain green CI.

## IEMIS-verified V46 acceptance lock
- Treat the existing V46 subject definitions, subject order, class-specific component full marks, CDC grade/NG/GPA calculations, and IEMIS 2083 Mark Entry Ledger / Mark Ledger / Grade Ledger / Grade Sheet layouts as **immutable reference behavior** for V47. No speculative formula or subject replacement.
- Preserve V46 examination data semantics, including 9–10 Computer 4 / 36 / 10, and keep existing student and staff records intact. Any new terms or classes must be additive and must not change already verified V46 result logic.
- For every adapted exam module, compare the V47 output against the same V46 fixtures before allowing a write or release. Require explicit pass/fail evidence for subject order, totals, NG, GPA, ledger and print/PDF output; no claim of IEMIS re-verification without an actual comparison.
- Use a separate V47 Firebase project and school-scoped collections; never migrate live V46 data destructively or enable cross-school reads.

## V46 collection inventory — migration coverage
Run `node v47/inventory-v46-firestore.mjs` before and after porting. The V46 source contains direct references to these groups: students, staff, classes, subjects, marks, mark_settings, exams, attendance, user_roles, school_settings, school_public_branding, school_gallery, audit_logs, certificates, public_results, public_result_lookup and public_result_exams. All need a school-scope decision and matching Firestore rules. Public result lookup must never leak another school's records. A literal-call inventory is not a substitute for checking dynamic paths and transaction callbacks.

## Rules compatibility gate (critical)
Run `node v47/audit-v46-v47-rule-coverage.mjs`. The current V47 Firestore rules have an explicit allowlisted wildcard for staff, classes, mark_settings and school_settings (not missing). Eight V46 collections remain uncovered: audit_logs, certificates, school_public_branding, school_gallery, user_roles, public_result_exams, public_result_lookup, public_results. The V47 students validator allows only four fields while V46 Excel has 26 columns; V47 marks writes are disabled. Consequently, even if all 150 V46 Firestore references are path-scoped, the original V46 screens are **not yet usable** in V47. Do not publish the transformed page or weaken rules to hide these mismatches. Implement school-scoped schema-compatible rules and regression tests first, retaining V46 data and IEMIS formulas.

## 2026-11-25 — actual school migration permission preflight
GitHub run 45569738725 passed the synthetic Unicode and identity checks, but live Firestore returned permission denied (7) and Auth returned auth/insufficient-permission. No copy occurred. Existing deployment credentials must not be elevated to broad Owner/Editor or granted access to password hashes merely for CI. A project owner must arrange a separately authorized read-only migration operator (Firestore data read and Auth user-list permissions); password hashes and source SCRYPT parameters belong only in a protected local migration session, never in GitHub logs or artifacts. The next preflight identifies the specific project failing each access check. A complete encrypted local backup and isolated restore rehearsal remain mandatory. The newly added V46 cdc_serofero_indicators collection is explicitly classified as server-managed review-required; neither browser access nor migration execution is authorized by mapping it. Preserve its contents without changing Nepali text or inventing a schema. No source/target data changes.

## Confirmed source permission blocker
Run 45570859323 specifically confirmed V46 source collection listing permission denied and V46 Auth user listing insufficient permission. The target did not report those errors; that does not certify complete target readiness. The existing V46 deployment credential is not an authorized migration reader. Use an owner-approved local migration operator with Cloud Datastore Viewer (roles/datastore.viewer) and Firebase Authentication user-list permission for inventory. Password hash access (firebaseauth.configs.getHashConfig) is separately sensitive; do not grant to CI. Use local protected export/import with the source SCRYPT parameters only after collision review and an encrypted backup. No source write, billing, public artifact, or role escalation in this change. Prototype coverage explicitly denies all browser access to cdc_serofero_indicators; deployed V47 catch-all already denies it. No rule deployment needed for this fix.

## 2026-11-28 — offline marks catch-up reconciliation
Use the existing encrypted backup utility locally to create a newer read-only snapshot while teachers continue entering V46 marks. Compare the earlier and newer encrypted backups (both projects, strictly increasing read times):

```sh
python3 v47/diagnostics/cloud-shell-migration-dry-run.py --compare-marks /private/older.enc /private/newer.enc
```

Enter passphrases at the protected prompts. The command prints aggregate added/changed/unchanged/removed source counts and exact-ID target match/missing/different counts only. Target-only records are explicitly preserved, including records deleted at source. Typed fields are compared exactly except the verified schoolId envelope; transformed records or different IDs need separate review. Snapshot comparison cannot prove live synchronization or authorize a write, delete, activation, or publication. Never upload real backups to CI. An owner-approved final fresh inventory and reconciliation are still required before a cutover.

## 2026-12-01 — verified live record preservation checkpoint

[GitHub run 46631130239](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46631130239), commit `a474a3edcf0a5862deeb06331dec89ed2b4aeed0`, succeeded. Both projects were read at 2026-12-01T10:53:55.804Z using 15 GET requests. School identities were verified. Zero Firestore writes; no identities or marks logged.

| Collection | Source | Target | Source fields matched | Missing source IDs | Changed source fields | Target-only IDs |
|---|---:|---:|---:|---:|---:|---:|
| marks | 302 | 95 | 95 | 207 | 0 | 0 |
| mark_settings | 79 | 149 | 79 | 0 | 0 | 70 |
| attendance | 17 | 14 | 14 | 3 | 0 | 0 |
| cdc_observations | 600 | 5 | 2 | 598 | 0 | 3 |
| cdc_serofero_indicators | 0 | 0 | 0 | 0 | 0 | 0 |

The 95 marks preserve original fields but have additional mapped fields whose semantics still need review. The 79 matched settings, 14 attendance and 2 CDC records match exactly after schoolId projection. Preserve the target-only 70 settings and 3 CDC observations. Missing IDs may have differently keyed equivalents; do not blindly insert. This is a historical snapshot, not current parity or quota proof.

Next: reuse existing encrypted backup and mapping helpers. Do not bypass inactive-school guards. Prepare a no-write semantic reconciliation of missing marks (exam, student, subject, class, year, term, scores and assessment components), attendance (batch and original statuses), and CDC (evidence IDs and equivalent destination identities). A fresh snapshot, verified backup/restore, quota check and explicit reviewed write plan are required for real migration. No publication without separate owner approval. No V46, billing or IAM changes. Do not rerun this audit merely to rediscover the same snapshot. Keep release blocked until actual acceptance checks pass.

## 2026-12-01 — final read-only findings and implementation boundary

Evidence: [alternate-ID review 46632118847](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46632118847), [dependency review 46632505499](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46632505499), [strict settings review 46632859291](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46632859291), [primary evidence review 46633253066](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46633253066). Latest historical timestamp 2026-12-01T11:06:54.985Z. All six workflows triggered by cd4f3b783613086ced9ecf9d121c2a848ce73954 succeeded; none authorized migration.

- 207 missing legacy mark IDs, 3 attendance batch IDs, 598 ordinary CDC observation IDs. No alternate legacy identity candidates were found under the bounded matching algorithm. Preserve all target-only records; this is not a duplicate check across every V47 operational schema.
- Dependency and basic record shape passed for all 3 attendance batches (Class 6) and 598 CDC observations (Class 3: 2; Class 4: 596). These are candidates for separately reviewed historical create-only migration, not verified backup or permission to write.
- Strict source marks/configured prefill review passed 109 of 207 missing mark records. Keep the other 98 in review. Do not convert unknown values to absence or invent marks.

| Class / subject | Missing marks | Source observed positive count | Saved legacy count cap | Blocker |
|---|---:|---:|---:|---|
| 1 Hamro Serofero | 11 | 9 | 27 | 2 invalid count records |
| 1 Nepali | 11 | 50 | 150 | 2 invalid count records |
| 2 Hamro Serofero | 16 | 12 | 33 | two equivalent-looking bilingual settings; 1 invalid count record |
| 4 Hamro Serofero | 20 | 10 | 30 | 1 invalid count record |
| 4 Health, Physical and Creative Arts | 20 | 29 | not found | no matching setting; 1 invalid count record |
| 4 अनिवार्य विज्ञान तथा प्रविधि | 20 | 7 | not found | no matching setting |

The observed count is not a configured annual maximum. The 7 invalid-count records have not been established as absent; inspect their actual source absence flag and original typed fields privately before considering any compatibility handling. Do not loosen the shared prefill validator on an assumption. Class 2 duplicate settings have the same component names/maxima (33/132/132); an explicit administrator selection of the intended original record is still needed, no deletion. Class 4 health/science require school-verified assessment maxima, not extrapolation from observed term counts. All six scopes are first term.

**Next operational gate:** no more repetitive full-inventory diagnostics simply to recover these findings. Reuse existing encrypted backup and restore evidence; confirm fresh quota and exact create-only plan for the 601 non-mark candidates independently of the marks publication process. Existing private migration tools intentionally guard inactive schools: do not bypass. Require owner authorization for the exact live operation and separate actual mark publication approval. No new billing/IAM, no data deletion, no V46 changes. Keep live release blocked.

## 2026-12-01 — non-mark migration rehearsal complete; real operation still blocked

- [Read-only exact candidate plan, run 46636745235](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46636745235): at 2026-12-01T11:28:29.643Z, 3 missing attendance batches and 598 missing ordinary CDC observations, 601 total, 16 batches, maximum 40 writes per batch. Existing 14 attendance, 2 matched CDC, and 3 target-only CDC records are preserved. Content review digest: `c2466ac11a77c26a46a48a0909c0729216b8a70a64e8193242766cf8f6bbcae9`. This is historical review evidence, not a live execution approval. Recalculate from a fresh complete snapshot before any operation.
- [Synthetic full-size emulator rehearsal, run 46641087023](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46641087023), commit `d1f08e8b73086ebc21a26dbc7f49ec3d8303e0cd`: 601 synthetic records in 16 groups; UTF-8 request cap; create-only atomic collision rollback; partial completion of 40 then separately reviewed remainder of 561; bounded pagination; final exact typed parity of all 601. No real student records used in this emulator.
- The original archive manifest dated 2026-11-26T02:49:17.497151Z was verified, not all its current contents. It is not a fresh encrypted backup. [Synthetic backup restore run 46424259572](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46424259572) does not certify recovery of the actual school snapshot.
- V47 and V46 Monitoring reads failed HTTP 403 in runs 46463392065 and 46583966792 respectively. Do not infer quota from this result, enable billing, grant IAM roles, or retry repeatedly. The project owner must verify current Spark usage in the Firebase console.

**Operational stop:** the historical non-mark plan and full-size isolated rehearsal are complete. Do not repeat them merely to generate another green run. No live executor or migration approval follows from this evidence. Before a real create-only operation, require verified current private backup/restore evidence, quota evidence, fresh reviewed content and target inventory, separately authorized exact live scope, and an operator implementation that refuses stale or conflicting data. No marks, Settings, school activation, Auth, V46, billing or IAM changes are authorized by this checkpoint. Full release remains blocked on real acceptance and other recorded gates.


## 2026-12-01 — current pre-cutover evidence and required owner-local backup

- [Historical nonmark audit 46646005253](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46646005253) verified at 12:25 UTC: 4 missing attendance batches and 598 missing CDC observations (602 total); old private archive has the same gaps. No live write or publication authorized by the audit. A fresh read is necessary before migration because V46 is still in use.
- [Preview 46647077388](https://github.com/Babu3211/School-Exam-Portal/actions/runs/46647077388) completed security/browser tests, verified deployed rules blob `089874e0e441a5555de2d1142e7a180841faf6d7`, and refreshed only the V47 preview channel. This is not production approval.
- The encrypted backup utility now independently reopens the actual owner-local encrypted file, rejects nonprivate permissions, authenticates and compares the exact captured snapshot, and reports only ciphertext SHA-256 and aggregate counts. No real backup is opened in CI. Disk reopening is not a Firestore/Auth/Storage restore rehearsal. The owner enters a new passphrase only in their protected Cloud Shell prompt, never in chat, logs or an automated browser session. Current backup and real restore evidence remain required before write migration; no automatic official marks publication.


## 2026-12-01 — operator-reported successful historical migration

The school owner supplied Cloud Shell screenshots showing the fresh encrypted 5,050-document backup (2,793 V46, 2,257 V47), disk re-open authentication, successful private scoped restore process exit, read-only 602-candidate review, and create-only execution result: `created: 602`, `exact_final_scoped_parity: true`, `official_marks_writes: 0`, `v46_writes: 0`. This is operator evidence, not an independent CI read. Scope: 4 attendance batches and 598 CDC observations. Refresh the existing read-only audits with bounded post-copy collection limits; do not repeat the live migration. Preserve target-only records. Marks and school-specific settings are separately gated; full production acceptance is not implied. Auth and Storage restore are not certified by the scoped rehearsal.


## 2026-12-01 — owner-confirmed 187 historical marks migration

Owner screenshot at 20:10 Nepal time confirms exact backed-up review digest ff9106042e1bdf6d6c88277162eee23ae578ed4c09e4f168a21bb724fa6f1dd8, explicit local confirmation and `created:187`, `exact_final_parity:true`, `official_pointer_writes:0`, `v46_writes:0`. Expected 282 of 338 original marks in V47, 56 unresolved. Historical reports may display these marks; this is not official class publication. Independent read-only reconciliation required. Do not rerun the migration. Remaining Class 2 equivalent Settings and Class 4 Health/Science maxima require verified school Settings; Class 3 Science alias remains unresolved. No production or mandatory APK cutover authorized by this evidence alone.


## 2026-12-01 — owner-confirmed Class 2 Settings creation

Cloud Shell screenshot at 20:41 Nepal time shows `SETTINGS CREATED: 1; EXACT MATCH: PASS; V46 WRITES: ZERO; MARKS WRITES: ZERO; NO PUBLICATION` after the exact owner confirmation. The approved scope is Class 2 Hamro Serofero, first term, 33 learning achievements / 132 full marks, reviewed digest 473d2c9578cd6ef8f7aad33364d57a4f1d9bafbe90f8c78de207895deff2e025. Reconcile independently against the original two equivalent source Settings and current canonical record. No mark migration follows automatically. Before the next create-only operation, require a current verified backup or verified scoped delta, fresh exact candidate digest, quota and operator approval. Forty Class 4 records remain dependent on school-confirmed Settings; never infer full marks from observed scores.


## Catch-up review, 2026-12-01 15:23 UTC

Independent audit 46678404943 found 360 V46 marks, 282 preserved V47 marks, 38 compatible missing records (Class 2 Hamro Serofero 16; Class 6 Social Studies and Human Values Education 22), 40 unresolved Class 4 marks. The 16-record operation stopped before any commit when the source inventory grew. New owner-local catch-up operation requires both exact reviewed digests, original field preservation, verified new encrypted scoped backup, no concurrent edits and explicit confirmation; no official publication. Additional records outside the exact reviewed scopes are counted, not automatically selected. Production remains blocked.


## 2026-12-01 — catch-up completed; class 4 owner review

Owner local screenshot confirms 38 created, exact final parity true, target total 320, remaining 40, V46 writes 0, official pointer writes 0, fresh scoped backup reopened successfully. Independent read-only run 46678404943 (second attempt, 15:29 UTC) verified 320/360 source marks preserved, attendance and CDC missing zero. Only two Class 4 first-term subjects remain in this snapshot. Their saved Settings are absent; report recorded denominators and dry-run compatibility with proposed 29/116 and 7/28 configurations for school review only. Recorded per-entry denominators do not establish the school's intended maximum or curriculum requirement. Do not create settings or publish marks on that basis alone. No further migration of the 38 records is needed.
