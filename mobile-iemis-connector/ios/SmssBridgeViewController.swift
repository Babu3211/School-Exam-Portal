import Capacitor
import UIKit

/// Use as the existing SMSS Capacitor bridge controller in the isolated
/// iOS preview target. The production application is not changed here.
@objc(SmssBridgeViewController)
public final class SmssBridgeViewController: CAPBridgeViewController {
    public override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(SmssIemisBrowserPlugin())
    }
}
