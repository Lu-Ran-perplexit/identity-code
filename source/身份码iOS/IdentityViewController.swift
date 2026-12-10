import UIKit
import WebKit

private enum Merchant: String, CaseIterable {
    case cainiao, taobao, pinduoduo

    var label: String {
        switch self {
        case .cainiao: return "菜鸟"
        case .taobao: return "淘宝"
        case .pinduoduo: return "拼多多"
        }
    }

    var address: String {
        switch self {
        case .cainiao:
            return "cainiao://router/station_code"
        case .taobao:
            return "taobao://m.taobao.com/tbopen/index.html?h5Url="
                + "https%3A%2F%2Fpages-fast.m.taobao.com%2Fwow%2Fz%2Funiapp%2F1011717"
                + "%2Flast-mile-fe%2Fend-collect-platform%2Fidentity-code"
        case .pinduoduo:
            return "pinduoduo://com.xunmeng.pinduoduo/mdkd/package?tab=ID_CODE&entry_source=11"
        }
    }
}

@MainActor
private final class ScriptBridge: NSObject, WKScriptMessageHandler {
    weak var owner: IdentityViewController?

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        owner?.receive(message)
    }
}

final class IdentityViewController: UIViewController, WKNavigationDelegate {
    private static let layoutKey = "identity-code.motion.appearance.v1"
    private static let bridgeName = "identityCode"
    private let page = Bundle.main.url(forResource: "身份码-动效预览", withExtension: "html")
    private var webView: WKWebView!
    private var pageLoadStarted = false
    private var active = false
    private var lastLaunch = Date.distantPast

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }

    override func loadView() {
        let configuration = WKWebViewConfiguration()
        let content = configuration.userContentController
        let bridge = ScriptBridge()
        bridge.owner = self
        content.add(bridge, name: Self.bridgeName)

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.overrideUserInterfaceStyle = .light
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 246 / 255, green: 236 / 255, blue: 223 / 255, alpha: 1)
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        self.webView = webView
        view = webView
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        loadPage()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if !pageLoadStarted && presentedViewController == nil { showLoadError() }
    }

    func setActive(_ active: Bool) {
        self.active = active
        guard isViewLoaded else { return }
        let method = active ? "resume" : "pause"
        webView.evaluateJavaScript("if (window.identityHost) identityHost.\(method)()", completionHandler: nil)
    }

    fileprivate func receive(_ message: WKScriptMessage) {
        guard message.name == Self.bridgeName, message.frameInfo.isMainFrame,
              isPage(message.frameInfo.request.url),
              let data = message.body as? [String: String],
              let action = data["action"], let value = data["value"] else { return }

        switch action {
        case "open":
            openDestination(value)
        case "save":
            if value.utf8.count <= 512 {
                UserDefaults.standard.set(value, forKey: Self.layoutKey)
            }
        default:
            break
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if isPage(navigationAction.request.url) {
            decisionHandler(.allow)
            return
        }

        decisionHandler(.cancel)
        if navigationAction.navigationType == .linkActivated, navigationAction.sourceFrame.isMainFrame,
           isPage(navigationAction.sourceFrame.request.url), let url = navigationAction.request.url {
            openDestination(url.absoluteString)
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loadPage()
    }

    private func openDestination(_ address: String) {
        guard active, presentedViewController == nil,
              let merchant = Merchant.allCases.first(where: { $0.address == address }),
              let url = URL(string: address) else { return }
        let now = Date()
        guard abs(now.timeIntervalSince(lastLaunch)) >= 0.6 else { return }
        lastLaunch = now

        UIApplication.shared.open(url) { [weak self] opened in
            if !opened { self?.offerFallback(for: merchant) }
        }
    }

    private func offerFallback(for merchant: Merchant) {
        guard active, presentedViewController == nil else { return }
        guard let home = URL(string: merchant.rawValue + "://"), UIApplication.shared.canOpenURL(home) else {
            feedback("请先安装" + merchant.label)
            return
        }

        webView.evaluateJavaScript("if (typeof motionApp !== 'undefined' && motionApp) motionApp.hideFeedback()",
                                   completionHandler: nil)
        let alert = UIAlertController(title: merchant.label + "身份码",
                                      message: "此版本的直达入口无法打开，可以进入\(merchant.label)查找身份码。",
                                      preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "取消", style: .cancel))
        alert.addAction(UIAlertAction(title: "打开" + merchant.label, style: .default) { [weak self] _ in
            UIApplication.shared.open(home) { opened in
                if !opened { self?.feedback("当前无法打开" + merchant.label) }
            }
        })
        present(alert, animated: true)
    }

    private func feedback(_ message: String) {
        guard let json = try? JSONEncoder().encode(message) else { return }
        let literal = String(decoding: json, as: UTF8.self)
        webView.evaluateJavaScript("if (typeof motionApp !== 'undefined' && motionApp) motionApp.tell(\(literal), 3)",
                                   completionHandler: nil)
    }

    private func loadPage() {
        guard let page, let lettering = bundledText("lettering", extension: "json"),
              let sharedHooks = bundledText("android", extension: "js"),
              let launch = bundledText("launch", extension: "js") else { return }
        let content = webView.configuration.userContentController
        content.removeAllUserScripts()
        content.addUserScript(WKUserScript(source: storageScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // The Android adapter is browser JavaScript. Reuse its exact lettering and lifecycle hooks.
        let source = "const referenceLettering = " + lettering + "\n;\n" + sharedHooks + "\n" + launch
        content.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        pageLoadStarted = true
        webView.loadFileURL(page, allowingReadAccessTo: page)
    }

    private func isPage(_ url: URL?) -> Bool {
        guard let page, let url, url.isFileURL else { return false }
        return url.standardizedFileURL == page.standardizedFileURL
    }

    private func bundledText(_ name: String, extension ext: String) -> String? {
        guard let url = Bundle.main.url(forResource: name, withExtension: ext) else { return nil }
        return try? String(contentsOf: url, encoding: .utf8)
    }

    private func storageScript() -> String {
        let saved = UserDefaults.standard.string(forKey: Self.layoutKey)
        let json = (try? JSONEncoder().encode(saved)) ?? Data("null".utf8)
        let literal = String(decoding: json, as: UTF8.self)
        // The page keeps using its existing storage API. Persist the layout across app updates,
        // including when iOS installs the new bundle at a different file URL.
        return """
        (() => {
          const key = '\(Self.layoutKey)';
          let layout = \(literal);
          Object.defineProperty(window, 'localStorage', {
            configurable: true,
            value: {
              getItem(name) {
                return name === key ? layout : null;
              },
              setItem(name, value) {
                if (name !== key || layout === value) return;
                layout = value;
                window.webkit.messageHandlers.\(Self.bridgeName).postMessage({action:'save', value});
              }
            }
          });
        })();
        """
    }

    private func showLoadError() {
        let alert = UIAlertController(title: "无法加载身份码", message: "请重新安装此应用后再试。", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "知道了", style: .default))
        present(alert, animated: true)
    }
}
