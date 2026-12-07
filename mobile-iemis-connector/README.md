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
- `android/ConnectorBrowser.java` and `ios/ConnectorBrowser.swift` implement separate allowlisted WebView navigation wrappers with TLS failure handling/default trust, navigation snapshots, and no remote JavaScript bridge. These are source prototypes, not compiled APK/IPA or a complete host implementation.
- The native app must wire the trusted transport, verified login/session observation, real IEMIS form reader, existing SMSS saved-only provider, local workspace, and lifecycle cleanup. Page-ready is NOT proof of authentication. Do not enable transfer by treating a loaded page or school code as authentication. No native form writer is implemented.
- If login requires a redirect or supported authentication flow not on the exact allowed origin, stop and review the official flow; do not disable TLS checks or broaden origins indiscriminately.
- JS unit tests exercise the native host contract with synthetic observations; Android/iOS compilation, real-device navigation and authenticated reads are still outstanding.
