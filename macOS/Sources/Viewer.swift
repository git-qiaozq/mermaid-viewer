import AppKit
import WebKit

@MainActor
final class Viewer: NSObject, NSWindowDelegate, WKNavigationDelegate {
    unowned let owner: AppDelegate
    let window: NSWindow
    let web: WKWebView
    private(set) var fileURL: URL?
    private var original = "" {
        didSet {
            if original.utf8.contains(13) {
                normalizedOriginal = original.replacingOccurrences(of: "\r\n", with: "\n")
                    .replacingOccurrences(of: "\r", with: "\n")
            } else {
                normalizedOriginal = original
            }
        }
    }
    private var normalizedOriginal = ""
    private var content = ""
    private var modified: Date?
    private var suffix = "mmd"
    private var ready = false
    private var selection = ""
    var folder: URL?
    var isEmpty: Bool { fileURL == nil && content.isEmpty && folder == nil }

    init(owner: AppDelegate) {
        self.owner = owner
        let size = NSSize(width: 1280, height: 820)
        window = NSWindow(contentRect: NSRect(origin: .zero, size: size),
                          styleMask: [.titled, .resizable, .closable, .miniaturizable],
                          backing: .buffered, defer: false)
        let config = WKWebViewConfiguration()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        web = WKWebView(frame: .zero, configuration: config)
        super.init()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "viewer")
        web.navigationDelegate = self
        // Keep the toolbar and editor at their original size. Only the preview scales.
        web.allowsMagnification = false
        let pinch = NSMagnificationGestureRecognizer(target: self, action: #selector(magnifyPreview(_:)))
        pinch.delaysMagnificationEvents = true
        web.addGestureRecognizer(pinch)
        window.delegate = self
        window.isReleasedWhenClosed = false
        window.contentMinSize = NSSize(width: 960, height: 560)
        window.tabbingIdentifier = "MermaidViewer"
        window.tabbingMode = .automatic
        window.contentView = web
        window.title = "Mermaid Viewer"
        if !window.setFrameUsingName("Viewer") { window.center() }
        if let frame = owner.current?.window.frame {
            window.cascadeTopLeft(from: NSPoint(x: frame.minX + 22, y: frame.maxY - 22))
        }
        web.loadFileURL(Files.page, allowingReadAccessTo: Files.site)
    }

    @objc private func magnifyPreview(_ gesture: NSMagnificationGestureRecognizer) {
        let delta = gesture.magnification
        gesture.magnification = 0
        guard delta.isFinite, delta != 0, gesture.state != .cancelled else { return }
        let point = gesture.location(in: web)
        let y = web.isFlipped ? point.y : web.bounds.height - point.y
        send("magnify", ["x": point.x, "y": y, "delta": delta])
    }

    func windowWillClose(_ notification: Notification) {
        window.saveFrame(usingName: "Viewer")
        web.configuration.userContentController.removeScriptMessageHandler(forName: "viewer", contentWorld: .page)
        owner.documents.removeAll { $0 === self }
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool { mayReplace() }

    func mayReplace() -> Bool {
        guard window.isDocumentEdited else { return true }
        let alert = NSAlert()
        alert.messageText = "要保存对“\(window.title)”的更改吗？"
        alert.informativeText = "不保存将丢失最近的编辑。"
        alert.addButton(withTitle: "保存")
        alert.addButton(withTitle: "取消").keyEquivalent = "\u{1b}"
        alert.addButton(withTitle: "不保存")
        switch alert.runModal() {
        case .alertFirstButtonReturn: return save()
        case .alertThirdButtonReturn: return true
        default: return false
        }
    }

    func send(_ event: String, _ args: [String: Any] = [:]) {
        guard ready else { return }
        web.callAsyncJavaScript("return window.viewerMac.receive(event, payload)",
                                arguments: ["event": event, "payload": args], in: nil, in: .page) { result in
            if case .failure(let error) = result { NSLog("MermaidViewer: %@", error.localizedDescription) }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        ready = true
        if let folder { send("folder", ["name": folder.lastPathComponent]) }
        display()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        ready = false
        webView.loadFileURL(Files.page, allowingReadAccessTo: Files.site)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        if action.targetFrame?.isMainFrame == true, url?.isFileURL == true, url?.path == Files.page.path,
           (!ready || url?.fragment != nil) {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
        if action.navigationType == .linkActivated, let url, ["https", "http"].contains(url.scheme) {
            NSWorkspace.shared.open(url)
        }
    }

    private func display(extensionHint: String = "") {
        send("load", ["text": content, "path": selection, "ext": fileURL?.pathExtension.lowercased() ?? extensionHint,
                      "name": fileURL?.lastPathComponent ?? ""])
    }

    private func associate(_ url: URL?) {
        fileURL = url
        window.representedURL = url
        window.title = url?.lastPathComponent ?? "Mermaid Viewer"
        window.isDocumentEdited = false
        modified = try? url?.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate
        if let url {
            NSDocumentController.shared.noteNewRecentDocumentURL(url)
            owner.updateRecent()
        }
    }

    func load(_ text: String, url: URL? = nil, path: String = "", extensionHint: String = "") {
        original = text
        content = text
        selection = path
        associate(url)
        display(extensionHint: extensionHint)
    }

    func setType(_ type: String) {
        suffix = type == "markdown" ? "md" : type == "json" ? "json" : "mmd"
    }

    func edited(_ text: String, type: String) {
        content = text
        setType(type)
        window.isDocumentEdited = text != normalizedOriginal
    }

    func refreshIfNeeded() {
        guard ready, !window.isDocumentEdited, let url = fileURL,
              let date = try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate,
              date != modified, let text = try? Files.read(url) else { return }
        modified = date
        guard text != original else { return }
        original = text
        content = text
        display()
        send("notice", ["message": "文件已在外部更新"])
    }

    func save(asNew: Bool = false) -> Bool {
        var target = asNew ? nil : fileURL
        if target != nil, !window.isDocumentEdited { return true }
        if let url = target, (try? Files.read(url)) != original {
            let alert = NSAlert()
            alert.messageText = "磁盘上的文件已被修改或移走"
            alert.informativeText = "请另存当前编辑，以保留两个版本。"
            alert.addButton(withTitle: "另存为…")
            alert.addButton(withTitle: "取消")
            guard alert.runModal() == .alertFirstButtonReturn else { return false }
            target = nil
        }
        if target == nil {
            let panel = NSSavePanel()
            panel.nameFieldStringValue = fileURL?.lastPathComponent ?? "未命名.\(suffix)"
            panel.directoryURL = fileURL?.deletingLastPathComponent() ?? folder
            panel.canCreateDirectories = true
            guard panel.runModal() == .OK, let url = panel.url else { return false }
            target = url
        }
        guard let url = target else { return false }
        do {
            let text: String
            if !window.isDocumentEdited {
                text = original
            } else if original.contains("\r\n") {
                text = content.replacingOccurrences(of: "\n", with: "\r\n")
            } else {
                text = content
            }
            try text.write(to: url, atomically: true, encoding: .utf8)
            original = text
            if url != fileURL { selection = "" }
            associate(url)
            send("saved", ["name": url.lastPathComponent, "path": selection, "ext": url.pathExtension.lowercased()])
            return true
        } catch {
            NSApp.presentError(error)
            return false
        }
    }

    func chooseFolder() {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.prompt = "打开文件夹"
        if panel.runModal() == .OK, let url = panel.url { browse(url) }
    }

    func browse(_ url: URL) {
        folder = url.resolvingSymlinksInPath()
        selection = ""
        send("folder", ["name": url.lastPathComponent])
    }
}
