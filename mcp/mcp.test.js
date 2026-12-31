import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { test } from 'node:test';

const file = (name) => new URL(name, import.meta.url).pathname;

test('a tool call reaches the extension through the host and comes back', async () => {
  // Socket paths are limited to about 100 characters, so not the long default temp folder
  const home = mkdtempSync('/tmp/hs-');
  const env = { ...process.env, HEADER_SWITCH_HOME: home };
  const host = spawn(process.execPath, [file('host.mjs')], { env });
  const server = spawn(process.execPath, [file('server.mjs')], { env });
  try {
    const read = (chunk) => JSON.parse(chunk.subarray(4));
    assert.deepEqual(read((await once(host.stdout, 'data'))[0]), { ready: true });
    host.stdout.on('data', (chunk) => {
      const { id, action, params } = read(chunk);
      const body = Buffer.from(JSON.stringify({ id, result: action === 'list' ? { groups: [] } : `${action} ${params.name} ${params.on} 한글` }));
      const size = Buffer.alloc(4);
      size.writeUInt32LE(body.length);
      host.stdin.write(size);
      host.stdin.write(body);
    });
    const lines = createInterface({ input: server.stdout });
    const call = async (args) => {
      server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'set_group', arguments: args } })}\n`);
      return JSON.parse((await once(lines, 'line'))[0]).result;
    };
    assert.equal((await call({ name: 'Staging', on: true })).content[0].text, 'setGroup Staging true 한글');
    assert.equal((await call({ name: 'Staging', on: 'yes' })).isError, true);
    const second = spawn(process.execPath, [file('host.mjs')], { env });
    try {
      await once(second.stdout, 'data');
      const seen = [];
      second.stdout.on('data', (chunk) => {
        const { id, action } = read(chunk);
        seen.push(action);
        const body = Buffer.from(JSON.stringify({ id, result: { groups: [] } }));
        const size = Buffer.alloc(4);
        size.writeUInt32LE(body.length);
        second.stdin.write(Buffer.concat([size, body]));
      });
      assert.equal((await call({ name: 'Staging', on: true })).isError, true);
      assert.equal((await call({ name: 'Staging', on: true, browser: String(host.pid) })).isError, undefined);
      assert.deepEqual(seen, []);
    } finally {
      second.kill();
    }
  } finally {
    host.kill();
    server.kill();
    rmSync(home, { recursive: true, force: true });
  }
});

test('unpacked copies and the store ids are found, a store copy with the same name is not', () => {
  const home = mkdtempSync('/tmp/hs-');
  try {
    for (const name of ['Header Switch', 'Other']) {
      mkdirSync(`${home}/${name}`);
      writeFileSync(`${home}/${name}/manifest.json`, JSON.stringify({ name }));
    }
    mkdirSync(`${home}/data/Profile 1`, { recursive: true });
    writeFileSync(`${home}/data/Profile 1/Secure Preferences`, JSON.stringify({ extensions: { settings: {
      mine: { location: 4, path: `${home}/Header Switch` },
      other: { location: 4, path: `${home}/Other` },
      store: { location: 1, path: `${home}/Header Switch` },
      hejchfdffjeoidmpchobidgncjbkljdp: { location: 1 },
      partial: {},
    } } }));
    assert.equal(execFileSync(process.execPath, [file('find-ids.mjs'), `${home}/data`, `${home}/none`], { encoding: 'utf8' }), 'mine\nhejchfdffjeoidmpchobidgncjbkljdp\n');
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
