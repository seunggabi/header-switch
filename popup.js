import { buildRules, isValidKey, isValidValue, toDomains, toOrigin } from './rules.js';
import { exportSettings, missingOrigins, parseSettings } from './share.js';

const $ = (selector, root = document) => root.querySelector(selector);
const clone = (id) => $(id).content.firstElementChild.cloneNode(true);
const newHeader = () => ({ on: true, key: '', value: '', comment: '' });
const THEME = { accent: '#f26a00', font: 'system-ui, sans-serif', size: '13' };

const builtIn = toDomains(chrome.runtime.getManifest().host_permissions);
let origins = [];
let domains = [];
let state = { enabled: true, groups: [], offDomains: [], theme: THEME };

function showError(message) {
  $('#error').textContent = message && `Could not apply: ${message}`;
  $('#error').hidden = !message;
}

function paintStatus() {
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

$('#add-domain').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $('#domain-input');
  const origin = toOrigin(input.value);
  input.setAttribute('aria-invalid', !origin);
  if (!origin) return;
  // Chrome only shows the prompt if this is called before any await
  chrome.permissions.request({ origins: [origin] }).then((granted) => {
    if (!granted) return;
    input.value = '';
    // Typing a domain in means it should be on, even if an import had left it off
    state.offDomains = state.offDomains.filter((domain) => domain !== toDomains([origin])[0]);
    save('offDomains');
    return refresh();
  }).catch((error) => showError(error.message));
});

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
  const { groups } = imported;
  // Added below, so for duplicate keys the existing groups keep winning
  state.groups.push(...groups);
  $('#groups').append(...groups.map(renderGroup));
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
  const group = { on: true, name: '', color: state.theme.accent, domains: null, headers: [newHeader()] };
  state.groups.push(group);
  $('#groups').append(renderGroup(group));
  $('.group-name', $('#groups').lastElementChild).focus();
  save('groups');
});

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
  paintTheme();
  showError(error);
  await refresh();
} catch (error) {
  showError(error.message);
}
