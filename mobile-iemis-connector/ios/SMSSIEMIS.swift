import SwiftUI
import WebKit

@main
struct SMSSIEMISApp: App {
    var body: some Scene {
        WindowGroup { ImporterView() }
    }
}

enum Site: String, CaseIterable, Identifiable {
    case iemis = "IEMIS"
    case smss = "SMSS"

    var id: Self { self }
    var host: String {
        switch self {
        case .iemis: return "emis.cehrd.gov.np"
        case .smss: return "exam-portal-smss-95016.web.app"
        }
    }
    var home: URL { URL(string: "https://" + host + "/")! }

    func allows(_ url: URL?) -> Bool {
        guard let url else { return false }
        return url.scheme == "https" && url.host == host
            && (url.port == nil || url.port == 443)
            && url.user == nil && url.password == nil
    }
}

@MainActor
final class SiteBrowser: NSObject, ObservableObject, WKNavigationDelegate {
    let web: WKWebView
    let site: Site
    @Published var status = ""
    @Published private(set) var ready = false
    private var navigationGeneration = 0

    init(site: Site) {
        self.site = site
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        self.web = WKWebView(frame: .zero, configuration: config)
        super.init()
        web.navigationDelegate = self
        web.allowsBackForwardNavigationGestures = true
    }

    func openIfNeeded() {
        guard web.url == nil else { return }
        web.load(URLRequest(url: site.home))
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.targetFrame?.isMainFrame == false {
            decisionHandler(.allow)
            return
        }
        decisionHandler(action.targetFrame != nil && site.allows(action.request.url) ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.isForMainFrame && !site.allows(response.response.url) ? .cancel : .allow)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        navigationGeneration += 1
        ready = false
        status = ""
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        ready = site.allows(webView.url)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        ready = false
        status = "पेज खुलेन। Home थिचेर फेरि खोल्नुहोस्।"
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        ready = false
        status = "पेज पूरा खुलेन। Home थिचेर फेरि खोल्नुहोस्।"
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        navigationGeneration += 1
        ready = false
        status = "ब्राउजर session रोकियो। Home बाट फेरि खोल्नुहोस्।"
    }

    func readMarksSummary() async {
        guard site == .iemis, ready, let url = web.url, site.allows(url) else { return }
        let generation = navigationGeneration
        status = "फाराम पढिँदैछ…"
        do {
            guard let source = Bundle.main.url(forResource: "read-summary", withExtension: "js") else {
                status = "Reader asset भेटिएन।"
                return
            }
            let body = try String(contentsOf: source, encoding: .utf8)
            let result = try await web.callAsyncJavaScript(body, arguments: [:], in: nil, in: .defaultClient)
            guard navigationGeneration == generation, ready, web.url == url else { return }
            guard let summary = result as? [String: Any], let rows = summary["rows"] as? Int,
                  let columns = summary["columns"] as? Int,
                  let year = summary["year"] as? String, let grade = summary["grade"] as? String else {
                status = "IEMIS मा Marks Entry खोली कक्षा र Term छानेर Load गर्नुहोस्।"
                return
            }
            status = "\(year) · कक्षा \(grade) · \(rows) विद्यार्थी · \(columns) अङ्क स्तम्भ"
        } catch {
            guard navigationGeneration == generation, ready, web.url == url else { return }
            status = "अङ्क फाराम प्रमाणित भएन। विषय छानी Load गरेर फेरि Read थिच्नुहोस्।"
        }
    }
}

struct BrowserView: UIViewRepresentable {
    let web: WKWebView
    func makeUIView(context: Context) -> WKWebView { web }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

struct ImporterView: View {
    @StateObject private var iemis = SiteBrowser(site: .iemis)
    @StateObject private var smss = SiteBrowser(site: .smss)
    @State private var selected = Site.iemis

    private var current: SiteBrowser { selected == .iemis ? iemis : smss }

    var body: some View {
        VStack(spacing: 8) {
            Picker("Portal", selection: $selected) {
                ForEach(Site.allCases) { site in Text(site.rawValue).tag(site) }
            }.pickerStyle(.segmented)
            HStack {
                Button("Home") { current.web.load(URLRequest(url: selected.home)) }
                Spacer()
                if selected == .iemis {
                    Button("Read Marks Form") { Task { await iemis.readMarksSummary() } }
                        .disabled(!iemis.ready)
                }
            }
            if !current.status.isEmpty {
                Text(current.status).font(.footnote).frame(maxWidth: .infinity, alignment: .leading)
            }
            ZStack {
                BrowserView(web: iemis.web).opacity(selected == .iemis ? 1 : 0)
                    .allowsHitTesting(selected == .iemis).accessibilityHidden(selected != .iemis)
                BrowserView(web: smss.web).opacity(selected == .smss ? 1 : 0)
                    .allowsHitTesting(selected == .smss).accessibilityHidden(selected != .smss)
            }
        }.padding(.horizontal, 8)
         .onAppear { iemis.openIfNeeded() }
         .onChange(of: selected) { _ in current.openIfNeeded() }
    }
}
