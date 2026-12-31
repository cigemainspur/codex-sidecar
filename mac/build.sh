#!/bin/zsh
set -eu
cd "${0:A:h:h}"
bundle="$PWD/Codex Sidecar.app/Contents"
mkdir -p "$bundle/MacOS" .teamdesk-build
cat > "$bundle/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Codex Sidecar</string>
<key>CFBundleIdentifier</key><string>local.teamdesk.native</string>
<key>CFBundleName</key><string>Codex Sidecar</string>
<key>CFBundleDisplayName</key><string>Codex Sidecar</string>
<key>CFBundleVersion</key><string>2</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSUIElement</key><true/>
</dict></plist>
PLIST
swiftc mac/Language.swift mac/Types.swift -parse-as-library -module-cache-path .teamdesk-build/modules mac/CodexSidecar.swift -o "$bundle/MacOS/Codex Sidecar"
mkdir -p "$bundle/Resources"
cp locales/en.json "$bundle/Resources/en.json"
codesign --force --sign - "$PWD/Codex Sidecar.app"
