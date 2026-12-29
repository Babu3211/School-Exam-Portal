# SMSS Exam Portal V47: read before changing or releasing

- Live portal: https://smss.babukrishnakhanal.com.np, on the owner's HedzTech hosting (Node + PostgreSQL). **Firebase is retired since 2026-12-24.** Never deploy the portal, rules or data to Firebase, and never switch the disabled Firebase workflows back on.
- V47 source branch: `smss-v47-multischool-work`. `main` is the old V46 line; do not merge the two.
- Release: push to `smss-v47-multischool-work`, wait for `hosting-server.yml` (all parts) to pass, then push the same commit to `ops/hosting-release`. That replaces the program only; data stays, and it goes back by itself if the new version does not start.
- `v47/firestore.rules` is still the live access control: the hosting server runs that file as it is. `hosting/` holds the server and the replacement for the Firebase SDK.
- Old Firebase data is a frozen copy. Delete it only when the owner says so.
- The repository and its logs are public: no student data, names, emails, marks or keys in code, commits or logs.
- `smss-exam-portal-v47.web.app` only shows the "moved" page (`hosting/moved`), needed by people with the old app or link.
- Free demo: `/demo/` serves the same screens on its own database (`demo.json` on the hosting), one private copy per visitor, removed after 24 hours (`hosting/demo.mjs`, sample school in `hosting/build-demo.mjs` and, for staff, salary, accounts, attendance and assessment, `hosting/demo-sample.mjs`). The demo's Online Result link carries `?view=`: another phone reads only the published results of that copy. School requests: `/school-registration`, approved on `admin.html` (`hosting/schools.mjs`).
- Paid year: `hosting/plans.mjs` keeps each school's end date and payments in `v47_school_plans/`. When the year ends the server sets the school's `active` to false; a payment recorded by the Super Admin on `admin.html` starts it again for one year. A school with no plan (the owner's own) has no end date.

## Classes 11 and 12, late students, banks (since 2083-09-09 B.S.)
- Classes 11/12 and the 3rd Term use the Main Mark Ledger like every other class (`v47/class-scope.mjs`). Who takes a subject: `elective_roster_manifests/{class}_{subject}`; no document = the whole class. Grades: `v47/upper-grading.mjs` (Theory 35%, Internal 40%, credit-weighted GPA). The old `neb-*` private route is no longer reachable.
- Streams: every General and Technical subject of Classes 9–12 is in `v47/stream-subject-catalog.mjs`. In 11/12 a student's stream is not stored: it is the subjects they take (`streamOf`), chosen in "Subjects of Each Student" (9/10: "Stream of Each Student"). In 11/12 Science, Commerce, Education, Arts and Law (`generalStreams`) are the usual practice of schools, not an official list. Sources: CDC curricula 2077/2078 and the NEB marks table; what they leave open the school chooses, never guessed in code. Technical subjects with other credit hours than the General one carry " (Technical)" in the name.
- Classes 9/10: each student's Optional I/II is set in one table, Students > Optional Subjects (`v47/optional-subjects-panel.mjs`); marks saved in an earlier choice stay stored. Any other subject of 9/10 may have a list in `elective_roster_manifests` as in 11/12 (`mayHaveSubjectList`), but only of today's `classVersion`; no list = whole class. A Technical student keeps `Not Taken` as Optional I/II.
- Teacher's Marks Entry (`v47/teacher-subject-opening.mjs`): a fault of one subject (closed, no full marks, old student list) closes only that subject and is named; the others open. Optional I/II open with those who chose, when the saved list names exactly them. A subject without full marks says so right above Show Students, which never stays dimmed for that reason; the School Admin sees and fills every missing one of Classes 1–12 at the top of Subjects & Assessment Settings (`v47/missing-full-marks-panel.mjs`; the number of Classes 1–5 is typed, never guessed). Test: `hosting/test/test-teacher-students.mjs`.
- Saved marks follow the class: a student who joins or leaves later does not close a ledger; a new Save must hold exactly today's students.
- Subjects have one place for the School Admin: "Subjects & Assessment Settings" (`subject-manager.html`). `subjects.html` is only the list for Viewers and Teachers; its menu link is hidden for the Admin (`dashboard-layout.css`).
- V46 marks (`marks`) are closed on every screen since 2026-12-28, by the owner's decision: only the Main Ledger is shown and filled in. The records stay stored. All of them came over; the page "Bring Earlier Marks" was removed the same day, as the owner asked, and nothing of V46 is brought in any more. The Rules still allow a first Save for a part of the class (some First Term ledgers hold one).
- Every change of `v47/firestore.rules` needs its step in `v47/diagnostics/*-candidate-rules.mjs` (head: `streams-9-10-candidate-rules.mjs`).
- Accounts: `bank_transfer` moves money between the school's own accounts and is ticked in each bank's statement (`cleared`, `clearedTo`).
- Accounts at year end: `v47/accounts-year-end.mjs` (statements for the auditor, asset register, findings, `accountChecks`) and `v47/accounts-social-audit.mjs` (Schedules 1 and 2). What a person types there is kept in `book.school.audit`, never a figure the vouchers already give.
- Run the browser tests without Firebase: `node --import ./hosting/test/browser-hooks.mjs v47/browser-e2e/run.mjs` with the variables of `hosting-server.yml`.

## IEMIS Importer (V46's own, since 2083-09-09 B.S.)
- Menu "IEMIS Importer" (School Admin): V46's two pages, unchanged. `v47/build-iemis-connector.mjs` copies V46's files into the build at their old paths and changes only the address; never fork them. The V47 part is only `v47/iemis-saved-marks.mjs` (reads the Main Ledger) and `v47/iemis-connect.mjs` (session and names the apps ask for).
- Apps: `.github/workflows/iemis-apps.yml`. Android's importer comes from tag `v46-mobile-v1.0.133`, Windows and the extension from this branch: they had different Fill code in V46, so do not merge them. Publish by pushing to `ops/iemis-apps-release`, only when the owner approves.
- IEMIS's own Save is always pressed by the person. Test: `hosting/test/test-iemis-importer.mjs`.

## Speed (since 2083-09-12 B.S.)
- Reads asked for at the same moment go as one `batch` request (`togetherReads` in `hosting/firestore-client.mjs`, `together` in `hosting/service.mjs`); every read still passes the Rules by itself. So ask for records side by side (`Promise.all`), never one after another in a loop.
- `hosting/build-release.mjs` strips spaces and comments and packs files with Brotli; the IEMIS files stay as they are. `menu-icons.webp` keeps one address in every release.
- "Save all subjects" in Marks Entry saves up to six subjects at the same time (`v47/subjects-side-by-side.mjs`), each through its own unchanged verified Save; Optional I/II of 9/10 come last because the first of them may update shared lists. Test: `hosting/test/test-save-all.mjs`.

## Missing marks notice for teachers (since 2083-09-14 B.S.)
- `v47/teacher-missing-marks.mjs`: on a teacher's Home and in a box that comes back every 30 minutes, what is still not in the Main Ledger by term, class and subject. Read only. A term counts when it is added in Examinations or the teacher has marks in it, unless the School Admin unticks it there (`school_settings/marks_reminder`, `off`). Never shown over Marks Entry. Test: `hosting/test/test-missing-marks.mjs`.

## Home's top banners and menu (since 2083-09-14 B.S.)
- `v47/signed-in-name.mjs`: the greeting's name comes from the account, `school_settings/member_names`, the linked Staff record, the V46 role record (Admin only), or the one Staff record with the login's email; else the first part of the email. Shown to that person only.
- `v47/nepali-day.mjs`: weekday, date and tithi. The days on which the printed calendar differs from the calculated tithi are listed in `PRINTED` for 2083; add those of 2084 when that year starts.
- `v47/home-notices.mjs`: the number on the bell. Teacher: subjects with marks missing. School Admin: one for each class and term with marks missing, and the end of the paid year. It follows the tick in Examinations. Test: `hosting/test/test-home-header.mjs`.
