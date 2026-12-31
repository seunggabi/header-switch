import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRules, resolveHeaders, toDomains, toOrigin } from './rules.js';

const header = (key, value, on = true) => ({ on, key, value, comment: '' });
const build = (groups, domains = ['localhost'], state = {}) =>
  buildRules({ enabled: true, offDomains: [], ...state, groups }, domains).rules;
const names = (groups) => [...new Set(build(groups).map((rule) => rule.action.requestHeaders[0].header))];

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
  const rules = build([{ on: true, headers: [header('X-A', '1'), header('X-A', '2')] }]);
  const priorities = (value) =>
    rules.filter((rule) => rule.action.requestHeaders[0].value === value).map((rule) => rule.priority);
  assert.ok(Math.min(...priorities('1')) > Math.max(...priorities('2')));
});

test('requests started by other sites only match GET page navigation', () => {
  const open = build([{ on: true, headers: [header('X-A', '1')] }])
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

test('applies nothing when everything is off or no chosen domain is on', () => {
  const group = { on: true, headers: [header('X-A', '1')] };
  assert.deepEqual(build([group], ['localhost'], { enabled: false }), []);
  assert.deepEqual(build([group], ['localhost'], { offDomains: ['localhost'] }), []);
  assert.deepEqual(build([{ ...group, domains: [] }]), []);
  assert.deepEqual(build([{ ...group, domains: ['removed.com'] }]), []);
});

test('sends a group only to its chosen domains', () => {
  const [own, open] = build([{ on: true, domains: ['a.com'], headers: [header('X-A', '1')] }], ['a.com', 'b.com']);
  assert.deepEqual(own.condition.requestDomains, ['a.com']);
  assert.deepEqual(own.condition.initiatorDomains, ['a.com', 'b.com']);
  assert.deepEqual(open.condition.requestDomains, ['a.com']);
});

test('a switched-off subdomain is not reached through its parent', () => {
  const [own, open] = build([{ on: true, headers: [header('X-A', '1')] }], ['a.com', 'api.a.com', 'xa.com'],
    { offDomains: ['api.a.com', 'xa.com'] });
  assert.deepEqual(own.condition.excludedRequestDomains, ['api.a.com']);
  assert.deepEqual(own.condition.excludedInitiatorDomains, ['api.a.com']);
  assert.deepEqual(open.condition.excludedRequestDomains, ['api.a.com']);
});

test('a switched-off domain gets nothing from groups set to all domains', () => {
  const rules = build([{ on: true, domains: null, headers: [header('X-A', '1')] }], ['a.com', 'new.com'], { offDomains: ['new.com'] });
  assert.ok(rules.every(({ condition }) => !condition.requestDomains.includes('new.com')));
});

test('reports where a header loses to the same key above it', () => {
  const group = (name, only, ...headers) => ({ on: true, name, domains: only, headers });
  const state = { enabled: true, offDomains: [], groups: [
    group('Top', ['a.com'], header('X-A', '1')),
    group('Partly', null, header('x-a', '2'), header('X-B', '1')),
    group('Fully', ['a.com'], header('X-A', '3')),
    group('Elsewhere', ['c.com'], header('X-B', '2', false), header('X-C', '1')),
  ] };
  const domains = ['a.com', 'b.com', 'c.com'];
  assert.deepEqual(resolveHeaders(state, domains).map(({ value, lost, winner }) => [value, lost, winner?.name]), [
    ['1', [], undefined], ['2', ['a.com'], 'Top'], ['1', [], undefined], ['3', ['a.com'], 'Top'], ['1', [], undefined],
  ]);
  assert.equal(buildRules(state, domains).count, 4);
});
