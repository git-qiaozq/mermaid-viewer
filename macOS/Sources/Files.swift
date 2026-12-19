import Foundation
import UniformTypeIdentifiers

enum Files {
    static let extensions = ["mmd", "mermaid", "md", "markdown", "json", "txt"]
    static let resources = Bundle.main.resourceURL!
    static let site = resources.appendingPathComponent("static", isDirectory: true)
    static let page = site.appendingPathComponent("index.html")

    static func read(_ url: URL) throws -> String {
        guard extensions.contains(url.pathExtension.lowercased()),
              try url.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile == true else {
            throw CocoaError(.fileReadUnsupportedScheme, userInfo: [NSLocalizedDescriptionKey: "请选择 Mermaid、Markdown、JSON 或 TXT 文件。"])
        }
        let data = try Data(contentsOf: url, options: .mappedIfSafe)
        guard let text = String(data: data, encoding: .utf8) else {
            throw CocoaError(.fileReadInapplicableStringEncoding, userInfo: [NSLocalizedDescriptionKey: "请使用 UTF-8 编码的文本文件。"])
        }
        return text
    }

    // The web view only knows relative paths. Resolve symlinks before testing containment.
    static func child(_ path: String, of folder: URL?) throws -> URL {
        guard let folder, !path.hasPrefix("/"), !path.contains("\0"),
              !path.split(separator: "/").contains("..") else { throw CocoaError(.fileReadNoPermission) }
        let root = folder.resolvingSymlinksInPath()
        if path.isEmpty { return root }
        let url = root.appendingPathComponent(path).standardizedFileURL.resolvingSymlinksInPath()
        guard url.pathComponents.starts(with: root.pathComponents) else { throw CocoaError(.fileReadNoPermission) }
        return url
    }

    static func entries(_ folder: URL) throws -> [[String: String]] {
        let keys: Set<URLResourceKey> = [.isDirectoryKey, .isRegularFileKey, .isSymbolicLinkKey, .isPackageKey]
        let urls = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: Array(keys),
                                                               options: .skipsHiddenFiles)
        return urls.compactMap { url in
            guard let info = try? url.resourceValues(forKeys: keys),
                  info.isSymbolicLink != true, info.isPackage != true else { return nil }
            if info.isDirectory == true { return ["name": url.lastPathComponent, "kind": "directory"] }
            guard info.isRegularFile == true, extensions.contains(url.pathExtension.lowercased()) else { return nil }
            return ["name": url.lastPathComponent, "kind": "file"]
        }
    }

    static func image(_ url: URL) throws -> String {
        guard let type = UTType(filenameExtension: url.pathExtension), type.conforms(to: .image),
              let mime = type.preferredMIMEType,
              try url.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile == true else {
            throw CocoaError(.fileReadNoPermission)
        }
        return "data:\(mime);base64," + (try Data(contentsOf: url)).base64EncodedString()
    }
}
