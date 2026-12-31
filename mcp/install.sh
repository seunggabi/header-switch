#!/usr/bin/env bash
# Lets the browser start mcp/host.mjs for this extension (macOS, Chrome and Whale).
#   ./mcp/install.sh                  finds the extension that you loaded with "Load unpacked"
#   ./mcp/install.sh <extension-id>   for a store install; the popup shows the id under "AI control"
#   ./mcp/install.sh --remove
set -euo pipefail
name=com.seunggabi.header_switch
here=$(cd "$(dirname "$0")" && pwd)
home=${HEADER_SWITCH_HOME:-$HOME/.header-switch}
support="$HOME/Library/Application Support"
if [ -n "${NATIVE_HOSTS_DIR:-}" ]; then dirs=("$NATIVE_HOSTS_DIR"); else dirs=("$support/Google/Chrome/NativeMessagingHosts" "$support/Naver/Whale/NativeMessagingHosts"); fi

if [ "${1:-}" = --remove ]; then
  for dir in "${dirs[@]}"; do rm -f "$dir/$name.json"; done
  rm -f "$home/host"
  echo "Removed"
  exit 0
fi
node=$(command -v node) || { echo "Node.js is required" >&2; exit 1; }
if [ $# -eq 0 ]; then
  ids=$("$node" "$here/find-ids.mjs" "$support/Google/Chrome" "$support/Naver/Whale")
  [ -n "$ids" ] || { echo "Header Switch not found in Chrome or Whale. Load it first, or pass the id from the popup: mcp/install.sh <extension-id>" >&2; exit 1; }
  echo "Found $(echo $ids)"
else
  ids=$1
fi
for id in $ids; do
  [[ "$id" =~ ^[a-p]{32}$ ]] || { echo "usage: mcp/install.sh [<extension-id> | --remove]" >&2; exit 2; }
done

mkdir -p "$home"
chmod 700 "$home"
# The browser starts this without your shell's PATH, so the paths are fixed here
printf '#!/bin/sh\nexec %q %q\n' "$node" "$here/host.mjs" > "$home/host"
chmod 700 "$home/host"
for dir in "${dirs[@]}"; do
  [ -d "$(dirname "$dir")" ] || continue
  mkdir -p "$dir"
  origins=$(sed -n 's/.*"allowed_origins": *\[\(.*\)\].*/\1/p' "$dir/$name.json" 2>/dev/null || true)
  # Chrome and Whale can have different ids: keep the ones already allowed
  for id in $ids; do
    origin="\"chrome-extension://$id/\""
    case "$origins" in *"$origin"*) ;; '') origins=$origin ;; *) origins="$origins, $origin" ;; esac
  done
  printf '{ "name": "%s", "description": "Header Switch", "type": "stdio", "path": "%s",\n  "allowed_origins": [%s] }\n' "$name" "$home/host" "$origins" > "$dir/$name.json"
  echo "Registered in $dir"
done
echo
echo "Turn on AI control in the popup, then add the server to your AI client. For Claude Code:"
echo "  claude mcp add --scope user header-switch -- \"$node\" \"$here/server.mjs\""
