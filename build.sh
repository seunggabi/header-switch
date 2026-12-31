#!/usr/bin/env bash
# Checks the extension and writes dist/header-switch-<version>.zip for the Chrome Web Store.
#   ./build.sh           check + zip
#   ./build.sh release   also tag v<version> and create a GitHub release with the zip
set -euo pipefail
cd "$(dirname "$0")"

version=$(node -p 'JSON.parse(require("fs").readFileSync("manifest.json", "utf8")).version')
node --test

files=(manifest.json background.js ai.js rules.js share.js popup.html popup.css popup.js icons)
# Every file that the code loads must be in the list
node -e '
  const fs = require("fs");
  const listed = process.argv.slice(1);
  const m = JSON.parse(fs.readFileSync("manifest.json", "utf8"));
  const text = listed.filter((f) => /\.(js|html)$/.test(f)).map((f) => fs.readFileSync(f, "utf8")).join("\n");
  const used = [
    m.background.service_worker, m.action.default_popup, ...Object.values(m.icons), ...Object.values(m.action.default_icon),
    ...[...text.matchAll(/(?:from |import\(|src=|href=)["\x27](?:\.\/)?([\w./-]+\.(?:js|css))["\x27]/g)].map((x) => x[1]),
  ];
  const bad = used.filter((f) => !fs.existsSync(f) || !listed.some((l) => f === l || f.startsWith(l + "/")));
  if (bad.length) { console.error("not in the package: " + bad.join(", ")); process.exit(1); }
' "${files[@]}"

mkdir -p dist
zip="dist/header-switch-$version.zip"
rm -f "$zip"
zip -q -r -X "$zip" "${files[@]}" -x '*.DS_Store'
echo "built $zip"

if [ "${1:-}" = release ]; then
  gh release create "v$version" "$zip" --title "v$version" --generate-notes --target "$(git rev-parse HEAD)"
fi
