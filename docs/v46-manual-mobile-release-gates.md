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
