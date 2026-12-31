# Header Switch

Chrome extension that sets HTTP request headers **only on the domains you add**.

- Key, value and comment for each header
- Groups, with an on/off switch for each group and each header
- No access to other sites: a domain is added through Chrome's own permission prompt
- No background script, no analytics, no dependencies, no build step

## Install

```bash
git clone https://github.com/seunggabi/header-switch.git
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the cloned folder.

## Use

1. Type a domain and click **+ Domain**, then allow it in the Chrome prompt. If the popup closes, open it again to apply the domain.
2. Click **+ Group** and fill in the headers. Changes are saved and applied as you type.

`localhost` and `127.0.0.1` are always on.

## Where headers are sent

- Every enabled header goes to **every** domain in the list and its subdomains. Add only domains you trust with all of them.
- Added domains get headers over `https` only. `localhost` and `127.0.0.1` also work over `http`.
- Requests started by a site outside the list get headers only on GET page navigation.
    - Sent: links, GET forms, script redirects (Chrome cannot tell them apart)
    - Not sent: iframes, POST forms, fetch/XHR
- If a GET URL on your domain changes data, a link on another site can trigger it with your headers.

Values are stored as plain text in the browser (`chrome.storage.local`).

## Test

```bash
npm test
```

## License

[MIT](LICENSE)
