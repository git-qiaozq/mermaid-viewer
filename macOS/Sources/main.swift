import AppKit
import UniformTypeIdentifiers

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    var documents: [Viewer] = []
    private var timer: Timer?
    private var recentMenu = NSMenu(title: "最近打开")
    var current: Viewer? {
        documents.first { $0.window == NSApp.keyWindow }
            ?? documents.first { $0.window == NSApp.mainWindow }
            ?? documents.last { $0.window.isVisible }
            ?? documents.last
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        makeMenus()
        if documents.isEmpty { _ = create() }
        timer = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.current?.refreshIfNeeded() }
        }
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        for url in urls where url.isFileURL { open(url) }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag { (documents.first ?? create()).window.makeKeyAndOrderFront(nil) }
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        for viewer in documents where viewer.window.isDocumentEdited {
            viewer.window.makeKeyAndOrderFront(nil)
            if !viewer.mayReplace() { return .terminateCancel }
        }
        return .terminateNow
    }

    func create(tab: Bool = false) -> Viewer {
        let parent = current?.window
        let viewer = Viewer(owner: self)
        documents.append(viewer)
        if tab, let parent {
            parent.addTabbedWindow(viewer.window, ordered: .above)
        }
        viewer.window.makeKeyAndOrderFront(nil)
        return viewer
    }

    func open(_ url: URL) {
        let url = url.resolvingSymlinksInPath()
        if (try? url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true {
            (current ?? create()).browse(url)
            return
        }
        if let existing = documents.first(where: { $0.fileURL == url }) {
            existing.window.makeKeyAndOrderFront(nil)
            return
        }
        do {
            let text = try Files.read(url)
            let target: Viewer
            if let current, current.isEmpty { target = current }
            else { target = create(tab: true) }
            target.load(text, url: url)
        } catch { NSApp.presentError(error) }
    }

    func chooseFile() {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.allowedContentTypes = Files.extensions.compactMap { UTType(filenameExtension: $0) }
        if panel.runModal() == .OK { panel.urls.forEach(open) }
    }

    func updateRecent() {
        recentMenu.removeAllItems()
        for url in NSDocumentController.shared.recentDocumentURLs {
            let item = recentMenu.addItem(withTitle: url.lastPathComponent, action: #selector(openRecent), keyEquivalent: "")
            item.representedObject = url
            item.toolTip = url.path
            item.target = self
        }
        recentMenu.addItem(.separator())
        recentMenu.addItem(withTitle: "清除菜单", action: #selector(clearRecent), keyEquivalent: "").target = self
    }

    @objc private func openRecent(_ item: NSMenuItem) {
        if let url = item.representedObject as? URL { open(url) }
    }

    @objc private func clearRecent() {
        NSDocumentController.shared.clearRecentDocuments(nil)
        updateRecent()
    }

    @objc private func performCommand(_ item: NSMenuItem) {
        guard let command = item.representedObject as? String else { return }
        switch command {
        case "new": _ = create()
        case "tab": _ = create(tab: true)
        case "open": chooseFile()
        case "folder": current?.chooseFolder()
        case "save", "saveAs": _ = current?.save(asNew: command == "saveAs")
        default: current?.send("command", ["name": command])
        }
    }

    private func makeMenus() {
        let bar = NSMenu()
        NSApp.mainMenu = bar
        func menu(_ title: String) -> NSMenu {
            let menu = NSMenu(title: title)
            bar.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = menu
            return menu
        }
        func action(_ menu: NSMenu, _ title: String, _ key: String, _ selector: String,
                    _ modifiers: NSEvent.ModifierFlags = .command) {
            let item = menu.addItem(withTitle: title, action: NSSelectorFromString(selector), keyEquivalent: key)
            item.keyEquivalentModifierMask = modifiers
        }
        func command(_ menu: NSMenu, _ title: String, _ key: String, _ name: String,
                     _ modifiers: NSEvent.ModifierFlags = .command) {
            let item = menu.addItem(withTitle: title, action: #selector(performCommand), keyEquivalent: key)
            item.keyEquivalentModifierMask = modifiers
            item.target = self
            item.representedObject = name
        }
        let shift: NSEvent.ModifierFlags = [.command, .shift]
        let app = menu("MermaidViewer")
        action(app, "关于 MermaidViewer", "", "orderFrontStandardAboutPanel:")
        app.addItem(.separator())
        action(app, "隐藏 MermaidViewer", "h", "hide:")
        action(app, "隐藏其他应用", "h", "hideOtherApplications:", [.command, .option])
        app.addItem(.separator())
        action(app, "退出 MermaidViewer", "q", "terminate:")

        let file = menu("文件")
        command(file, "新建窗口", "n", "new")
        command(file, "新建标签页", "t", "tab")
        command(file, "打开…", "o", "open")
        command(file, "打开文件夹…", "o", "folder", shift)
        file.addItem(withTitle: "最近打开", action: nil, keyEquivalent: "").submenu = recentMenu
        updateRecent()
        file.addItem(.separator())
        command(file, "保存", "s", "save")
        command(file, "另存为…", "s", "saveAs", shift)
        file.addItem(.separator())
        command(file, "导出 SVG…", "e", "export-svg")
        command(file, "导出 PNG…", "e", "export-png", shift)
        command(file, "导出 Markdown…", "", "export-md")
        command(file, "导出 HTML…", "", "export-html")
        command(file, "导出 JSON…", "", "export-json")
        file.addItem(.separator())
        action(file, "关闭", "w", "performClose:")

        let edit = menu("编辑")
        action(edit, "撤销", "z", "undo:")
        action(edit, "重做", "z", "redo:", shift)
        edit.addItem(.separator())
        action(edit, "剪切", "x", "cut:")
        action(edit, "复制", "c", "copy:")
        action(edit, "粘贴", "v", "paste:")
        action(edit, "全选", "a", "selectAll:")
        command(edit, "复制图表", "c", "copy", shift)
        command(edit, "查找…", "f", "find")
        command(edit, "搜索 JSON 字段或值…", "f", "json-search", shift)

        let view = menu("显示")
        command(view, "显示或隐藏编辑器", "b", "fullscreen")
        command(view, "历史与收藏", "h", "history", shift)
        command(view, "放大", "=", "zoom-in")
        command(view, "缩小", "-", "zoom-out")
        command(view, "实际大小", "0", "zoom-reset")
        command(view, "切换主题", "", "theme")
        command(view, "跟随系统外观", "", "system")
        action(view, "切换全屏", "f", "toggleFullScreen:", [.command, .control])

        let window = menu("窗口")
        action(window, "最小化", "m", "performMiniaturize:")
        action(window, "缩放", "", "performZoom:")
        action(window, "上一标签页", "[", "selectPreviousTab:", shift)
        action(window, "下一标签页", "]", "selectNextTab:", shift)
        NSApp.windowsMenu = window
        command(menu("帮助"), "快捷键", "/", "help", shift)
    }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    let delegate = AppDelegate()
    app.setActivationPolicy(.regular)
    app.delegate = delegate
    withExtendedLifetime(delegate) { app.run() }
}
