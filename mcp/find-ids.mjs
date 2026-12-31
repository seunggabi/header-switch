// Prints the ids of the Header Switch copies in a browser: find-ids.mjs <browser data folder>...
// Store copies are matched by id, not by name: anyone can publish one with the same name.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const UNPACKED = 4;
// Chrome Web Store, Whale Store
const STORE_IDS = ['hejchfdffjeoidmpchobidgncjbkljdp', 'pnopmcbfpkhopghebafljpeklfjglfpf'];
const read = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {};
  }
};
const folders = (path) => {
  try {
    return readdirSync(path);
  } catch {
    return [];
  }
};

const ids = new Set();
for (const data of process.argv.slice(2)) {
  for (const profile of folders(data)) {
    for (const file of ['Preferences', 'Secure Preferences']) {
      const settings = read(join(data, profile, file)).extensions?.settings ?? {};
      for (const [id, { location, path }] of Object.entries(settings)) {
        if (STORE_IDS.includes(id)) ids.add(id);
        else if (location === UNPACKED && path && read(join(path, 'manifest.json')).name === 'Header Switch') ids.add(id);
      }
    }
  }
}
console.log([...ids].join('\n'));
