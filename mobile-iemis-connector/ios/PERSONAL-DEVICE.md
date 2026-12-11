# iPhone native device checkpoint — 2026-12-11

This isolated branch resumes the existing WKWebView read-only pilot at b5c4bd94c0be7bca284f925174d54788bc392e6b, not the Android 10131 release branch. Existing iOS simulator runtime CI 48006280976 succeeded; do not repeat those tests simply to establish compatibility. Work Mode PWA investigation did not establish a permitted public write API or direct browser Fill; no PWA release was created.

## Local device installation (Apple Personal Team)

Prerequisites: access to a Mac with full Xcode, Node.js 20+, npm, CocoaPods, Ruby xcodeproj, an iPhone and the owner's free Apple Account. No paid Apple Developer membership is required for personal Xcode testing. Apple Personal Team provisioning expires after seven days, so renew by running the same project with the same Apple Account and bundle identifier from Xcode before expiry. No permanent free distribution or automatic renewal is promised.

```bash
git clone --branch feat/v46-iphone-personal-wkwebview --single-branch https://github.com/Babu3211/School-Exam-Portal.git smss-iphone-source
cd smss-iphone-source
bash mobile-iemis-connector/ios/prepare-personal-device.sh "$HOME/smss-iphone-device"
```

Use the generated App workspace. Select the App scheme, your iPhone, and the App target's Signing & Capabilities. Enable automatic signing, select your Personal Team, and use a unique bundle ID if requested. Keep the same bundle ID for later renewals. If prompted on your own iPhone, enable Developer Mode using Apple's instructions. Run from Xcode. Enter any Apple Account details only in Xcode; never in repository files, CI, or chat.

Apple references:
- https://developer.apple.com/help/account/basics/about-your-developer-account/
- https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices

## Scope and acceptance

- First verify the isolated preview is reachable and the app's native capture menu is actually present; the script targets the existing QA preview, not production.
- Verify actual iPhone launch, manual SMSS and official IEMIS logins, class/term/subject selection and read-only capture after a fresh Load. Do not log real student information or credentials.
- Existing Swift native plugin is read-only. No Fill is implemented by this checkpoint. Its session/observer currently uses the older 2083-only and fresh-Load rules; do not claim the current Android Fill lifecycle or selected-year features have been ported.
- After real-device read acceptance and permitted integration, reuse the current Android/Windows reviewed writer and matching session, source, target and plan guards in a separate iOS-only change. Keep the same authorized IEMIS WebView during review; never invoke automatic Load or Save, never access private APIs without permission. Test with fictional forms before authorized live no-Save acceptance.
- No production, Android, Windows, Firebase, student data, or billing changes. No build, signing, install, new simulator run, real iPhone Read or Fill has been verified for this checkpoint.
