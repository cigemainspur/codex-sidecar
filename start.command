#!/bin/zsh
set -eu
cd "${0:A:h}"
app="$PWD/Codex Sidecar.app"
binary="$app/Contents/MacOS/Codex Sidecar"
if [[ ! -x "$binary" || locales/en.json -nt "$binary" || mac/Language.swift -nt "$binary" || mac/Types.swift -nt "$binary" || mac/CodexSidecar.swift -nt "$binary" || mac/build.sh -nt "$binary" ]]; then
  zsh mac/build.sh
fi
open "$app"
