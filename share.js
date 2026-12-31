import { toDomains, toOrigin } from './rules.js';

const FORMAT = 'header-switch/1';
const text = (value) => (typeof value === 'string' ? value : '');
const list = (value) => (Array.isArray(value) ? value : []);

export const exportSettings = (groups, domains, includeValues) => JSON.stringify({
  format: FORMAT,
  domains,
  groups: groups.map(({ name, color, domains: only, headers }) => ({
    name, color, domains: only ?? null,
    headers: headers.map(({ on, key, value, comment }) => ({ on, key, value: includeValues ? value : '', comment })),
  })),
}, null, 2);

// The text comes from someone else: keep known fields only, and leave the groups off until they are reviewed
export function parseSettings(input) {
  let data;
  try {
    data = JSON.parse(input);
  } catch {
    throw new Error('This is not a settings text. Copy all of it, from { to }.');
  }
  if (data?.format !== FORMAT || !Array.isArray(data.groups)) throw new Error('This is not a Header Switch settings text.');
  return {
    origins: [...new Set(list(data.domains).map((domain) => toOrigin(text(domain))).filter(Boolean))],
    groups: data.groups.map((group) => ({
      on: false,
      name: text(group?.name),
      ...(/^#[0-9a-f]{6}$/i.test(group?.color) && { color: group.color }),
      // Anything but an explicit null must not widen the group to every domain
      domains: group?.domains === null ? null : list(group?.domains).filter((domain) => typeof domain === 'string'),
      headers: list(group?.headers).map((header) => ({
        on: header?.on === true, key: text(header?.key), value: text(header?.value), comment: text(header?.comment),
      })),
    })),
  };
}

export const missingOrigins = (origins, granted) =>
  origins.filter((origin) => !toDomains(granted).includes(toDomains([origin])[0]));
