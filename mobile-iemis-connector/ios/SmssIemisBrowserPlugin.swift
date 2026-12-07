import UIKit
import Capacitor

/// Opens the official IEMIS page in the existing SMSS App. No DOM or
/// credential reads, no transfer, and no automatic Save in this prototype.
@objc(SmssIemisBrowserPlugin)
public class SmssIemisBrowserPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SmssIemisBrowserPlugin"
    public let jsName = "SmssIemisBrowser"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "capture", returnType: CAPPluginReturnPromise)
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
    @objc func capture(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self, let bridge=self.bridge,
                  ConnectorBrowser.allowed(.portal,bridge.webView?.url),
                  let presenter=bridge.viewController,presenter.presentedViewController == nil,
                  let school=call.getString("schoolCode"),
                  school.range(of:"^[0-9]{5,20}$",options:.regularExpression) != nil,
                  call.getString("year") == "2083" else{
                call.reject("Verified preview school required");return
            }
            let page=IemisBrowserViewController()
            page.reviewSchool=school
            page.reviewCompletion={ [weak self] grid in
                guard let self,ConnectorBrowser.allowed(.portal,self.bridge?.webView?.url),
                      let grid,let scope=grid["context"] as? [String:Any],
                      scope["schoolCode"] as? String == school else{
                    call.reject("Review cancelled or portal changed");return
                }
                call.resolve(["grid":grid,"snapshotOnly":true])
            }
            let nav=UINavigationController(rootViewController:page)
            nav.modalPresentationStyle = .fullScreen
            presenter.present(nav,animated:true)
        }
    }
}

@MainActor
private final class IemisBrowserViewController: UIViewController {
    private let browser = ConnectorBrowser(site: .iemis)
    var reviewSchool:String?
    var reviewCompletion:(([String:Any]?)->Void)?
    private let notice=UILabel()
    private let prepare=UIButton(type:.system)
    private let review=UIButton(type:.system)
    private var inactiveObserver:NSObjectProtocol?
    override func viewDidLoad() {
        super.viewDidLoad()
        title = "Official IEMIS"
        view.backgroundColor = .systemBackground
        navigationItem.leftBarButtonItem = UIBarButtonItem(
            title: "SMSS Portal", style: .done, target: self, action: #selector(close))
        notice.text = "Login manually • Automatic Fetch / Fill unavailable"
        notice.font = .preferredFont(forTextStyle: .footnote)
        notice.numberOfLines = 0
        notice.textAlignment = .center
        var views:[UIView]=[notice]
        if reviewSchool != nil {
            notice.text="Read-only review pilot: Login, open Marks, Prepare, then press IEMIS Load."
            prepare.setTitle("Prepare Read",for:.normal)
            review.setTitle("Review Loaded Marks",for:.normal)
            review.isEnabled=false
            prepare.addTarget(self,action:#selector(prepareRead),for:.touchUpInside)
            review.addTarget(self,action:#selector(reviewMarks),for:.touchUpInside)
            prepare.heightAnchor.constraint(greaterThanOrEqualToConstant:44).isActive=true
            review.heightAnchor.constraint(greaterThanOrEqualToConstant:44).isActive=true
            views.append(contentsOf:[prepare,review])
        }
        views.append(browser.webView)
        let stack = UIStackView(arrangedSubviews:views)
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
        inactiveObserver=NotificationCenter.default.addObserver(forName:UIApplication.willResignActiveNotification,object:nil,queue:.main){[weak self] _ in
            Task { @MainActor in
                guard let self else{return}
                self.browser.invalidate()
                self.review.isEnabled=false
                self.notice.text="Session interrupted. Return to SMSS and reopen IEMIS."
            }
        }
    }
    @objc private func prepareRead(){
        prepare.isEnabled=false;review.isEnabled=false
        browser.armMarkObserver{[weak self] error in
            guard let self else{return}
            self.prepare.isEnabled=true;self.review.isEnabled=error==nil
            self.notice.text=error ?? "Press Load on the official form, then Review Loaded Marks."
        }
    }
    @objc private func reviewMarks(){
        guard let school=reviewSchool else{return}
        prepare.isEnabled=false;review.isEnabled=false
        browser.captureObservedMarks(school){[weak self] grid,error in
            guard let self else{return}
            guard let grid,error==nil else{self.prepare.isEnabled=true;self.notice.text=error;return}
            self.finish(grid)
        }
    }
    private func finish(_ grid:[String:Any]?){
        if let token=inactiveObserver{NotificationCenter.default.removeObserver(token);inactiveObserver=nil}
        browser.invalidate()
        browser.webView.stopLoading()
        let callback=reviewCompletion;reviewCompletion=nil
        dismiss(animated:true){callback?(grid)}
    }
    @objc private func close(){finish(nil)}
}
