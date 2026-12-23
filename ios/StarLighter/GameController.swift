import AVFoundation
import UIKit
import WebKit

/// Hosts the bundled game, and gives it haptics and a durable save.
final class GameController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate {
    private static let saveKey = "starlighter.save"
    private var web: WKWebView!
    private let light = UIImpactFeedbackGenerator(style: .light)
    private let soft = UIImpactFeedbackGenerator(style: .soft)
    private let medium = UIImpactFeedbackGenerator(style: .medium)
    private let heavy = UIImpactFeedbackGenerator(style: .heavy)
    private let notice = UINotificationFeedbackGenerator()

    override var prefersHomeIndicatorAutoHidden: Bool { true }

    override func loadView() {
        // Ambient: respects the silent switch and mixes with the player's own music.
        try? AVAudioSession.sharedInstance().setCategory(.ambient)

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        // The handler goes through a weak proxy so the web view does not retain this controller.
        config.userContentController.add(WeakHandler(self), name: "starlighter")

        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.isOpaque = true
        web.backgroundColor = UIColor(red: 0.09, green: 0.38, blue: 0.43, alpha: 1)
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        UIApplication.shared.isIdleTimerDisabled = true
        load()
    }

    private func load() {
        let scripts = web.configuration.userContentController
        scripts.removeAllUserScripts()
        // Hand the saved game to the page before it starts. Base64 avoids any quoting problems.
        if let save = UserDefaults.standard.string(forKey: Self.saveKey) {
            let b64 = Data(save.utf8).base64EncodedString()
            scripts.addUserScript(WKUserScript(source: "window.STARLIGHTER_SAVE = atob('\(b64)');",
                                               injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        guard let url = Bundle.main.url(forResource: "game", withExtension: "html") else {
            assertionFailure("game.html is missing from the app bundle")
            return
        }
        web.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    }

    func pause() {
        guard isViewLoaded else { return }
        web.evaluateJavaScript("window.starlighterPause && window.starlighterPause()", completionHandler: nil)
    }

    /// iOS can end the web process under memory pressure; start the game again from the last save.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "save":
            if let data = body["data"] as? String { UserDefaults.standard.set(data, forKey: Self.saveKey) }
        case "haptic":
            switch body["kind"] as? String {
            case "soft": soft.impactOccurred(intensity: 0.5)
            case "light": light.impactOccurred()
            case "medium": medium.impactOccurred()
            case "heavy": heavy.impactOccurred()
            case "success": notice.notificationOccurred(.success)
            case "error": notice.notificationOccurred(.error)
            default: break
            }
        default: break
        }
    }
}

private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(controller, didReceive: message)
    }
}
