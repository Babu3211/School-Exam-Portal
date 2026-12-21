# Handover — V47 Online Result (2026-12-22)

## Current state (done before this handover)
- V47 live: https://smss-exam-portal-v47.web.app (branch `smss-v47-multischool-work`).
- V47 Firestore Rules live: blob `9ec99b0655cfe9522fca4aa6a59b4b001965c4c3`.
- School 300160003: Admin + assigned-Teacher internal Save ON (`sparkReviewedClassSavesEnabled`, `sparkAssignedTeacherInternalSaveEnabled` = true).
- V46 (exam-portal-smss-95016): Rules deny-all; Hosting = required-update page (browser → V47, old APK → download V47 APK).
- APK: release `v47-android-470010`, `SMSS-Exam-Portal-V47.apk`, sha256 `f8c3c28bd61f3aade48f1fb1e673dd5069f26a70cdfdcab132a3896151a0e712` (emulator upgrade-tested; physical phone check pending).
- Class 8–10 first-term: 11 missing settings created. Class 9 Economic setting still missing (add in Subject Manager).

## Online Result — what already exists in code
- `v47/online-result-publish.mjs`: School Admin publishes verified Main Ledger Grade Sheets of one class + term (all or chosen students) as encrypted per-student sheets.
- `v47/online-result-seal.mjs`: Result Code = first 2 letters of first name + first 2 of last name + class (e.g. `BAKH-10`).
- `v47/online-result.mjs`: public page; opens a sheet only with the Result Code.
- Publish UI is wired into `v47/grade-report-console.mjs` (Grade Sheet page).
- Rules gate: publishing allowed only when the school document has `onlineResultPublishingEnabled == true` (2 references in `v47/firestore.rules`).

## Gap / next steps
1. **Nothing sets `onlineResultPublishingEnabled`.** Add a Super Admin control (admin console) or an owner-run create/update script (Cloud Shell, like `v47/diagnostics/cloud-shell-v47-review-fixes-20261221.mjs`) that sets only this one field on `schools/300160003` with `currentDocument.updateTime` precondition. Get owner confirmation before turning it on.
2. Test publication end to end in the emulator (`v47/test-online-result*.mjs`, browser E2E) — per student, per class, all classes.
3. Check Online Result page on phone (scroll/fit) and the Result Code for students with one-word or Nepali-only names.
4. Decide which class/term to publish first (first term marks for Classes 8 CS and 10 Science are still incomplete — finish entry before publishing those classes).
5. Deploy: commit to `smss-v47-multischool-work` → wait for push runs (Full Verification may fail; `V47 real browser emulator E2E` must pass) → dispatch `v47-preview-hosting.yml` → dispatch `v47-production-hosting.yml` with
   `reviewed_commit=<sha>`, `preview_run_id=<preview run>`, `approval="STAGE V47 DAILY WORK UPDATE <sha> DRAFT ONLY PRIOR ROLLBACK SPARK BACKUP QUOTA VERIFIED"`
   (the ADMIN INTERNAL mode now fails because Teacher Save is on by owner decision).
6. Rules change needed? Then update pins (`v47-verified-rules-activation.yml`, `v47/diagnostics/activate-reviewed-rules.mjs`, `v47/test-production-marks-guard.mjs`, `v47/diagnostics/activate-school-internal-save.mjs`) and dispatch rules activation with `ACTIVATE REVIEWED V47 RULES` + new blob.

## Tools that work from the Claude session
- `gh` CLI (REST only) can dispatch workflows and read logs for this repo.
- Cloud Shell (`~/m47`, account bkkhanal.bk@gmail.com) via cloud browser for live Firestore reads/writes.
