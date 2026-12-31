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

// A rule for example.com also matches api.example.com, so a narrower domain that is not chosen has to be excluded
const uncovered = (chosen, domains) =>
  domains.filter((domain) => !chosen.includes(domain) && chosen.some((parent) => domain.endsWith(`.${parent}`)));

const activeDomains = ({ enabled, offDomains }, domains) =>
  enabled ? domains.filter((domain) => !offDomains.includes(domain)) : [];

// Every header that is on, top first, with the domains it goes to. For duplicate keys the top one wins on each
// shared domain: `lost` lists those domains, `winner` is the first group that took one
export function resolveHeaders(state, domains) {
  const active = activeDomains(state, domains);
  const resolved = [];
  for (const group of state.groups.filter(({ on }) => on)) {
    // No list means every domain
    const targets = group.domains ? active.filter((domain) => group.domains.includes(domain)) : active;
    if (!targets.length) continue;
    for (const source of group.headers) {
      // Chrome rejects the whole update if a single header is invalid
      if (!source.on || !isValidKey(source.key) || !isValidValue(source.value)) continue;
      const key = source.key.trim();
      const above = resolved.filter((other) => other.key.toLowerCase() === key.toLowerCase());
      const lost = targets.filter((domain) => above.some((other) => other.targets.includes(domain)));
      const winner = above.find((other) => other.targets.some((domain) => lost.includes(domain)))?.group;
      resolved.push({ source, group, key, value: source.value.trim(), targets, lost, winner });
    }
  }
  return resolved;
}

export function buildRules(state, domains) {
  const active = activeDomains(state, domains);
  const headers = resolveHeaders(state, domains);
  const rules = headers.flatMap(({ key, value, targets }, index) => {
    const to = { requestDomains: targets, excludedRequestDomains: uncovered(targets, domains) };
    // Other sites must not be able to send requests with these headers through an iframe or a POST form,
    // so requests they start only match GET page navigation
    return [
      { ...to, initiatorDomains: active, excludedInitiatorDomains: uncovered(active, domains), resourceTypes: RESOURCE_TYPES },
      { ...to, resourceTypes: ['main_frame'], requestMethods: ['get'] },
    ].map((condition) => ({
      priority: headers.length - index,
      condition,
      action: { type: 'modifyHeaders', requestHeaders: [{ header: key, operation: 'set', value }] },
    }));
  });
  return {
    count: headers.filter(({ targets, lost }) => lost.length < targets.length).length,
    rules: rules.map((rule, index) => ({ id: index + 1, ...rule })),
  };
}
