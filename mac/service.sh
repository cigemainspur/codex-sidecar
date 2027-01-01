#!/bin/zsh
set -eu
cd "${0:A:h:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS:$PATH"
export PORT=4328
unset CODEX_SIDECAR_DATA_DIR TEAMDESK_DATA_DIR
if curl -fsS --max-time 1 http://127.0.0.1:4328/health >/dev/null 2>&1; then exit; fi
if [[ -e projects.json.lock ]]; then
 old=$(cat projects.json.lock)
 if [[ "$old" == <-> ]] && ! kill -0 "$old" 2>/dev/null; then mv projects.json.lock "projects.json.lock.stale.$old"; fi
fi
exec node server.mjs
