#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
./script/build.sh
dest=/Applications/MermaidViewer.app
stage=$(mktemp -d /Applications/.MermaidViewer.XXXXXX)
cleanup_install_stage() {
    # Preserve the original if installation was interrupted or rollback failed.
    if [[ -d "$stage/previous.app" ]]; then
        echo "已保留旧版，路径为 $stage/previous.app" >&2
    else
        rm -r "$stage"
    fi
}
trap cleanup_install_stage EXIT
if [[ -e "$dest" ]]; then
    [[ ! -L "$dest" && "$(plutil -extract CFBundleIdentifier raw "$dest/Contents/Info.plist")" == local.mermaid.viewer.mac ]] ||
        { echo "已保留同名应用，标识不匹配" >&2; exit 1; }
    if pgrep -f "^$dest/Contents/MacOS/MermaidViewer" >/dev/null; then
        echo "请先保存文档并退出 MermaidViewer" >&2
        exit 1
    fi
fi
ditto build.noindex/MermaidViewer.app "$stage/new.app"
codesign --verify --deep --strict "$stage/new.app"
if [[ -e "$dest" ]]; then
    backup=$(./script/backup.sh "$dest")
    echo "旧版已备份至 $backup"
    mv "$dest" "$stage/previous.app"
fi
if ! mv "$stage/new.app" "$dest" || ! codesign --verify --deep --strict "$dest"; then
    if [[ -e "$dest" ]]; then mv "$dest" "$stage/failed.app"; fi
    if [[ -d "$stage/previous.app" ]]; then mv "$stage/previous.app" "$dest"; fi
    exit 1
fi
if [[ -d "$stage/previous.app" ]]; then rm -r "$stage/previous.app"; fi
echo "已安装 $dest"
