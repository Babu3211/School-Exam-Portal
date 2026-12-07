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
    private let resourceBundle: Bundle
    private var generation = 0
    private var ready = false
    private var pending: WKNavigation?
    private var observerKey: String?
    init(site: Site, resourceBundle: Bundle = .main) {
        self.site = site
        self.resourceBundle = resourceBundle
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
        observerKey = nil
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
    // Internal native API only. No exposed message handler or enabled UI
    // caller. The trusted host must prove authenticated scope and a fresh Load.
    func readVerifiedForm(_ observation: [String: Any],
                          completion: @escaping ([String: Any]?, String?) -> Void) {
        let before = snapshot()
        guard site == .iemis, before.ready,
              observation["loadConfirmed"] as? Bool == true,
              let expected = observation["context"] as? [String: Any],
              let url = resourceBundle.url(forResource: "smss-iemis-reader", withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8),
              source.utf8.count <= 1024 * 1024 else {
            completion(nil, "Verified IEMIS Load and bundled reader required")
            return
        }
        let script = "try { return {ok:true, grid: (" + source + ")(observation)}; } catch (error) { return {ok:false}; }"
        webView.callAsyncJavaScript(script, arguments: ["observation": observation],
                                    in: nil, in: .defaultClient) { [weak self] result in
            guard let self else { completion(nil, "Browser closed"); return }
            let after = self.snapshot()
            guard after.ready, after.generation == before.generation, after.url == before.url,
                  case .success(let value) = result,
                  let envelope = value as? [String: Any], envelope["ok"] as? Bool == true,
                  let grid = envelope["grid"] as? [String: Any],
                  let observed = grid["context"] as? [String: Any],
                  let bytes = try? JSONSerialization.data(withJSONObject: grid),
                  bytes.count <= 8 * 1024 * 1024 else {
                completion(nil, "Verified form read failed")
                return
            }
            for key in ["schoolCode", "year", "className", "term", "section", "nativeExamTerm"] {
                guard expected[key] as? String == observed[key] as? String else {
                    completion(nil, "IEMIS form scope changed"); return
                }
            }
            completion(grid, nil)
        }
    }
    private func asset(_ name: String) -> String? {
        guard let url=resourceBundle.url(forResource:name,withExtension:"js"),
              let source=try? String(contentsOf:url,encoding:.utf8),
              source.utf8.count<=1024*1024 else { return nil }
        return source
    }
    private func unchanged(_ before:Snapshot)->Bool{
        let after=snapshot()
        return before.ready && after.ready && before.generation==after.generation && before.url==after.url
    }
    // All execution is in the isolated client world and only after a native
    // user action. No message handler or externally supplied JS is accepted.
    func armMarkObserver(_ completion:@escaping (String?)->Void){
        let before=snapshot(), previous=observerKey ?? ""
        observerKey=nil
        guard site == .iemis,before.ready,let source=asset("smss-iemis-observer") else{
            completion("Open the IEMIS Marks form first");return
        }
        let key="__smss_"+UUID().uuidString.replacingOccurrences(of:"-",with:"")
        let script="try {const old=globalThis[previous];if(old)old.dispose();if(Array.from(document.querySelectorAll('input[type=password]')).some(e=>e.getBoundingClientRect().height))return false;Object.defineProperty(globalThis,key,{value:("+source+")(),configurable:true});return true;}catch(e){return false;}"
        webView.callAsyncJavaScript(script,arguments:["key":key,"previous":previous],in:nil,in:.defaultClient){[weak self] result in
            guard let self,self.unchanged(before),case .success(let v)=result,v as? Bool == true else{
                completion("Open the correct form and prepare again");return
            }
            self.observerKey=key;completion(nil)
        }
    }
    func captureObservedMarks(_ school:String, completion:@escaping ([String:Any]?,String?)->Void){
        let before=snapshot(),key=observerKey
        observerKey=nil
        guard site == .iemis,before.ready,let key,
              school.range(of:"^[0-9]{5,20}$",options:.regularExpression) != nil,
              let source=asset("smss-iemis-reader") else{
            completion(nil,"Prepare and manually Load the form first");return
        }
        let script="const o=globalThis[key];try{if(!o)return null;const v=o.confirm();if(v.context.schoolCode!==school||v.context.year!=='2083')return null;return ("+source+")(v);}catch(e){return null;}finally{if(o)o.dispose();delete globalThis[key];}"
        webView.callAsyncJavaScript(script,arguments:["key":key,"school":school],in:nil,in:.defaultClient){[weak self] result in
            guard let self,self.unchanged(before),case .success(let v)=result,
                  let grid=v as? [String:Any],let scope=grid["context"] as? [String:Any],
                  scope["schoolCode"] as? String == school,scope["year"] as? String == "2083",
                  grid["mode"] as? String == "marks",let data=try? JSONSerialization.data(withJSONObject:grid),
                  data.count<=240000 else{
                completion(nil,"Fresh matching Marks form required (or form too large)");return
            }
            completion(grid,nil)
        }
    }
    // Default TLS trust evaluation is deliberately not overridden.
}
