import UIKit
import Capacitor

/// Opens the official IEMIS page in the existing SMSS App. No DOM or
/// credential reads, no transfer, and no automatic Save in this prototype.
@objc(SmssIemisBrowserPlugin)
public class SmssIemisBrowserPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SmssIemisBrowserPlugin"
    public let jsName = "SmssIemisBrowser"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)
    ]
    @objc func open(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self, let bridge = self.bridge,
                  ConnectorBrowser.allowed(.portal, bridge.webView?.url),
                  let presenter = bridge.viewController,
                  presenter.presentedViewController == nil else {
                call.reject("Verified preview portal required")
                return
            }
            let page = IemisBrowserViewController()
            let nav = UINavigationController(rootViewController: page)
            nav.modalPresentationStyle = .fullScreen
            presenter.present(nav, animated: true) {
                call.resolve()
            }
        }
    }
}

@MainActor
private final class IemisBrowserViewController: UIViewController {
    private let browser = ConnectorBrowser(site: .iemis)
    override func viewDidLoad() {
        super.viewDidLoad()
        title = "Official IEMIS"
        view.backgroundColor = .systemBackground
        navigationItem.leftBarButtonItem = UIBarButtonItem(
            title: "SMSS Portal", style: .done, target: self, action: #selector(close))
        let notice = UILabel()
        notice.text = "Login manually • Automatic Fetch / Fill unavailable"
        notice.font = .preferredFont(forTextStyle: .footnote)
        notice.numberOfLines = 0
        notice.textAlignment = .center
        let stack = UIStackView(arrangedSubviews: [notice, browser.webView])
        stack.axis = .vertical
        stack.spacing = 8
        stack.translatesAutoresizingMaskIntoConstraints = false
        notice.setContentCompressionResistancePriority(.required, for: .vertical)
        view.addSubview(stack)
        let guide = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: guide.topAnchor, constant: 8),
            stack.leadingAnchor.constraint(equalTo: guide.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: guide.trailingAnchor),
            stack.bottomAnchor.constraint(equalTo: guide.bottomAnchor)
        ])
        browser.open()
    }
    @objc private func close() {
        browser.invalidate()
        browser.webView.stopLoading()
        dismiss(animated: true)
    }
}
