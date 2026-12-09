# V46 Manual Mobile Importer — release decision record

## Verified candidate
- Application/test source: 433a1dc4fad3352d92c68adc71e6f7a244c4577c.
- Local verification: https://github.com/Babu3211/School-Exam-Portal/actions/runs/48100588984 (success; synthetic records).
- Chromium Pixel 7 viewport acceptance: https://github.com/Babu3211/School-Exam-Portal/actions/runs/48100588632 (success; synthetic records; not a physical phone).
- Web delta: https://github.com/Babu3211/School-Exam-Portal/actions/runs/48100588984/artifacts/16186831148 (not a complete Hosting tree or APK).
- Manual Mobile: saved source Excel, selectable Copy Table, scoped workbook review, Class 5 selection, logout. Attendance validated locally. Native mobile capture/fill UI not mounted in the manual fixture and candidate.

## Integration audit
- Main inspected at d59f5033b23d676a0b6cfb7843369ce011753db8; merge base 94eb84c79f8de3c34dfbb548f4c79a9bd10f62b7.
- Candidate is 135 commits ahead, 4 behind; 65 changed paths. Main-side changes since merge base are workflows (V45 integration check and two V47 rules workflows).
- No main-side application file changes reported by compare. This does not certify a merge or the full regression suite.
- Do not merge this QA branch wholesale: it contains legacy native Android/iOS and desktop fill experiments, unrelated to manual-only acceptance.
- Manual web delta relative to prior QA baseline consists of index.html, sw.js and mobile-iemis-connector/portal-entry.mjs. Its dependencies also include saved marks/attendance readers, portal-session, manual-workbook, preview, transfer and inline importer modules. The three-file delta alone is not deployable.
- Keep official IEMIS authorization, exact preview origin, role/school/year checks and manual review. No new native/automatic external form submission or integration without appropriate authorization. Do not relax those checks to enable production.

## Release gates (not satisfied)
1. Construct and independently review a complete, isolated manual-only preview tree with no newly enabled external writer; preserve existing desktop functionality and all non-importer files.
2. Verify exact deployed preview bytes and current real Admin read-only access; confirm school scope, saved source export and Android phone interaction without saving/publishing real marks.
3. Run full regression and verify backup/rollback, Admin/Teacher/Viewer permissions. Production gate requires independent actual evidence and separate approval; no false confirmation inputs.
4. Existing official APK offline upgrade proof (10007 to 10008) is for an earlier candidate, not this build. New signed candidate must match official package and signing identity, have an increased version, and pass device acceptance before publishing.
5. Do not release or claim direct IEMIS Fill. Normal school login does not itself establish approval for external automated integration.

No production deployment, main merge, Firestore write/rules activation, paid plan change, V47 or Accounting/Salary change was performed by this audit.

## Isolated Hosting checkpoint — 2026-12-08
- Deployment commit: 137f04c713be5a2b0cc15b2e31d3c785b755f78c. Source: 433a1dc4fad3352d92c68adc71e6f7a244c4577c.
- [Manual preview deployment and exact hosted-byte checks](https://github.com/Babu3211/School-Exam-Portal/actions/runs/48106348144) completed successfully, including exact origin, isolated cache identity and 10 hosted files. Preview: https://exam-portal-smss-95016--iemis-manual-v46-zk4ha8mu.web.app/ (7-day channel).
- [Candidate CI](https://github.com/Babu3211/School-Exam-Portal/actions/runs/48106347994) completed successfully; logs confirm syntax, PWA upgrade, manual-only workspace, XLSX roundtrip, saved marks, primary assessment and attendance tests. [Web delta artifact](https://github.com/Babu3211/School-Exam-Portal/actions/runs/48106347994/artifacts/16186599314) is not an APK or public release.
- Gate 1 complete for this isolated preview; gate 2 hosting-byte portion complete, authenticated real-school/device portion pending. No actual account, phone, native Fill, or real Save verified by these runs.
- [Offline baseline APK upgrade](https://github.com/Babu3211/School-Exam-Portal/actions/runs/48078613754) confirmed installation/update without launching; [signed candidate](https://github.com/Babu3211/School-Exam-Portal/actions/runs/47975497406/artifacts/16130591302) is from separate preflight commit eca33843b8cf2c3cbaf51952767bdcd7fe416572. Neither is evidence of the current manual build's actual device upgrade.
- Main comparison at deployment checkpoint: 138 ahead, 4 behind. Do not merge the whole QA history or stale draft PR #239. Build a reviewed minimal release candidate on current main only after live acceptance and authorization; keep actual data and desktop preview unchanged.

### Actual device acceptance (not yet run)
1. On Android Chrome and iPhone Safari, open the exact manual preview URL, sign in with an authorized Admin and select the correct school/year/class/term. Verify the saved marks load without making writes.
2. Open Marks Importer (Mobile); verify the manual workspace, Excel download/import using fictional test data, selectable Copy Table and paste, zero/absent values, Class 5 achievement columns and attendance source display. Do not save or publish real marks. Check logout clears access and school/role mismatch is denied.
3. Verify keyboard, touch, horizontal scrolling and reopening the preview. Record only device/browser version, pass/fail and error messages with student information removed. Desktop extension/official IEMIS acceptance is separate; manual mobile does not promise direct Fill.
4. Keep production deployment, force-update, and public signed APK release blocked until actual acceptance, exact release CI, live backup/rollback and separate release approval. No billing, Firebase rules, or production changes.

## Hosted startup correction and browser verification — 2026-12-09
- Browser fixture acceptance on Chromium Pixel 7 and WebKit iPhone 13 passed in run 48107618232; fictional records only.
- The first actual hosted anonymous startup check failed (48198618033). Diagnostic run 48199166129 identified ReferenceError: roleHas is not defined at line 411. The classic navigation script attempted dashboard rendering before module role helpers initialized.
- Isolated staging fix 2a30a7825ea5a7ed1dfc9d74997fbbe70279b669 defers initial dashboard rendering to the existing authenticated callback; no role checks removed. Deployment 0f1266f0d46e4eb5fd25faef9bb743ecfcb8f8ad uses a new isolated PWA cache identity. Exact hosted bytes verified in run 48199782492; regression run 48199782469 passed.
- [Hosted anonymous startup retest](https://github.com/Babu3211/School-Exam-Portal/actions/runs/48199166129), job 147950074533, passed on Pixel 7 Chromium and iPhone 13 WebKit. Exact build marker, full module startup, login inputs and hidden authenticated shell verified. Network limited to read methods, no login submitted and no writes. Service workers blocked in this test; not evidence of physical-device installation or live account access.
- Preview: https://exam-portal-smss-95016--iemis-manual-v46-zk4ha8mu.web.app/. Real authorized account and phone acceptance remains mandatory. No production merge, deployment, APK publish, data migration, real marks Save/Publish or billing change.

## Physical iPhone observation — 2026-12-09
- User supplied device screenshots of the actual isolated manual preview, showing the Mobile V1.7.1 QA workspace, Class 1 / First Term selection, Load Subjects, Select Subject, export/review controls, and an explicit direct Fill/Save disabled notice. This is evidence that the protected importer page renders on a physical iPhone; account identity/permissions and a successful marks fetch are not independently established. The subject had not been selected and Fetch/export controls were disabled in the screenshots. No student records were shown. Do not attach the screenshots to the public repo.
- A possible page-level horizontal overflow is visible. Existing scoped CSS already limits workspace width and allows result-table scrolling; root cause not established from the screenshots. Do not remove intentional table scrolling or claim a layout fix without reproduction.
- Next physical acceptance: select a subject with known saved marks and Fetch, verify workbook download, Copy Table selection and manual review with fictional worksheet inputs, attendance and Class 5. Record only pass/fail or counts and sanitized errors. Android native direct Fill is a distinct QA build; the manual preview does not enable direct Fill on either platform. No actual native Fill or automatic Save evidence, no production/APK release, no real data change.
