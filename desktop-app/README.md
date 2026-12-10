# SMSS Exam Portal Desktop — Windows test candidate

This separate Windows x64 installer uses the existing live V46 website and official IEMIS origin, with no browser extension or new Firebase project. App navigation switches between retained WebContentsView instances in separate memory-only Chromium sessions. SMSS and IEMIS credentials are entered only on their original pages. Closing the app or server session expiry may require login again.

Use SMSS Admin Login, IEMIS Workspace, select the official year 2083/class/term/subjects, press official Load, then Read IEMIS, Read SMSS / Compare. Read-only fallback cannot authorize Fill. Fill requires verified Load, unchanged saved marks and target, exact school and active Admin session, reviewed hashes and an explicit native confirmation. Save is never invoked by the app. Do not save real marks during candidate testing.

The first candidate is marks-only. Attendance, Class 5 Final, Excel/paste in the native workspace, portal popup/printing compatibility, signed installer and automatic Windows updates need separate validation. Existing website functionality is not changed. Windows signing is not configured; the generated installer is unsigned and not a public production release. No automatic updates or new Firebase billing.

Build: from repository root emit reader/observer/writer/refresh into desktop-app/bundles with the pinned emit-reader script, then npm install inside desktop-app and npm run dist. CI verifies scope, existing fictional fixtures, script syntax and installer checksum. A real Windows machine and authenticated IEMIS form are required before public release.
