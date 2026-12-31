#!/usr/bin/env bash
# Downloads or updates Header Switch, copies its path and opens the extensions page (macOS).
#   ./install.sh [chrome|whale]   default: every one that is installed
# Browsers do not let a script load an extension, so the last clicks are yours, once per browser.
set -euo pipefail

case "${1:-}" in ''|chrome|whale) ;; *) echo "usage: install.sh [chrome|whale]" >&2; exit 2 ;; esac
[ "$(uname)" = Darwin ] || { echo "macOS only. See Install in the README." >&2; exit 1; }

here=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "$here/manifest.json" ]; then dir=$here; else dir=${HEADER_SWITCH_DIR:-$HOME/header-switch}; fi

if [ -d "$dir/.git" ]; then
  git -C "$dir" pull --ff-only --quiet || echo "Could not update, using the copy in $dir" >&2
else
  git clone --quiet https://github.com/seunggabi/header-switch.git "$dir"
fi
printf %s "$dir" | pbcopy

opened=
open_in() {
  [ -z "$1" ] || [ "$1" = "$2" ] || return 0
  if open -a "$3" "$2://extensions" 2>/dev/null; then opened="$opened $3"; fi
}
open_in "${1:-}" chrome "Google Chrome"
open_in "${1:-}" whale "Whale"
[ -n "$opened" ] || { echo "Chrome or Whale not found" >&2; exit 1; }

cat <<T
Header Switch $(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$dir/manifest.json") is in $dir (path copied)
Opened:$opened

First time: Developer mode on > Load unpacked > Cmd+Shift+G > Cmd+V > Enter > Select
Update:     press the reload icon on the Header Switch card, or restart the browser
T
