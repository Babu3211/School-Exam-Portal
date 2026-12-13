# V47 35-topic synthetic verification evidence — 2026-12-08

Verified source commit `abdaef43a90a76a132355075f1fa5d943de11f4f`, GitHub Actions run [48049761113](https://github.com/Babu3211/School-Exam-Portal/actions/runs/48049761113), job 147420125391. Exact recorded PASS lines below. This is retrospective evidence for that commit only, NOT approval of the new candidate, live operation, official CDC/IEMIS/NEB approval, full V46 parity, or release. No live record changes. IEMIS Importer work and all migration paused per owner. Existing IEMIS calculation compatibility preserved.

1. **Dashboard desktop/mobile** — PASS dashboard reference at desktop/laptop/mobile; synthetic screenshots retained
2. **School Profile** — PASS native School Profile immediately mounted with verified school data and admin controls
3. **Student Information mobile** — PASS native Student Information on mobile, no standalone page request, records and Admin controls gated
4. **Student edit** — PASS Chromium Student Information: Admin name/optional roll edit, named manifest version, stale editor denial, Viewer read-only and foreign school/marks unchanged
5. **Staff Management** — PASS native Staff management and scoped controls: school_admin
6. **Staff XLSX** — PASS Staff XLSX import: all 11 fields, leading zeros, no overwrite, same-school duplicate, cross-school isolation, cancelled confirmation, revoked admin and Viewer read-only
7. **Teacher account XLSX** — PASS real XLSX Teacher accounts, duplicate rejection, Staff transaction, inactive login, activation, tenant isolation and class/subject assignment
8. **Users and Roles** — PASS native Users & Roles school scope, verified member list, no duplicate login and mobile
9. **Viewer restrictions** — PASS School Admin isolated Viewer account, inactive membership, activation, tenant denial
10. **Multi-school isolation** — PASS real Chromium: 2 schools, 4 accounts, wrong-school login denied, shared session, Spark Grade Ledger, watermarked Grade Sheet, XLSX, logout; third school onboarding
11. **Super Admin onboarding** — PASS Super Admin account creation, inactive registration, blocked inactive login, activation and new-school login; malformed legacy registry shown read-only; idle session locked
12. **Class catalogue** — PASS class-specific subject catalogue, custom subject names and exact class handoff to Assessment Settings: 11111001
13. **ECD subject settings** — PASS ECD–12 independent custom subject and Assessment Settings UI create: ECD / 11111001
14. **Grade 12 subject settings** — PASS ECD–12 independent custom subject and Assessment Settings UI create: 12 / 11111001
15. **Exam terms** — PASS native Examination Management with fresh verified terms and Admin control
16. **Primary assessment settings** — PASS primary Settings calculator browser: Nepali and English digits, derived full marks, invalid/declined input, term reset and zero writes
17. **Configured marks maxima** — PASS configured custom primary maxima: Admin settings, audit, class entry, over-maximum rejection, Excel, saved draft reload and school isolation
18. **Admin original grid draft save** — PASS original grid complete-subject Draft save, reload, revision and no official or foreign change: 11111001
19. **Teacher mark draft workspace** — PASS native Teacher Marks Entry immediate render with verified duty scope
20. **Admin private draft review** — PASS same-page Teacher to Admin Draft private review: explicit cancel/confirm, concurrent Teacher revision and Admin snapshot changes rejected, exact saved snapshot, repeat preserved, term reset, official pointer unchanged
21. **Synthetic publication transaction** — PASS real browser Admin Draft to authenticated API stage and commit; atomic pointer, audit, saved revision, original data and second school verified
22. **Mark Entry Ledger** — PASS native mark-entry-ledger verified scoped controls: school_admin
23. **Mark Ledger** — PASS native mark-ledger verified scoped controls: school_admin
24. **Grade Ledger** — PASS native grade-ledger verified scoped controls: school_admin
25. **Grade Sheet** — PASS native grade-sheet verified scoped controls: school_admin
26. **Report tab navigation** — PASS native ledger tabs keep class/term, reset source/result and preserve same dashboard: school_admin
27. **CDC Grade 1–3 language drafts** — PASS lower-language staged draft 3 english: separate date, scores, reload and school isolation
28. **CDC Grade 4–5 assessment** — PASS browser science assessment draft Grade 5: source rows, date, save, reload, update and isolation
29. **CDC annual PDF** — PASS CDC annual annex synthetic A4 PDF: annex-4-grade-4 — 6 columns, 7 rows, one page
30. **Attendance** — PASS native Attendance immediate shell and verified controls: school_admin
31. **Question Paper practice** — PASS real Question Paper browser: 11-subject library, Computer and Math generation, actual unreviewed landscape DOCX, Viewer generation denied
32. **Certificate / Gallery archive** — PASS native Certificates and Gallery verified role, mobile and cleanup: school_admin
33. **NEB private draft** — PASS actual NEB subject-specific Admin and Teacher private Save/reload, immutable review, stale assignment refusal and official data unchanged
34. **Reports / Excel** — PASS Reports native V46-style main-document rendering, no iframe or report page request, verified school controls ready
35. **Session and idle timeout** — PASS private-device opt-in survives fresh browser context; logout, default session and one-hour expiry deny restore

## Open boundaries
- Certificate issue / transcript creation are not implemented by archive viewing. Question paper is practice only. CDC official publication remains unapproved. Daily Leave not supported by the existing daily Boolean schema. Subject attendance is paginated and partial saves are possible.
- Mark draft Save is not official publication. Trusted publication on the Spark-only deployment requires separately reviewed live operator configuration and scope authorization.
- Actual devices, live acceptance, quota, backup/rollback, Rules activation, preview, production and signed APK release remain separately gated. No migration before functional acceptance; no real mark publication.
