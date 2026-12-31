import assert from 'node:assert/strict';
import test from 'node:test';
import { exportSettings, missingOrigins, parseSettings } from './share.js';

const groups = [{ on: true, name: 'API', color: '#0a7cff', domains: ['a.com'], collapsed: true,
  headers: [{ on: true, key: 'Authorization', value: 'Bearer secret', comment: 'c' }] }];

test('leaves values out unless asked', () => {
  assert.ok(!exportSettings(groups, ['a.com'], false).includes('secret'));
  assert.ok(exportSettings(groups, ['a.com'], true).includes('Bearer secret'));
});

test('imports what was exported, switched off', () => {
  const { origins, groups: [group] } = parseSettings(exportSettings(groups, ['a.com'], true));
  assert.deepEqual(origins, ['https://*.a.com/*']);
  assert.deepEqual(group, { on: false, name: 'API', color: '#0a7cff', domains: ['a.com'], headers: groups[0].headers });
});

test('rejects other text and drops unusable fields', () => {
  for (const input of ['', 'hi', 'null', '[]', '{"groups":[]}']) assert.throws(() => parseSettings(input));
  const { origins, groups: [group, empty] } = parseSettings(JSON.stringify({ format: 'header-switch/1', domains: ['*', 1, 'com'],
    groups: [{ on: true, name: 1, color: 'red;', headers: [{ on: 'yes', key: {}, value: 2 }] }, null] }));
  assert.deepEqual(origins, []);
  assert.deepEqual(group, { on: false, name: '', domains: [], headers: [{ on: false, key: '', value: '', comment: '' }] });
  assert.deepEqual(empty.domains, []);
});

test('asks only for domains that are not granted yet', () => {
  assert.deepEqual(missingOrigins(['https://*.a.com/*', 'https://*.b.com/*'], ['https://*.a.com/*']), ['https://*.b.com/*']);
});
