#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
output=build.noindex
mkdir -p "$output"
stage=$(mktemp -d "$output/stage.XXXXXX")
trap 'rm -r "$stage"' EXIT
app="$stage/MermaidViewer.app"
resources="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$resources"
plutil -lint macOS/Info.plist
cp macOS/Info.plist "$app/Contents/"
cp MermaidViewer.app/Contents/Resources/MermaidViewer.icns "$resources/"
cp -R static examples "$resources/"
cp macOS/native.js "$resources/static/js/"
# Keep the native bridge and the restricted page policy out of the browser version.
sed -e '/<head>/r macOS/head.html' static/index.html > "$resources/static/index.html"
xcrun swiftc -O -target arm64-apple-macosx13.0 macOS/Sources/*.swift -o "$app/Contents/MacOS/MermaidViewer"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --deep --strict "$app"
if [[ -e "$output/MermaidViewer.app" ]]; then
    mv "$output/MermaidViewer.app" "$stage/previous.app"
fi
mv "$app" "$output/"
echo "已构建 $PWD/$output/MermaidViewer.app"
