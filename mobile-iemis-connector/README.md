# SMSS Mobile IEMIS Connector — isolated development
This is a read-only mobile prototype, not a released app or a working live IEMIS integration. Based on the verified V46 Inline Preview commit 0c12c96. Existing extension and production systems are untouched.

## Implemented
- Reuses the existing V46 saved-only data provider response contract, IEMIS grid validator and transfer engine.
- Requires a verified active Admin session, exact school IEMIS number, year 2083, class, term, section and exact official/preview top-level origins.
- Requires a unique student IEMIS registration number; no name-only or roll-number fallback.
- Class 1–10 workspace with automatic Assessment (1–5), Mark Entry (6–10), Attendance routing and special Class 5 final form.
- Marks/Attendance/Class 5 Preview and in-memory rehearsal with score conversions. Existing data cannot be overwritten without explicit review. Fresh data and session are checked again before rehearsal.
- No network access, passwords, token extraction, CAPTCHA handling, persistent storage, native form writes, or deployment. Only synthetic CI fixtures.

## Native host contract
`createMobileConnector(host)` expects trusted native host methods:
- `session()`: active verified SMSS Admin session and matching IEMIS school/session; returns {id,admin,active,schoolCode}. The native host must invalidate id on logout, navigation to login, account/school changes, or WebView replacement.
- `verifyScope(context)`: verifies the current SMSS school/year with the existing saved-only provider and the actual IEMIS form, not a user-entered school code alone.
- `readIemis()`: returns {origin,grid} from the actual top-level official IEMIS page after explicit user action. Use only a permitted integration and verified DOM reader or official API. Do not inject into the login page.
- `readSaved(request)`: returns {origin,data} from the existing V46 provider `__SMSS_IEMIS_READ_SAVED_V1__`, after a real Admin sign-in. The response must be tied to the native-observed origin.

No WebView JavaScript bridge should be exposed to arbitrary websites. Use exact HTTPS host allowlists, verified top-level navigation, no TLS bypass, ephemeral local drafts, and clear on logout/background or navigation. Login and CAPTCHA remain in the official page under the user's control. If a supported login flow requires the system browser, do not capture credentials or migrate cookies.

## Remaining
1. Verify permitted integration with the official IEMIS form and login rules. Public API access is not established.
2. Build and test Android WebView and iOS WKWebView host adapters, reusing the approved native IEMIS form reader only after real authenticated tests. Validate provider origin and session, ID and full-mark mappings, error handling and mobile layout.
3. Test on actual Android and iOS, including iOS app signing/distribution, login, attendance, primary, optional subjects, existing marks and rollback. No live form writes or Save until separate explicit approval and verified safe workflow.
4. Review production integration and release. This branch does not deploy Firebase, change Firestore, modify existing APK/PWA, or publish real records.

Run `node scripts/test-mobile-iemis-connector.mjs`. CI is confined to this branch, uses synthetic data and needs no secrets.

## Native browser prototype (Phase 2)
- `native-host.mjs` adapts a trusted native transport into the preview engine. It validates exact observed top-level origins, navigation generations, active Admin/school session before and after each read, payload size, and app suspend/resume.
- `android/ConnectorBrowser.java` and `ios/ConnectorBrowser.swift` implement separate allowlisted WebView navigation wrappers with TLS failure handling/default trust, navigation snapshots, and no remote JavaScript bridge. The browser-launch wrappers now compile on Android and iOS Simulator; they are not a complete native data transport.
- The native app must wire the trusted transport, verified login/session observation, real IEMIS form reader, existing SMSS saved-only provider, local workspace, and lifecycle cleanup. Page-ready is NOT proof of authentication. Do not enable transfer by treating a loaded page or school code as authentication. No native form writer is implemented.
- If login requires a redirect or supported authentication flow not on the exact allowed origin, stop and review the official flow; do not disable TLS checks or broaden origins indiscriminately.
- JS unit tests exercise the native host contract with synthetic observations; Real-device navigation, signed iOS installation, authenticated native reads and live writes are still outstanding.

## Verified checkpoint — 2026-12-07
- Android isolated preview APK build and iOS unsigned Simulator build passed. Test APK identity is deliberately different; it must not be distributed as the update of the installed APK. The existing release requires original package, increasing versionCode and identical verified signing certificate.
- Existing test Hosting channel deployed at commit 2f499d8: https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app (Hosting version 3bba309715657b29). Eight files matched the commit, including the unchanged downloadable V1.7.0 archive. This is not a production deployment.
- Mobile entry is mounted inside the existing Admin IEMIS Importer menu. Native browser launch remains separate from native data read. Browser/PWA displays a manual official IEMIS link; no cross-origin data access is claimed.
- The archived reader, existing V46 saved-only provider, session adapter and preview engine passed integration tests with synthetic SDK and form fixtures.
- load-gate.mjs adds a fail-closed observation contract. The native adapter must independently observe a real Load and a fresh grid revision and must invalidate on navigation, session, scope or table changes. The gate alone cannot establish a live authenticated Load.
- A real device and authorized IEMIS workflow are required before native transfer is enabled. No production deployment, actual student record change or automatic IEMIS Save was made.

## Native read-only review pilot
- The existing SMSS portal hosts a separate Native Marks Review panel only on the exact test Hosting origin with the native Capacitor capture method. Existing Desktop Extension and Mobile Excel Review remain available. Explicit user confirmation of authorized review, an active Admin session and server-verified school/year 2083 are required.
- Android and iOS wrappers bundle the pinned reader and Load observer. The user manually signs in to the official IEMIS site, opens the Marks form, prepares the observer, manually presses the site's Load, and explicitly reads a matching form. A trusted user click and replacement of the rendered grid are necessary but not proof of a successful official backend request. The observer is limited to known Marks forms; Attendance and separate Class 5 Final require additional live-form verification.
- The native app returns only a bounded read-only snapshot to the exact preview portal, then closes the IEMIS browser. SMSS uses the existing saved-only provider and verifies the same Admin/school again. The review is memory-only and Test Fill is a snapshot rehearsal, never a live fill. Clear, logout, navigation and normal background handling remove the review. The UI does not offer an enabled Send or Save.
- Android uses WebView's ordinary page execution context, not an isolated JS world. Treat the capture as an untrusted snapshot and validate it; no arbitrary-site bridge or arbitrary code execution endpoint is exposed. iOS uses the client content world.
- These changes are a candidate for authorized device testing only. No production release, signed iPhone installation, official integration approval, real authenticated IEMIS test, or original-APK signing continuity has been established. The Android debug identity remains distinct.

The pilot is permitted only as a read-only test on the existing preview channel. Backgrounding invalidates a returned review, including in-flight SMSS validation or rehearsal; the expected native capture activity is the only exception. The Android Emulator runtime must still pass separately, and real school/device use requires an authorized IEMIS workflow. A successful compile or Hosting preview does not authorize a live release.

## Special-form review candidate (offline)
The shared snapshot review now accepts attendance and separate Class 5 Final with the existing term, ID and full-mark rules. A special-form observer factory is available for synthetic fixture testing, but the bundled native observer and live pilot UI remain marks-only. The actual Load button and table lifecycle for these two forms must be verified in an authorized IEMIS session before enabling their native capture. No write or Save path is included.

## iOS simulator runtime verification
The separate SMSSIEMISRuntime logic test target uses Apple's WKWebView simulated request API with fictional HTML and a restrictive Content Security Policy. It compiles the same ConnectorBrowser and bundles the exact reader/observer, tests the scope and navigation guards, and rejects capture without a user Load. It does not establish live IEMIS compatibility, install a signed iPhone app, or test a real school. The native special forms remain disabled pending authorized live verification.

## Free iPhone PWA fallback
Mobile Excel Review accepts the existing versioned and scoped Copy Table format as ordinary editable text, as well as the two-sheet .xlsx file. Paste must retain school/year/class/term/section, identity and component headings. A separate Prepare Copy Table action rechecks the current saved marks before producing a selectable text snapshot. iOS uses native text selection and Copy, with no clipboard-read permission, native signing or App Store required. This remains manual, not a direct IEMIS form fill; previously copied system clipboard content cannot be revoked. Production is unchanged.

## Mobile entry: no IEMIS form-read prerequisite
The Mobile submenu starts with saved SMSS source selection, Excel/Copy Table review, and an optional official IEMIS browser link. The native form-reader pilot remains in source and standalone tests, but is not mounted in either importer submenu. The Desktop Read IEMIS Form workflow is unchanged. Mobile source export does not certify IEMIS target marks or write to IEMIS.

## Mobile Class 5 source selection — verified CI checkpoint
Commit bb57892a76b0a27bd4e5ca92234a634f5d9beb18 passed workflow run 47855730962 (unit/regression tests and isolated Android APK compilation). The Class 5 Final source selector locks class 5 and final term, invalidates old results on selection changes, and updates the PWA cache. This run skipped Hosting deployment because the explicit preview marker was absent; this documentation-only checkpoint requests the existing guarded preview deployment. No production deploy or real IEMIS write is authorized.

### Authenticated acceptance checklist (not yet verified)
- On the exact V46 preview origin, sign in as authorized Admin; open Mobile, confirm no Desktop Extension or Read IEMIS Form control, select Class 5 Final and check locked class/term. Return to normal Marks and verify both selectors unlock.
- Use an authorized existing saved source with class, term, subject and school/year verified; compare counts and components to SMSS without displaying personal student details in logs. Test Excel and selectable Copy Table; change selection and confirm export is disabled until fresh Fetch.
- On iPhone Safari/PWA and Android, test native text selection, worksheet download, navigation and logout. This is manual transfer only, not a claim of automatic IEMIS form fill.
- On Desktop, verify the separately installed V1.7.0 extension and read-only IEMIS form/SMSS comparison with official sign-in. Do not submit or save real marks without explicit approval. Native direct fill remains disabled pending authorized implementation and verification.
- Do not distribute the isolated debug APK as an upgrade. Existing APK package, original signing certificate, versionCode and production release gates must be verified separately.


## Mobile native Fill QA branch checkpoint — 2026-12-08
The earlier no-read Mobile menu remains the web/PWA fallback. This isolated QA branch mounts Native Marks Review only on the exact preview origin in a supported native app. Android source now includes reviewed handoff and fixed bundled writer/refresh assets; the app requires explicit native confirmation, official login and a fresh matching Load. The ordinary browser has no native Send capability. No automatic Save is implemented. A second official form load is required after returning from review; reuse of an authenticated login is not established.

CI run 48000975288 passed the synthetic writer, reader, mock native Send, stale saved marks, PWA and V46 preservation checks at cc08f68d9513e3611e47013d4239b5ea6c1983ea. Android compile is tracked separately in that run. The new offline runtime workflow checks the existing reader on an Android emulator and the native Send UI with a mock plugin in Chromium and WebKit mobile browser engines. These are not actual device native Fill tests.

Release blockers: verified official integration permissions; native app compile, actual Android WebView Fill with fictional local form, authorized real-school read/Fill without Save; iOS native Fill implementation, signed device distribution and acceptance; real special Class 5/attendance form verification; production candidate, backup, permissions and original APK upgrade gates. Do not publish a debug APK as an upgrade or save actual marks as a test. No credentials, student information or real marks should enter CI or issue logs.
