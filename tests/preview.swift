// Run from the repository root: ./script/build.sh && swift tests/preview.swift
import AppKit
import WebKit

@MainActor
final class PreviewTests: NSObject, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    private let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath, isDirectory: true)
    private var web: WKWebView!
    private var native = false

    func start(native: Bool) {
        self.native = native
        let directory = native ? "build.noindex/MermaidViewer.app/Contents/Resources/static" : "static"
        let site = root.appendingPathComponent(directory, isDirectory: true)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        if native {
            config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "viewer")
        }
        let seed = """
            const item = { id: 1, content: '# First', type: 'markdown', timestamp: 1, preview: 'First' };
            localStorage.setItem('mermaid-viewer-favorites', JSON.stringify([item]));
            localStorage.setItem('mermaid-viewer-history', JSON.stringify([item, {...item, id: 2, content: '# Second'}]));
            """
        config.userContentController.addUserScript(WKUserScript(source: seed, injectionTime: .atDocumentStart,
                                                                forMainFrameOnly: true))
        web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1280, height: 800), configuration: config)
        web.navigationDelegate = self
        web.loadFileURL(site.appendingPathComponent("index.html"), allowingReadAccessTo: site)
    }

    // Never send test documents to the real app or the system clipboard.
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        replyHandler(true, nil)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        let tests = try! String(contentsOf: root.appendingPathComponent("tests/preview.js"), encoding: .utf8)
        webView.callAsyncJavaScript(tests + "\nreturn await runTests(native)", arguments: ["native": native],
                                    in: nil, in: .page) { result in
            switch result {
            case .success(let message):
                print(self.native ? "Mac" : "Web", message)
                if self.native { exit(0) }
                self.start(native: true)
            case .failure(let error):
                print("FAIL", error)
                exit(1)
            }
        }
    }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    app.setActivationPolicy(.prohibited)
    let tests = PreviewTests()
    tests.start(native: false)
    DispatchQueue.main.asyncAfter(deadline: .now() + 90) { fatalError("Preview tests timed out") }
    withExtendedLifetime(tests) { app.run() }
}
