# Header Switch

[![GitHub Stars](https://img.shields.io/github/stars/seunggabi/header-switch?style=social)](https://github.com/seunggabi/header-switch/stargazers)
[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/seunggabi)
[![Privacy](https://img.shields.io/badge/Privacy-no%20data%20collected-2ea44f)](PRIVACY.md)

Chrome extension that sets HTTP request headers **only on the domains you add**.

![Turning groups on and off, and a duplicate key marked in red](docs/demo.gif)

- Key, value and comment for each header
- Groups with their own color, and an on/off switch for each group and each header
- Turn a single domain off, or send a group only to the domains you choose
- Click the logo to turn everything off. The toolbar badge shows the number of active headers, or `OFF`
- Collapsible groups; the main switch and domains stay in view while the list scrolls
- Drag `⠿`, or focus it and press `↑` `↓`, to reorder groups and headers. For duplicate keys the top one wins, and headers that are not sent because of it are struck through with a red border and the reason (dashed when only some domains are affected)
- Filter by text, show only groups that are on, or list recently edited groups first. This changes the view, not the priority
- Share settings with others by copy and paste
- Accent color (also on the toolbar icon), font and text size, light and dark mode
- No access to other sites: a domain is added through Chrome's own permission prompt
- No analytics, no network requests of its own, no dependencies, no build step

## Install

Needs Chrome 123 or later.

On macOS, for Chrome and Whale:

```bash
curl -fsSL https://raw.githubusercontent.com/seunggabi/header-switch/main/install.sh | bash
```

It downloads the extension to `~/header-switch`, copies the path and opens the extensions page. Browsers do not let a script load an extension, so finish with **Developer mode** → **Load unpacked** → `⌘⇧G` → `⌘V`. Run it again to update.

By hand, on any system:

```bash
git clone https://github.com/seunggabi/header-switch.git
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the cloned folder.

## Use

1. Type a domain, or several separated by commas, and click **+ Domain**, then allow it in the Chrome prompt.
2. Click **+ Group** and fill in the headers. Changes are saved and applied as you type.

`localhost` and `127.0.0.1` are in the list from the start.

| Shortcut | Action |
|---|---|
| `Alt+Shift+H` | Open the popup |
| `Alt+Shift+O` | Turn all headers on or off |

On macOS `Alt` is `⌥ Option`. Change them at `chrome://extensions/shortcuts`.

## Share settings

![Copying settings without values and importing them](docs/share.gif)

- **Share settings** → **Copy settings** copies your groups and domains as text. Header values are left out unless you turn on **Include values**, because they may contain tokens. Comments are always included.
- The other person pastes the text and clicks **Import**. Groups are added below the existing ones. Chrome asks before any new domain is added. Imported groups and new domains both start switched off: turning a domain on also sends it every group set to **All domains**.

### Keep settings in a team repository

Commit the copied settings **without values**, and write where each secret lives in the comment. The comment is kept when a value is filled in or the settings are copied again, and it is never sent.

`headers.json`:

```json
{
  "format": "header-switch/1",
  "domains": ["dev.example.com", "example.com"],
  "groups": [
    {
      "name": "my-app dev",
      "color": "#2e7d32",
      "domains": ["dev.example.com"],
      "headers": [
        { "on": true, "key": "x-api-token", "value": "", "comment": "secret: dev/my-app/credentials#api.token" },
        { "on": true, "key": "x-debug", "value": "1", "comment": "not a secret, so the value is here" }
      ]
    },
    {
      "name": "my-app prd",
      "color": "#c62828",
      "domains": ["example.com"],
      "headers": [
        { "on": true, "key": "x-api-token", "value": "", "comment": "secret: prd/my-app/credentials#api.token" }
      ]
    }
  ]
}
```

1. Each person copies the file (`pbcopy < headers.json`), then pastes it under **Share settings** and clicks **Import**.
2. Each person fills in the secrets with their own access. Copy one, then paste it into the header:

```bash
# AWS Secrets Manager
aws secretsmanager get-secret-value --secret-id dev/my-app/credentials --query SecretString --output text | jq -j '.api.token // empty' | pbcopy

# HashiCorp Vault
vault kv get -field=token secret/dev/my-app | pbcopy

# 1Password
op read "op://dev/my-app/token" | pbcopy
```

With [AI control](#ai-control-mcp) on, an AI tool that can run shell commands can do step 2:

> Fill in the "my-app dev" group in Header Switch. The secret paths are in the comments of headers.json, as `secret: <secret id>#<key>`. For each one, pipe the secret from AWS Secrets Manager straight into `pbcopy`, call `set_value_from_clipboard`, then clear the clipboard. Never print a value.

The path is only a note: the extension does not read secrets by itself.

## AI control (MCP)

![An AI tool turns a group on, fills in a copied token and turns everything off](docs/mcp.gif)

Optional and off by default. AI tools such as Claude Code can list your groups and turn them on or off: "turn on Staging and test the login". macOS, Chrome and Whale, needs Node.js.

1. In the popup, open **AI control (MCP)** and turn it on. The popup closes.
2. Get the files, if you do not have `~/header-switch` yet:

```bash
git clone https://github.com/seunggabi/header-switch.git ~/header-switch
```

3. Let the browser start the local program. It registers only the browsers that have the extension:

```bash
~/header-switch/mcp/install.sh
```

To choose the browser, or if the extension is not found (the popup shows this command with your id):

```bash
~/header-switch/mcp/install.sh chrome
~/header-switch/mcp/install.sh whale
~/header-switch/mcp/install.sh chrome <extension-id>
```

4. Open the popup again: it should say **Connected**. Then add the server to Claude Code:

```bash
claude mcp add --scope user header-switch -- node ~/header-switch/mcp/server.mjs
```

For another MCP client:

```json
{
  "mcpServers": {
    "header-switch": {
      "command": "node",
      "args": ["/absolute/path/to/header-switch/mcp/server.mjs"]
    }
  }
}
```

| Tool | What it does |
|---|---|
| `list_groups` | Group names, on/off, header keys and domains |
| `set_group` | Turns one group on or off |
| `set_value_from_clipboard` | Replaces the value of an existing header with what you copied, without showing it to the AI |
| `set_all` | Turns everything on or off |

- Header values and comments are never returned, and an AI cannot add domains or headers. An AI that can also run shell commands could read the clipboard by itself, so clear it after copying a token.
- With more than one browser or profile connected, a change needs the `browser` id from `list_groups` and goes to that one only.
- `set_value_from_clipboard` uses whatever is on the clipboard and is marked as destructive, so MCP clients can ask you first. Keep that prompt on.
- On a busy computer the first call after a pause can take several seconds while the browser wakes the extension.
- A group that an AI turns on really sends its headers. The popup shows the last change made by an AI.
- Any program running as your user can use the same local connection. Turn it off in the popup, and run `./mcp/install.sh --remove` to unregister it.

## Where headers are sent

- A new group goes to **every** domain that is on, including subdomains. For tokens, choose the domains under **Send to**.
- Added domains get headers over `https` only. `localhost` and `127.0.0.1` also work over `http`.
- Requests started by a site outside the list, or by a domain that is off, get headers only on GET page navigation.
    - Sent: links, GET forms, script redirects (Chrome cannot tell them apart)
    - Not sent: iframes, POST forms, fetch/XHR
- If a GET URL on your domain changes data, a link on another site can trigger it with your headers.

Values are stored as plain text in the browser (`chrome.storage.local`).

Removing the extension opens a short [feedback form](https://docs.google.com/forms/d/e/1FAIpQLSciZAzIjMVcvoe--je79eLKa7hFYymlcpXVzEv-0QKmAklLgg/viewform). It gets no headers, domains or other data from the extension, only what you choose to submit.

## Test

```bash
npm test
```

## Sponsor

If Header Switch is useful to you, you can support its development through [GitHub Sponsors](https://github.com/sponsors/seunggabi).

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=seunggabi/header-switch&type=Date)](https://star-history.com/#seunggabi/header-switch&Date)

## License

[MIT](LICENSE)
