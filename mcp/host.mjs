// Started by the browser. Passes requests from the MCP server (a local socket) to the extension (stdin/stdout).
import { mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { runDir } from './socket.mjs';

mkdirSync(runDir, { recursive: true, mode: 0o700 });
const path = join(runDir, `${process.pid}.sock`);
const waiting = new Map();
let next = 0;

function send(message) {
  const body = Buffer.from(JSON.stringify(message));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(body.length);
  process.stdout.write(Buffer.concat([size, body]));
}

function stop() {
  rmSync(path, { force: true });
  process.exit(0);
}

let buffer = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  while (buffer.length >= 4 && buffer.length >= 4 + buffer.readUInt32LE(0)) {
    const end = 4 + buffer.readUInt32LE(0);
    const { id, ...reply } = JSON.parse(buffer.subarray(4, end));
    buffer = buffer.subarray(end);
    waiting.get(id)?.end(`${JSON.stringify(reply)}\n`);
    waiting.delete(id);
  }
});
process.stdin.on('end', stop);
process.on('SIGTERM', stop);

rmSync(path, { force: true });
createServer((client) => {
  let text = '';
  client.setEncoding('utf8');
  client.on('error', () => {});
  client.on('data', (chunk) => {
    text += chunk;
    if (text.length > 65536) return client.destroy();
    if (!text.endsWith('\n')) return;
    try {
      const { action, params } = JSON.parse(text);
      const id = ++next;
      waiting.set(id, client);
      client.on('close', () => waiting.delete(id));
      send({ id, action, params });
    } catch {
      client.end('{"error":"Bad request"}\n');
    }
  });
}).listen(path, () => send({ ready: true }));
