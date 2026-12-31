import { buildRules, toDomains } from './rules.js';

async function apply() {
  const [state, { origins }, old] = await Promise.all([
    chrome.storage.local.get({ enabled: true, groups: [], offDomains: [] }),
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
  const icon = state.enabled ? 'on' : 'off';
  await Promise.all([
    chrome.storage.session.set({ error }),
    chrome.action.setIcon({ path: { 16: `icons/${icon}-16.png`, 32: `icons/${icon}-32.png` } }),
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
chrome.permissions.onAdded.addListener(schedule);
chrome.permissions.onRemoved.addListener(schedule);
chrome.storage.local.onChanged.addListener((changes) => {
  if (changes.enabled || changes.groups || changes.offDomains) schedule();
});
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-all') return;
  const { enabled } = await chrome.storage.local.get({ enabled: true });
  await chrome.storage.local.set({ enabled: !enabled });
});
