import AppKit
import WebKit

extension Viewer: WKScriptMessageHandlerWithReply {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.webView === web, message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.path == Files.page.path,
              let request = message.body as? [String: String], let action = request["action"] else {
            replyHandler(nil, "无法识别请求")
            return
        }
        do {
            let path = request["path"] ?? ""
            switch action {
            case "type": setType(request["type"] ?? "")
            case "edited":
                if let text = request["text"] { edited(text, type: request["type"] ?? "") }
            case "open": owner.chooseFile()
            case "folder": chooseFolder()
            case "list":
                let directory = try Files.child(path, of: folder)
                replyHandler(try Files.entries(directory), nil)
                return
            case "select":
                let url = try Files.child(path, of: folder)
                // Selecting the current document must never replace an unsaved edit.
                if url == fileURL {
                    refreshIfNeeded()
                } else if mayReplace() {
                    // The save dialog can change the destination file before returning.
                    load(try Files.read(url), url: url, path: path)
                }
            case "image":
                let url = try Files.child(path, of: fileURL?.deletingLastPathComponent())
                replyHandler(try Files.image(url), nil)
                return
            case "example":
                let url = try Files.child(path, of: Files.resources.appendingPathComponent("examples"))
                let text = try Files.read(url)
                if mayReplace() { load(text, extensionHint: url.pathExtension.lowercased()) }
            case "replace":
                if let text = request["text"], mayReplace() { load(text, extensionHint: request["ext"] ?? "") }
            case "copyText":
                guard let text = request["text"] else { throw CocoaError(.fileReadCorruptFile) }
                NSPasteboard.general.clearContents()
                guard NSPasteboard.general.setString(text, forType: .string) else { throw CocoaError(.fileWriteUnknown) }
            case "export", "copy":
                guard let encoded = request["data"], let data = Data(base64Encoded: encoded) else {
                    throw CocoaError(.fileReadCorruptFile)
                }
                if action == "copy" {
                    guard NSImage(data: data) != nil else { throw CocoaError(.fileReadCorruptFile) }
                    NSPasteboard.general.clearContents()
                    guard NSPasteboard.general.setData(data, forType: .png) else { throw CocoaError(.fileWriteUnknown) }
                } else {
                    let panel = NSSavePanel()
                    panel.nameFieldStringValue = (path as NSString).lastPathComponent
                    panel.canCreateDirectories = true
                    guard panel.runModal() == .OK, let url = panel.url else {
                        replyHandler(false, nil)
                        return
                    }
                    try data.write(to: url, options: .atomic)
                }
            case "quit":
                DispatchQueue.main.async { NSApp.terminate(nil) }
            default: throw CocoaError(.featureUnsupported)
            }
            replyHandler(true, nil)
        } catch {
            replyHandler(nil, error.localizedDescription)
        }
    }
}
