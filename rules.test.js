import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRules, toDomains, toOrigin } from './rules.js';

const header = (key, value, on = true) => ({ on, key, value, comment: '' });
const names = (groups) =>
  [...new Set(buildRules(groups, ['localhost']).map((rule) => rule.action.requestHeaders[0].header))];

test('applies a header only when both it and its group are on', () => {
  assert.deepEqual(names([
    { on: true, headers: [header('X-A', '1'), header('X-B', '1', false)] },
    { on: false, headers: [header('X-C', '1')] },
  ]), ['X-A']);
});

test('skips invalid keys and values and keeps the rest', () => {
  assert.deepEqual(names([{ on: true, headers: [
    header('', '1'), header('X A', '1'), header('X-Empty', ' '), header('X-Ko', '한글'), header(' X-Ok ', '1'),
  ] }]), ['X-Ok']);
});

test('the top one wins for duplicate keys', () => {
  const rules = buildRules([{ on: true, headers: [header('X-A', '1'), header('X-A', '2')] }], ['localhost']);
  const priorities = (value) =>
    rules.filter((rule) => rule.action.requestHeaders[0].value === value).map((rule) => rule.priority);
  assert.ok(Math.min(...priorities('1')) > Math.max(...priorities('2')));
});

test('requests started by other sites only match GET page navigation', () => {
  const open = buildRules([{ on: true, headers: [header('X-A', '1')] }], ['localhost'])
    .filter((rule) => !rule.condition.initiatorDomains);
  assert.deepEqual(open.map((rule) => [rule.condition.resourceTypes, rule.condition.requestMethods]),
    [[['main_frame'], ['get']]]);
});

test('reads domains from granted origins and ignores "all sites"', () => {
  assert.deepEqual(toDomains(['*://localhost/*', 'https://*.example.com/*', 'https://example.com/*', 'https://*/*']),
    ['localhost', 'example.com']);
});

test('turns typed domains and URLs into a permission pattern', () => {
  for (const input of ['example.com', ' https://Example.com:8443/path?q=1 ', '*.example.com', 'http://example.com']) {
    assert.equal(toOrigin(input), 'https://*.example.com/*');
  }
  assert.equal(toOrigin('10.0.0.1'), 'https://10.0.0.1/*');
  for (const input of ['', '*', 'com', 'a b.com', '[::1]', 'https://*/*']) assert.equal(toOrigin(input), null);
});
