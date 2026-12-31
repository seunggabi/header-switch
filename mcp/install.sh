#!/usr/bin/env bash
# Lets the browser start mcp/host.mjs for this extension (macOS, Chrome and Whale).
#   ./mcp/install.sh                       every browser where the extension is loaded with "Load unpacked"
#   ./mcp/install.sh chrome|whale          only that browser
#   ./mcp/install.sh chrome|whale <id>     for a store install; the popup shows the id under "AI control"
#   ./mcp/install.sh --remove [chrome|whale]
set -euo pipefail
name=com.seunggabi.header_switch
here=$(cd "$(dirname "$0")" && pwd)
home=${HEADER_SWITCH_HOME:-$HOME/.header-switch}
support=${BROWSER_DATA_DIR:-$HOME/Library/Application Support}
usage() { echo "usage: mcp/install.sh [chrome|whale [<extension-id>]] | --remove [chrome|whale]" >&2; exit 2; }

remove=
if [ "${1:-}" = --remove ]; then remove=1; shift; fi
case "${1:-}" in '') browsers="chrome whale" ;; chrome|whale) browsers=$1 ;; *) usage ;; esac
id=${2:-}
[ $# -le 2 ] && { [ -z "$id" ] || { [ -z "$remove" ] && [[ "$id" =~ ^[a-p]{32}$ ]]; }; } || usage

data_dir() { case "$1" in chrome) echo "$support/Google/Chrome" ;; whale) echo "$support/Naver/Whale" ;; esac; }
label() { case "$1" in chrome) echo Chrome ;; whale) echo Whale ;; esac; }

if [ -n "$remove" ]; then
  for browser in $browsers; do
    rm -f "$(data_dir "$browser")/NativeMessagingHosts/$name.json"
    echo "$(label "$browser"): removed"
  done
  [ $# -gt 0 ] || rm -f "$home/host"
  exit 0
fi

node=$(command -v node) || { echo "Node.js is required" >&2; exit 1; }
mkdir -p "$home"
chmod 700 "$home"
# The browser starts this without your shell's PATH, so the paths are fixed here
printf '#!/bin/sh\nexec %q %q\n' "$node" "$here/host.mjs" > "$home/host"
chmod 700 "$home/host"

done=
for browser in $browsers; do
  data=$(data_dir "$browser")
  [ -d "$data" ] || { echo "$(label "$browser"): not installed"; continue; }
  ids=${id:-$("$node" "$here/find-ids.mjs" "$data")}
  [ -n "$ids" ] || { echo "$(label "$browser"): Header Switch not found, skipped"; continue; }
  file="$data/NativeMessagingHosts/$name.json"
  mkdir -p "$(dirname "$file")"
  # A store copy and an unpacked copy have different ids: keep the ones already allowed
  origins=$(sed -n 's/.*"allowed_origins": *\[\(.*\)\].*/\1/p' "$file" 2>/dev/null || true)
  for each in $ids; do
    origin="\"chrome-extension://$each/\""
    case "$origins" in *"$origin"*) ;; '') origins=$origin ;; *) origins="$origins, $origin" ;; esac
  done
  printf '{ "name": "%s", "description": "Header Switch", "type": "stdio", "path": "%s",\n  "allowed_origins": [%s] }\n' "$name" "$home/host" "$origins" > "$file"
  echo "$(label "$browser"): registered" $ids
  done=1
done
[ -n "$done" ] || { echo "Load the extension first, or name the browser and the id from the popup: mcp/install.sh whale <extension-id>" >&2; exit 1; }
echo
echo "Turn on AI control in the popup, then add the server to your AI client. For Claude Code:"
echo "  claude mcp add --scope user header-switch -- \"$node\" \"$here/server.mjs\""
