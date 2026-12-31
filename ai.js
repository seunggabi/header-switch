// Lets a local MCP server list and switch groups. Header values and comments never leave the extension.
import { isValidValue } from './rules.js';

const HOST = 'com.seunggabi.header_switch';
const PERMISSION = { permissions: ['nativeMessaging'] };
let port = null;

const read = () => chrome.storage.local.get({ enabled: true, groups: [] });

async function change(update, note) {
  await chrome.storage.local.set({ ...update, aiNote: { text: note, at: Date.now() } });
  return note;
}

function only(found, what) {
  if (found.length !== 1) throw new Error(found.length ? `There is more than one ${what}` : `There is no ${what}`);
  return found[0];
}

const actions = {
  async list() {
    const { enabled, groups } = await read();
    return {
      enabled,
      groups: groups.map(({ name, on, domains, headers }) => ({
        name, on, sendTo: domains ?? 'all domains', headers: headers.map((header) => ({ key: header.key, on: header.on })),
      })),
    };
  },
  async setGroup({ name, on }) {
    const { groups } = await read();
    only(groups.filter((group) => group.name === name), `group "${name}"`).on = on === true;
    return change({ groups }, `${name} turned ${on === true ? 'on' : 'off'}`);
  },
  async setValue({ name, key, value }) {
    const { groups } = await read();
    const group = only(groups.filter((each) => each.name === name), `group "${name}"`);
    const header = only(group.headers.filter((each) => each.key.trim().toLowerCase() === key.toLowerCase()), `header "${key}" in ${name}`);
    if (!isValidValue(value)) throw new Error('The clipboard does not hold a usable header value: one line of plain ASCII text');
    header.value = value.trim();
    group.updated = Date.now();
    return change({ groups }, `${name}: ${header.key} replaced from the clipboard, sent to ${group.domains?.join(', ') ?? 'all domains'} while on`);
  },
  setAll: ({ on }) => change({ enabled: on === true }, `All headers turned ${on === true ? 'on' : 'off'}`),
};

async function answer(target, { id, action, params }) {
  try {
    if (!Object.hasOwn(actions, action)) throw new Error('Unknown action');
    target.postMessage({ id, result: await actions[action](params ?? {}) });
  } catch (error) {
    target.postMessage({ id, error: error.message });
  }
}

const setStatus = (mcp) => chrome.storage.session.set({ mcp });

export async function connect() {
  if (!await chrome.permissions.contains(PERMISSION)) {
    port?.disconnect();
    port = null;
    return setStatus('');
  }
  if (port) return;
  if (!chrome.runtime.connectNative) return setStatus('Reload the extension to finish turning this on');
  const opened = chrome.runtime.connectNative(HOST);
  port = opened;
  // One at a time, so two changes cannot overwrite each other
  let queue = Promise.resolve();
  opened.onMessage.addListener((message) => {
    if (message.ready) setStatus('connected');
    else queue = queue.then(() => answer(opened, message)).catch(console.error);
  });
  opened.onDisconnect.addListener(() => {
    const error = chrome.runtime.lastError?.message ?? 'Disconnected';
    if (port !== opened) return;
    port = null;
    setStatus(error);
  });
}
