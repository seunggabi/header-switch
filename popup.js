import { buildRules, resolveHeaders, isValidKey, isValidValue, toDomains, toOrigin } from './rules.js';
import { exportSettings, missingOrigins, parseSettings } from './share.js';

const $ = (selector, root = document) => root.querySelector(selector);
const clone = (id) => $(id).content.firstElementChild.cloneNode(true);
const newHeader = () => ({ on: true, key: '', value: '', comment: '' });
const THEME = { accent: '#f26a00', font: 'system-ui, sans-serif', size: '13' };

const builtIn = toDomains(chrome.runtime.getManifest().host_permissions);
let origins = [];
let domains = [];
let state = { enabled: true, groups: [], offDomains: [], theme: THEME, view: 'all' };
const rowOf = new WeakMap();

function showError(message) {
  $('#error').textContent = message && `Could not apply: ${message}`;
  $('#error').hidden = !message;
}

// Shows which header is really sent when the same key is on more than once
function paintOverrides() {
  const resolved = new Map(resolveHeaders(state, domains).map((entry) => [entry.source, entry]));
  for (const header of state.groups.flatMap((group) => group.headers)) {
    const row = rowOf.get(header);
    if (!row) continue;
    const { targets = [], lost = [], winner } = resolved.get(header) ?? {};
    const whole = lost.length > 0 && lost.length === targets.length;
    row.classList.toggle('overridden', whole);
    row.classList.toggle('partly', lost.length > 0 && !whole);
    $('.note', row).textContent = lost.length
      ? `Not sent${whole ? '' : ` to ${lost.join(', ')}`}: same key above in ${winner.name || 'an unnamed group'}` : '';
  }
}

function applyView() {
  const query = $('#filter').value.trim().toLowerCase();
  const recent = [...state.groups].sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0));
  const sections = $('#groups').children;
  state.groups.forEach((group, index) => {
    const words = [group.name, ...group.headers.flatMap(({ key, value, comment }) => [key, value, comment])];
    sections[index].hidden = (state.view === 'on' && !group.on) || !words.some((word) => word.toLowerCase().includes(query));
    sections[index].style.order = state.view === 'recent' ? recent.indexOf(group) : '';
  });
  $('#groups').classList.toggle('viewed', Boolean(query) || state.view !== 'all');
  $('#no-match').hidden = !state.groups.length || [...sections].some((section) => !section.hidden);
}

function paintStatus() {
  paintOverrides();
  const { count } = buildRules(state, domains);
  $('#power').setAttribute('aria-pressed', state.enabled);
  document.body.classList.toggle('paused', !state.enabled);
  $('#status').textContent = state.enabled ? `On · ${count} ${count === 1 ? 'header' : 'headers'}` : 'Off';
}

// The background script turns every stored change into rules
function save(field) {
  paintStatus();
  chrome.storage.local.set({ [field]: state[field] }).catch((error) => showError(error.message));
}

function bindText(input, target, field, onInput = () => {}) {
  input.value = target[field];
  input.addEventListener('input', () => {
    target[field] = input.value;
    onInput();
    save('groups');
  });
}

function bindToggle(input, target, element) {
  const paint = () => element.classList.toggle('off', !target.on);
  input.checked = target.on;
  paint();
  input.addEventListener('change', () => {
    target.on = input.checked;
    paint();
    save('groups');
  });
}

function chip(label, pressed, onClick) {
  const element = document.createElement('span');
  const button = document.createElement('button');
  element.className = 'chip';
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-pressed', pressed);
  button.addEventListener('click', onClick);
  element.append(button);
  return element;
}

let dragged = null;

// List order is priority: for duplicate keys the top one wins
function bindReorder(element, items, item) {
  const handle = $('.handle', element);
  const move = (to) => {
    const from = items.indexOf(item);
    if (to < 0 || to >= items.length || to === from) return;
    items.splice(from, 1);
    items.splice(to, 0, item);
    const siblings = element.parentElement.children;
    element.parentElement.insertBefore(element, to > from ? siblings[to].nextSibling : siblings[to]);
    save('groups');
  };
  handle.addEventListener('keydown', (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    move(items.indexOf(item) + step);
    handle.focus();
    element.scrollIntoView({ block: 'nearest' });
  });
  handle.addEventListener('dragstart', (event) => {
    dragged = { items, move, index: () => items.indexOf(item) };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setDragImage(element, 12, 12);
    element.classList.add('dragging');
  });
  handle.addEventListener('dragend', () => {
    dragged = null;
    element.classList.remove('dragging');
  });
  element.addEventListener('dragover', (event) => {
    if (dragged?.items !== items) return;
    event.preventDefault();
    const { top, height } = element.getBoundingClientRect();
    const below = event.clientY > top + height / 2;
    const over = items.indexOf(item);
    const from = dragged.index();
    // Lands before or after this item, depending on which half the pointer is in
    if (over !== from) dragged.move(over + (below ? 1 : 0) - (from < over ? 1 : 0));
  });
  element.addEventListener('drop', (event) => dragged && event.preventDefault());
}

function renderScope(group, scope) {
  const choose = (chosen, index) => {
    group.domains = chosen;
    save('groups');
    renderScope(group, scope);
    scope.querySelectorAll('button')[index].focus();
  };
  const chosen = group.domains;
  scope.replaceChildren('Send to',
    chip('All domains', !chosen, () => choose(chosen ? null : [], 0)),
    ...domains.map((domain, index) => chip(domain, Boolean(chosen?.includes(domain)), () =>
      choose(chosen?.includes(domain) ? chosen.filter((other) => other !== domain) : [...(chosen ?? []), domain], index + 1))));
  if (chosen && !domains.some((domain) => chosen.includes(domain))) scope.append('Not sent anywhere');
}

function renderRow(group, header) {
  const row = clone('#row-template');
  const key = $('.key', row);
  const value = $('.value', row);
  const validate = () => {
    key.setAttribute('aria-invalid', !isValidKey(header.key));
    value.setAttribute('aria-invalid', !isValidValue(header.value));
  };
  rowOf.set(header, row);
  bindReorder(row, group.headers, header);
  bindToggle($('.header-on', row), header, row);
  bindText(key, header, 'key', validate);
  bindText(value, header, 'value', validate);
  bindText($('.comment', row), header, 'comment');
  validate();
  $('.remove-header', row).addEventListener('click', () => {
    if ((header.key || header.value) && !confirm(`Delete header '${header.key}'?`)) return;
    group.headers.splice(group.headers.indexOf(header), 1);
    row.remove();
    save('groups');
  });
  return row;
}

function renderGroup(group) {
  const section = clone('#group-template');
  const rows = $('.rows', section);
  const color = $('.group-color', section);
  const paintColor = () => section.style.setProperty('--group', color.value);
  // Runs before the field's own handler, which saves the group
  const touch = (event) => {
    if (event.type === 'input' || event.target.closest('.scope button, .add-header, .remove-header')) group.updated = Date.now();
  };
  section.addEventListener('input', touch, true);
  section.addEventListener('click', touch, true);
  bindReorder(section, state.groups, group);
  bindToggle($('.group-on', section), group, section);
  bindText($('.group-name', section), group, 'name');
  color.value = group.color ?? state.theme.accent;
  paintColor();
  color.addEventListener('input', () => {
    group.color = color.value;
    paintColor();
    save('groups');
  });
  rows.append(...group.headers.map((header) => renderRow(group, header)));
  renderScope(group, $('.scope', section));
  const collapse = $('.collapse', section);
  const paintCollapsed = () => {
    section.classList.toggle('collapsed', Boolean(group.collapsed));
    collapse.setAttribute('aria-expanded', !group.collapsed);
    $('.summary', section).textContent = `${group.headers.filter((header) => header.on).length}/${group.headers.length} on`;
  };
  const setCollapsed = (collapsed) => {
    group.collapsed = collapsed;
    paintCollapsed();
    save('groups');
  };
  paintCollapsed();
  collapse.addEventListener('click', () => setCollapsed(!group.collapsed));
  $('.add-header', section).addEventListener('click', () => {
    const header = newHeader();
    group.headers.push(header);
    rows.append(renderRow(group, header));
    setCollapsed(false);
    $('.key', rows.lastElementChild).focus();
  });
  $('.remove-group', section).addEventListener('click', () => {
    if (group.headers.length && !confirm(`Delete group '${group.name}' and its ${group.headers.length} header(s)?`)) return;
    state.groups.splice(state.groups.indexOf(group), 1);
    section.remove();
    save('groups');
  });
  return section;
}

function renderDomains() {
  $('#domains').replaceChildren(...domains.map((domain, index) => {
    const element = chip(domain, !state.offDomains.includes(domain), () => {
      state.offDomains = state.offDomains.includes(domain)
        ? state.offDomains.filter((other) => other !== domain) : [...state.offDomains, domain];
      save('offDomains');
      renderDomains();
      $('#domains').children[index].firstElementChild.focus();
    });
    element.firstElementChild.title = `Turn ${domain} on or off`;
    if (!builtIn.includes(domain)) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove-domain';
      remove.textContent = '✕';
      remove.setAttribute('aria-label', `Remove ${domain}`);
      remove.addEventListener('click', () => {
        chrome.permissions.remove({ origins: origins.filter((origin) => toDomains([origin])[0] === domain) })
          .then(refresh).catch((error) => showError(error.message));
      });
      element.append(remove);
    }
    return element;
  }));
}

async function refresh() {
  ({ origins } = await chrome.permissions.getAll());
  domains = toDomains(origins);
  renderDomains();
  $('#groups').replaceChildren(...state.groups.map(renderGroup));
  applyView();
  paintStatus();
}

function paintTheme() {
  const { accent, font, size } = state.theme;
  const { style } = document.documentElement;
  style.setProperty('--accent', accent);
  style.setProperty('--font', font);
  style.setProperty('--size', `${size}px`);
  for (const field of Object.keys(THEME)) $(`#${field}`).value = state.theme[field];
}

function setTheme(theme) {
  state.theme = theme;
  paintTheme();
  save('theme');
}

for (const field of Object.keys(THEME)) {
  $(`#${field}`).addEventListener('input', (event) => setTheme({ ...state.theme, [field]: event.target.value }));
}
$('#reset-theme').addEventListener('click', () => setTheme(THEME));

$('#power').addEventListener('click', () => {
  state.enabled = !state.enabled;
  save('enabled');
});

// Without this the browser blocks the next submit while the old message is set
$('#domain-input').addEventListener('input', (event) => event.target.setCustomValidity(''));
$('#add-domain').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $('#domain-input');
  const typed = input.value.split(/[\s,]+/).filter(Boolean);
  const wrong = typed.filter((domain) => !toOrigin(domain));
  input.setAttribute('aria-invalid', !typed.length || wrong.length > 0);
  input.setCustomValidity(wrong.length ? `Not a domain: ${wrong.join(', ')}` : '');
  input.reportValidity();
  if (!typed.length || wrong.length) return;
  const wanted = typed.map(toOrigin);
  // Chrome only shows the prompt if this is called before any await
  chrome.permissions.request({ origins: wanted }).then((granted) => {
    if (!granted) return;
    input.value = '';
    // Typing a domain in means it should be on, even if an import had left it off
    state.offDomains = state.offDomains.filter((domain) => !toDomains(wanted).includes(domain));
    save('offDomains');
    return refresh();
  }).catch((error) => showError(error.message));
});

$('#filter').addEventListener('input', applyView);
$('#view').addEventListener('input', (event) => {
  state.view = event.target.value;
  applyView();
  save('view');
});

// A new group has to be visible, whatever the filter was
function showAll() {
  $('#filter').value = '';
  if (state.view === 'on') $('#view').value = state.view = 'all';
  applyView();
}

const shareStatus = (message) => { $('#share-status').textContent = message; };

$('#copy-settings').addEventListener('click', () => {
  const includeValues = $('#include-values').checked;
  const added = domains.filter((domain) => !builtIn.includes(domain));
  navigator.clipboard.writeText(exportSettings(state.groups, added, includeValues))
    .then(() => shareStatus(includeValues ? 'Copied with values. Send it only to people you trust.' : 'Copied without values.'))
    .catch((error) => shareStatus(`Could not copy: ${error.message}`));
});

$('#import-settings').addEventListener('submit', (event) => {
  event.preventDefault();
  let imported;
  try {
    imported = parseSettings($('#import-text').value);
  } catch (error) {
    shareStatus(error.message);
    return;
  }
  const groups = imported.groups.map((group) => ({ ...group, updated: Date.now() }));
  // Added below, so for duplicate keys the existing groups keep winning
  state.groups.push(...groups);
  $('#groups').append(...groups.map(renderGroup));
  showAll();
  save('groups');
  $('#import-text').value = '';
  shareStatus(`Added ${groups.length} ${groups.length === 1 ? 'group' : 'groups'}, switched off. Check them, then turn them on.`);
  $('#groups').children[state.groups.length - groups.length]?.scrollIntoView({ block: 'nearest' });
  const wanted = missingOrigins(imported.origins, origins);
  if (!wanted.length) return;
  // Otherwise groups that already go to all domains would send their values to a domain someone else chose
  const added = toDomains(wanted);
  state.offDomains = [...new Set([...state.offDomains, ...added])];
  save('offDomains');
  $('#share-status').append(` New domains start off too: ${added.join(', ')}. Turning one on also sends it every group set to All domains.`);
  // Chrome only shows the prompt if this is called before any await
  chrome.permissions.request({ origins: wanted }).then((granted) => granted && refresh()).catch((error) => showError(error.message));
});

$('#add-group').addEventListener('click', () => {
  const group = { on: true, name: '', color: state.theme.accent, domains: null, updated: Date.now(), headers: [newHeader()] };
  state.groups.push(group);
  $('#groups').append(renderGroup(group));
  showAll();
  $('.group-name', $('#groups').lastElementChild).focus();
  save('groups');
});

// Chrome does not reliably scroll the list while an item is dragged to its edge
document.addEventListener('dragover', (event) => {
  if (!dragged) return;
  const scroller = $('#scroll');
  const { top, bottom } = scroller.getBoundingClientRect();
  if (event.clientY > bottom - 40) scroller.scrollTop += 14;
  else if (event.clientY < top + 40) scroller.scrollTop -= 14;
});

const AI = { permissions: ['nativeMessaging'] };

$('#ai').addEventListener('change', ({ target }) => {
  // Chrome only shows the prompt if this is called before any await
  (target.checked ? chrome.permissions.request(AI) : chrome.permissions.remove(AI))
    .then(paintAi).catch((error) => showError(error.message));
});

async function paintAi() {
  const [allowed, { mcp }, { aiNote }] = await Promise.all([
    chrome.permissions.contains(AI), chrome.storage.session.get({ mcp: '' }), chrome.storage.local.get({ aiNote: null })]);
  $('#ai').checked = allowed;
  $('#ai-status').textContent = !allowed ? '' : mcp === 'connected' ? 'Connected'
    : `Not connected${mcp && ` (${mcp})`}. Get github.com/seunggabi/header-switch and run once in its folder: ./mcp/install.sh ${/Whale\//.test(navigator.userAgent) ? 'whale' : 'chrome'} ${chrome.runtime.id}`;
  $('#ai-note').hidden = !allowed || !aiNote;
  if (aiNote) $('#ai-note').textContent = `Last change by AI: ${aiNote.text}, ${new Date(aiNote.at).toLocaleString()}`;
}

chrome.storage.session.onChanged.addListener(({ mcp }) => mcp && paintAi());
// Start over from what is stored, or the next edit here would undo the AI's change
chrome.storage.local.onChanged.addListener(({ aiNote }) => aiNote && location.reload());

// The shortcut can switch everything while the popup is open
chrome.storage.local.onChanged.addListener(({ enabled }) => {
  if (!enabled) return;
  state.enabled = enabled.newValue;
  paintStatus();
});
chrome.storage.session.onChanged.addListener(({ error }) => error && showError(error.newValue));

try {
  const [stored, { error }] = await Promise.all([chrome.storage.local.get(state), chrome.storage.session.get({ error: '' })]);
  state = stored;
  $('#view').value = state.view;
  paintTheme();
  showError(error);
  await refresh();
  chrome.runtime.sendMessage('connect').catch(() => {});
  await paintAi();
} catch (error) {
  showError(error.message);
}
