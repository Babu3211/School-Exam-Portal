# SMSS IEMIS Test for iPhone

This isolated Xcode target tests two native WebViews and the existing Android IEMIS parser on a physical iPhone. It opens the normal official login pages. The reader returns the selected year and class plus student and mark-column counts to the app. SMSS saved-mark retrieval, Auto Match, One Click Fill, attendance and Class 5 are outside this build.

## Install on a personal iPhone

1. On a Mac with Xcode and Node.js 20 or newer, check out this branch. Open `mobile-iemis-connector/ios/SMSSIEMIS.xcodeproj`.
2. In Xcode, add your Apple Account, then choose your Personal Team under **Signing & Capabilities**. If the bundle identifier is already claimed, append a unique suffix.
3. Connect and trust your iPhone, enable Developer Mode if prompted, select the iPhone as the run destination, and press **Run**. For free signing, run from Xcode again when the seven-day provisioning profile expires.
4. Sign in to IEMIS through its normal login screen, open **Manage Exam → Marks Entry (1–12)**, choose the filters and use IEMIS **Load**. Tap **Read Marks Form**. A result requires a recognizable marks grid. Keep the official Save button untouched during testing.
5. Switch to **SMSS** to verify that its official login opens independently. Switching back keeps the current IEMIS WebView. The two in-memory browser stores are independent and are discarded when the app process exits.

The generated JavaScript comes from the same signed-off archive and generator used by the Android preview. The test target contains no app-level write command, app-managed credentials, proxy, server deployment or Firebase billing integration.
