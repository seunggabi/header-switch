# Chrome Web Store listing

Text for the developer dashboard. Package: `dist/header-switch-<version>.zip` (`./build.sh`).
Screenshots (1280x800): `docs/store-1.png`, `docs/store-2.png`, `docs/store-3.png`. Small promo tile (440x280): `docs/store-tile.png`. Icon (128x128): `icons/on-128.png`.

Chrome Web Store ID: `hejchfdffjeoidmpchobidgncjbkljdp` · https://chromewebstore.google.com/detail/hejchfdffjeoidmpchobidgncjbkljdp

Whale Store ID: `pnopmcbfpkhopghebafljpeklfjglfpf` · https://store.whale.naver.com/detail/pnopmcbfpkhopghebafljpeklfjglfpf (category 생산성, keywords: header, http header, request header, developer tools)

## Store listing

- **Name:** Header Switch
- **Summary:** taken from `description` in `manifest.json`
- **Category:** Developer Tools
- **Language:** English

**Description**

Set HTTP request headers only on the domains you add.

Switch between test accounts, environments and debug flags without editing code. Headers never go to a site you did not add.

- Key, value and comment for each header
- Groups with their own color, and an on/off switch for each group and each header
- Send a group to every domain, or only to the ones you choose
- Duplicate keys: the top one wins, and headers that are not sent are marked in red with the reason
- One click or a keyboard shortcut turns everything off
- Share settings by copy and paste. Values are left out unless you include them
- Filter, collapse, reorder, accent color, font size, light and dark mode
- Optional: let AI tools on your computer switch groups through a local MCP server. Off by default, needs a separate install

No access to other sites, no analytics, no account. Settings stay in your browser.

Source: https://github.com/seunggabi/header-switch

## Privacy practices

- **Single purpose:** Set HTTP request headers on the domains the user adds.
- **storage justification:** Saves the user's headers, groups, domains and display settings in the browser.
- **declarativeNetRequestWithHostAccess justification:** Adds the user's headers to requests to the domains the user has added. This is the core function.
- **nativeMessaging justification:** Optional and requested only when the user turns on "AI control (MCP)". Connects to a local program, installed separately by the user, so that AI tools on the same computer can list groups and turn them on or off.
- **Host permission justification:** `localhost` and `127.0.0.1` are included because developers use the extension on local servers. `https://*/*` is optional: the extension asks only for the single domain that the user types, when the user adds it, and never for all sites.
- **Remote code:** No.
- **Data usage:** Check "Authentication information": the user can enter tokens as header values. They are stored in the browser and sent only to the domains the user adds, never to the developer. Certify all three statements.
- **Privacy policy URL:** https://github.com/seunggabi/header-switch/blob/main/PRIVACY.md
