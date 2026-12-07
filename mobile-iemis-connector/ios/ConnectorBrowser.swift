import Foundation
import WebKit

/// Read-only browser prototype. No message handler, user-script injection or credential access.
@MainActor
final class ConnectorBrowser: NSObject, WKNavigationDelegate, WKUIDelegate {
    enum Site: String {
        case portal = "exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app"
        case iemis = "emis.cehrd.gov.np"
        var home: URL { URL(string: "https://" + rawValue + "/")! }
    }
    struct Snapshot {
        let url: String
        let generation: Int
        let ready: Bool
    }
    static func allowed(_ site: Site, _ url: URL?) -> Bool {
        guard let url, let c = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return false }
        return c.scheme == "https" && c.host?.lowercased() == site.rawValue
            && (c.port == nil || c.port == 443) && c.user == nil && c.password == nil
    }
    let site: Site
    let webView: WKWebView
    private var generation = 0
    private var ready = false
    private var pending: WKNavigation?
    init(site: Site) {
        self.site = site
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        self.webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
    }
    func invalidate() {
        generation += 1
        ready = false
        pending = nil
    }
    func open() {
        invalidate()
        webView.load(URLRequest(url: site.home))
    }
    func snapshot() -> Snapshot {
        Snapshot(url: webView.url?.absoluteString ?? "", generation: generation,
                 ready: ready && Self.allowed(site, webView.url))
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let frame = action.targetFrame else { decisionHandler(.cancel); return }
        if frame.isMainFrame && !Self.allowed(site, action.request.url) {
            invalidate()
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if response.isForMainFrame {
            let http = response.response as? HTTPURLResponse
            if !Self.allowed(site, response.response.url) || !response.canShowMIMEType
                || (http?.statusCode ?? 500) >= 400 {
                invalidate()
                decisionHandler(.cancel)
                return
            }
        }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        invalidate()
        pending = navigation
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if let pending, pending === navigation, Self.allowed(site, webView.url) { ready = true }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { invalidate() }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { invalidate() }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { invalidate() }
    // Default TLS trust evaluation is deliberately not overridden.
}
