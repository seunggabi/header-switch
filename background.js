import { buildRules, toDomains } from './rules.js';
import { connect } from './ai.js';

// Same shape as icons/on-*.png, in the color chosen under Appearance
function drawIcon(size, enabled, accent) {
  const context = new OffscreenCanvas(size, size).getContext('2d');
  context.scale(size / 32, size / 32);
  context.fillStyle = enabled ? accent : '#85858f';
  context.beginPath();
  context.roundRect(1, 6, 30, 20, 10);
  context.fill();
  context.fillStyle = '#fff';
  context.beginPath();
  context.arc(enabled ? 21 : 11, 16, 7, 0, 2 * Math.PI);
  context.fill();
  return context.getImageData(0, 0, size, size);
}

async function apply() {
  const [state, { origins }, old] = await Promise.all([
    chrome.storage.local.get({ enabled: true, groups: [], offDomains: [], theme: { accent: '#f26a00' } }),
    chrome.permissions.getAll(),
    chrome.declarativeNetRequest.getDynamicRules(),
  ]);
  const { rules, count } = buildRules(state, toDomains(origins));
  let error = '';
  try {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old.map((rule) => rule.id), addRules: rules });
  } catch (cause) {
    error = cause.message;
  }
  await Promise.all([
    chrome.storage.session.set({ error }),
    chrome.action.setIcon({ imageData: Object.fromEntries([16, 32].map((size) => [size, drawIcon(size, state.enabled, state.theme.accent)])) }),
    chrome.action.setBadgeBackgroundColor({ color: '#555' }),
    chrome.action.setBadgeText({ text: error ? '!' : state.enabled ? String(count || '') : 'OFF' }),
  ]);
}

// One at a time: overlapping updates would add rules with the same id
let queue = Promise.resolve();
const schedule = () => {
  queue = queue.then(apply).catch(console.error);
  return queue;
};

chrome.runtime.setUninstallURL('https://docs.google.com/forms/d/e/1FAIpQLSciZAzIjMVcvoe--je79eLKa7hFYymlcpXVzEv-0QKmAklLgg/viewform');
chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.permissions.onAdded.addListener(({ permissions }) => {
  // connectNative only appears after a restart. Only here, right after a click, so it cannot loop
  if (permissions?.includes('nativeMessaging') && !chrome.runtime.connectNative) return chrome.runtime.reload();
  schedule();
  connect();
});
chrome.permissions.onRemoved.addListener(() => {
  schedule();
  connect();
});
// The popup asks for a retry when it opens
chrome.runtime.onMessage.addListener((message) => { if (message === 'connect') connect(); });
connect();
chrome.storage.local.onChanged.addListener((changes) => {
  if (changes.enabled || changes.groups || changes.offDomains || changes.theme) schedule();
});
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-all') return;
  const { enabled } = await chrome.storage.local.get({ enabled: true });
  await chrome.storage.local.set({ enabled: !enabled });
});
