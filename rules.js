const NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const VALUE = /^[\t\x20-\x7e]+$/;

// Chrome leaves main_frame out unless it is listed
const RESOURCE_TYPES = [
  'main_frame', 'sub_frame', 'stylesheet', 'script', 'image', 'font', 'object',
  'xmlhttprequest', 'ping', 'csp_report', 'media', 'websocket', 'other',
];

export const isValidKey = (key) => NAME.test(key.trim());
export const isValidValue = (value) => VALUE.test(value.trim());

// "Allow on all sites" in the browser settings yields the host "*", which is not a valid rule domain
export const toDomains = (origins) =>
  [...new Set(origins.map((origin) => origin.split('/')[2].replace(/^\*\./, '')))].filter((domain) => domain !== '*');

// Returns the permission pattern for a typed domain or URL, or null if it is not usable
export function toOrigin(input) {
  let host;
  try {
    host = new URL(`https://${input.trim().replace(/^[a-z]+:\/\//i, '').replace(/^\*\./, '')}`).hostname;
  } catch {
    return null;
  }
  if (/^[\d.]+$/.test(host)) return `https://${host}/*`;
  return /^[a-z0-9_-]+(\.[a-z0-9_-]+)+$/.test(host) ? `https://*.${host}/*` : null;
}

export function buildRules(groups, requestDomains) {
  const headers = groups
    .filter((group) => group.on)
    .flatMap((group) => group.headers)
    // Chrome rejects the whole update if a single header is invalid
    .filter((header) => header.on && isValidKey(header.key) && isValidValue(header.value));

  // Other sites must not be able to send requests with these headers through an iframe or a POST form,
  // so requests they start only match GET page navigation
  const conditions = [
    { requestDomains, initiatorDomains: requestDomains, resourceTypes: RESOURCE_TYPES },
    { requestDomains, resourceTypes: ['main_frame'], requestMethods: ['get'] },
  ];

  return headers
    .flatMap((header, index) => conditions.map((condition) => ({
      priority: headers.length - index,
      condition,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [{ header: header.key.trim(), operation: 'set', value: header.value.trim() }],
      },
    })))
    .map((rule, index) => ({ id: index + 1, ...rule }));
}
