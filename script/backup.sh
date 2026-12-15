#!/bin/bash
set -euo pipefail

app=${1:?请指定待备份的应用路径}
[[ -d "$app" && ! -L "$app" ]]
plist="$app/Contents/Info.plist"
[[ "$(plutil -extract CFBundleIdentifier raw "$plist")" == local.mermaid.viewer.mac ]]
version=$(plutil -extract CFBundleShortVersionString raw "$plist")
[[ "$version" =~ ^[0-9]+(\.[0-9]+)*$ ]]
codesign --verify --deep --strict "$app"

backups="$HOME/Library/Application Support/MermaidViewer/Backups"
mkdir -p "$backups"
stage=$(mktemp -d "$backups/.archive.XXXXXX")
trap 'rm -r "$stage"' EXIT
archive="$backups/v$version-$(date +%Y%m%d-%H%M%S)-${stage##*.}.zip"
[[ ! -e "$archive" ]]

# Normalize the older .app.backup layout so extraction always yields a launchable app.
ditto "$app" "$stage/MermaidViewer.app"
ditto -c -k --sequesterRsrc --keepParent "$stage/MermaidViewer.app" "$stage/backup.zip"
ditto -x -k "$stage/backup.zip" "$stage/check"
codesign --verify --deep --strict "$stage/check/MermaidViewer.app"
diff -qr "$app" "$stage/check/MermaidViewer.app"
mv "$stage/backup.zip" "$archive"
echo "$archive"
