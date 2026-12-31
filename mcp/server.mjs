#!/usr/bin/env node
// MCP server over stdio (one JSON-RPC message per line).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { change, list } from './socket.mjs';

const { version } = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url)));
const on = { type: 'boolean', description: 'true to turn on, false to turn off' };
const browser = { type: 'string', description: 'Needed only when list_groups shows more than one browser' };
const tool = (name, action, description, properties, { readOnlyHint = false, destructiveHint = false } = {}) => ({
  action,
  spec: { name, description, annotations: { readOnlyHint, destructiveHint, openWorldHint: false },
    inputSchema: { type: 'object', properties: readOnlyHint ? properties : { ...properties, browser }, required: Object.keys(properties), additionalProperties: false } },
});
const tools = [
  tool('list_groups', 'list', 'List the header groups in Header Switch: names, on/off, header keys and target domains. Header values are never returned.', {}, { readOnlyHint: true }),
  tool('set_group', 'setGroup', 'Turn one header group on or off. While on, its headers are sent to the group\'s domains.',
    { name: { type: 'string', description: 'Exact group name from list_groups' }, on }),
  tool('set_value_from_clipboard', 'setValue', 'Replace the value of an existing header with the text the user has copied. Use this for tokens: never ask for, read or print the value yourself. The old value is lost and the new one is sent to the domains of the group, so only do this when the user asked for it.',
    { name: { type: 'string', description: 'Exact group name from list_groups' }, key: { type: 'string', description: 'Header key in that group' } }, { destructiveHint: true }),
  tool('set_all', 'setAll', 'Turn Header Switch as a whole on or off. The state of each group is kept.', { on }),
];

async function call({ name, arguments: params = {} }) {
  const found = tools.find(({ spec }) => spec.name === name);
  if (!found) throw new Error(`Unknown tool: ${name}`);
  for (const [key, { type }] of Object.entries(found.spec.inputSchema.properties)) {
    if (key === 'browser' && params[key] === undefined) continue;
    if (typeof params[key] !== type) throw new Error(`"${key}" must be a ${type}`);
  }
  if (found.action === 'list') return JSON.stringify(await list(), null, 2);
  const { browser: target, ...rest } = params;
  // The value goes straight to the extension and is not part of any answer
  if (found.action === 'setValue') rest.value = execFileSync('pbpaste', { encoding: 'utf8' });
  return change(found.action, rest, target);
}

const methods = {
  initialize: ({ protocolVersion }) => ({ protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'header-switch', version } }),
  ping: () => ({}),
  'tools/list': () => ({ tools: tools.map(({ spec }) => spec) }),
  'tools/call': (params) => call(params).then(
    (text) => ({ content: [{ type: 'text', text }] }),
    (error) => ({ content: [{ type: 'text', text: error.message }], isError: true })),
};

const reply = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);

createInterface({ input: process.stdin }).on('line', async (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return reply({ id: null, error: { code: -32700, message: 'Parse error' } });
  }
  // Notifications get no answer
  if (message?.id === undefined) return;
  const { id, method, params } = message;
  if (!Object.hasOwn(methods, method)) return reply({ id, error: { code: -32601, message: `Unknown method: ${method}` } });
  try {
    reply({ id, result: await methods[method](params ?? {}) });
  } catch (error) {
    reply({ id, error: { code: -32603, message: error.message } });
  }
});
