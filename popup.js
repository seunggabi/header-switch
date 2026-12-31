import { buildRules, isValidKey, isValidValue, toDomains, toOrigin } from './rules.js';

const $ = (selector, root = document) => root.querySelector(selector);
const clone = (id) => $(id).content.firstElementChild.cloneNode(true);
const newHeader = () => ({ on: true, key: '', value: '', comment: '' });

const builtIn = toDomains(chrome.runtime.getManifest().host_permissions);
let domains = [];
let groups = [];
let ruleIds = [];

function showError(error) {
  $('#error').textContent = `Could not apply: ${error.message}`;
  $('#error').hidden = false;
}

// Both calls start right away so an edit survives the popup closing
function save() {
  const addRules = buildRules(groups, domains);
  const removeRuleIds = ruleIds;
  ruleIds = [...new Set([...ruleIds, ...addRules.map((rule) => rule.id)])];
  $('#error').hidden = true;
  Promise.all([
    chrome.storage.local.set({ groups }),
    chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules }),
  ]).catch(showError);
}

function bindText(input, target, field, onInput = () => {}) {
  input.value = target[field];
  input.addEventListener('input', () => {
    target[field] = input.value;
    onInput();
    save();
  });
}

function bindToggle(input, target, element) {
  const paint = () => element.classList.toggle('off', !target.on);
  input.checked = target.on;
  paint();
  input.addEventListener('change', () => {
    target.on = input.checked;
    paint();
    save();
  });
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
    save();
  });
  return row;
}

function renderGroup(group) {
  const section = clone('#group-template');
  const rows = $('.rows', section);
  bindToggle($('.group-on', section), group, section);
  bindText($('.group-name', section), group, 'name');
  rows.append(...group.headers.map((header) => renderRow(group, header)));
  $('.add-header', section).addEventListener('click', () => {
    const header = newHeader();
    group.headers.push(header);
    rows.append(renderRow(group, header));
    $('.key', rows.lastElementChild).focus();
    save();
  });
  $('.remove-group', section).addEventListener('click', () => {
    if (group.headers.length && !confirm(`Delete group '${group.name}' and its ${group.headers.length} header(s)?`)) return;
    groups.splice(groups.indexOf(group), 1);
    section.remove();
    save();
  });
  return section;
}

async function refreshDomains() {
  const { origins } = await chrome.permissions.getAll();
  domains = toDomains(origins);
  $('#domains').replaceChildren(...domains.map((domain) => {
    const item = clone('#domain-template');
    const remove = $('.remove-domain', item);
    $('.domain', item).textContent = domain;
    remove.hidden = builtIn.includes(domain);
    remove.setAttribute('aria-label', `Remove ${domain}`);
    remove.addEventListener('click', () => {
      chrome.permissions.remove({ origins: origins.filter((origin) => toDomains([origin])[0] === domain) })
        .then(refreshDomains).catch(showError);
    });
    return item;
  }));
  save();
}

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
    return refreshDomains();
  }).catch(showError);
});

$('#add-group').addEventListener('click', () => {
  const group = { on: true, name: '', headers: [newHeader()] };
  groups.push(group);
  $('#groups').append(renderGroup(group));
  $('#groups').lastElementChild.querySelector('.group-name').focus();
  save();
});

try {
  const [stored, rules] = await Promise.all([
    chrome.storage.local.get({ groups: [] }),
    chrome.declarativeNetRequest.getDynamicRules(),
  ]);
  groups = stored.groups;
  ruleIds = rules.map((rule) => rule.id);
  $('#groups').append(...groups.map(renderGroup));
  // Also picks up domains granted or revoked while the popup was closed
  await refreshDomains();
} catch (error) {
  showError(error);
}
