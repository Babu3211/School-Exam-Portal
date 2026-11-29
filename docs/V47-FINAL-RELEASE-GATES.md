# SMSS V47 Multi-School — final release gates (15 November 2026)

## Verified in GitHub CI
- Latest isolated V47 automated test suite passed at commit `63c557e7`, run 43727330594 (including legacy marks/attendance identity checks).
- Production-boundary test compares V47 branch changes with `origin/main`; only V47-specific files are allowed.
- Verified server-side school registration, invitation, teacher assignment, tenant isolation, viewer restrictions and mock-backed HTTP integration tests.
- These checks use synthetic data and mocks. **They do not demonstrate a live Firebase staging deployment, production data compatibility or full V46 feature parity.**

## Release blockers — do not label production ready until completed
1. **Project created (user-confirmed 15 November 2026):** independent Firebase project ID `smss-exam-portal-v47` (not `exam-portal-smss-95016`). **User-confirmed:** separate Email/Password Authentication enabled, default Firestore created with deny-all client rules, Firebase Web App registered with auth domain `smss-exam-portal-v47.firebaseapp.com`. **User reports completed:** first Auth user created and `platform_admins/{uid}` document with boolean `active: true` added. This is not yet independently verified by a running V47 API. **Still required:** staging-only API runtime deployment, verified server credentials, hosting and authenticated tests. No service-account secrets should be committed. Creation alone does not mean staging is deployed.
2. **Spark-only staging route:** use static Firebase Hosting + browser Web SDK and rigorously tested Firestore rules for the V47 prototype. Do not deploy `v47-runtime/server.mjs` as a Cloud Functions/Run service: that server requires a trusted Admin SDK runtime and does not fit the approved no-billing Spark-only constraint. Do not place Admin SDK credentials in browser code or GitHub. Host only in the separate V47 Firebase project after authorization and rules review; record the real HTTPS staging URL.
3. The existing `scripts/test-v47-staging-smoke.mjs` targets the **server API** and is not a valid verification of a Spark-only browser deployment. For the chosen Spark architecture, verify deployed Firestore rules with the emulator and separately perform real HTTPS browser checks for anonymous denial, authenticated tenant isolation, invitation acceptance, teacher permissions and viewer read-only access. Never treat API smoke tests as proof of browser staging.
4. Run real-device login/logout, two-school school chooser, school registration and admin invitation, teacher assignment, student reads/writes, marks and attendance, and viewer read-only tests against staging.
5. Integrate **actual** V46 UI features rather than relying on the experimental `v46-feature-bridge.mjs` contract. Check grade ledger, mark ledger, grade sheet, result/CDC calculations, IEMIS 2083 layout, ECD–12, print/PDF, staff, school settings and APK/PWA.
6. Verify all V46 Firestore collection paths and document shapes; execute read-only migration dry run with representative anonymized fixtures. Do not assume the V47 prototype marks schema matches V46.
7. Back up data, validate rollback, obtain explicit production approval, and only then plan a separate release. Never point staging at the V46 Firebase project.

## Current release decision
**HOLD: automated development CI green at `63c557e7`; Spark-only browser staging, real V46 integration and data migration verification incomplete.**
No production deploy or data migration authorized by this checklist.

## 2026-11-29 — verified release checkpoint
- Isolated V47 preview deployment **46226502998** succeeded from `c8183277`. URL: https://smss-exam-portal-v47--v47-test-mkxgy83q.web.app (expires 2026-12-06 UTC). Browser suite explicitly verified both matrix stages, independent dates, retained remarks and no-op save. This is not the production channel.
- V47 target-only audit **46226252725** succeeded: school active; 95 records in marks inventory. For first-term Classes 1, 6, 9 the full-grid diagnostic was incomplete; no complete preview. Missing pairs are not proof of missing migration because optional eligibility and incomplete entry require review.
- Post-migration source/target count workflow **46227133801** stopped at V46 students count with Firestore permission denied (code 7). Synthetic count tests passed. Do not retry with unchanged credentials, infer missing records from counts, or overwrite school data. An authorized read-only source credential or verified fresh source export is required.
- At `abbe3eff`, 12/14 workflows passed including Browser E2E. The academic comparison and Full Verification did not pass. Remaining release boundaries: official class publication with a trusted runtime compatible with free-plan constraints; direct Admin primary assessment and migrated evidence acceptance; real two-school and IEMIS report acceptance; backup/restore, quota validation and owner sign-off. No production deploy, billing change or V46 mutation.
