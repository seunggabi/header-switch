import { readdirSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const runDir = join(process.env.HEADER_SWITCH_HOME ?? join(homedir(), '.header-switch'), 'run');

const ask = (path, request) => new Promise((resolve, reject) => {
  let text = '';
  const socket = connect(path, () => socket.write(`${JSON.stringify(request)}\n`));
  socket.setEncoding('utf8');
  // On a busy computer waking the extension has taken over 15 seconds
  socket.setTimeout(60000, () => socket.destroy(new Error('The browser did not answer in 60 seconds. A change may still be applied: check with list_groups')));
  socket.on('data', (chunk) => { text += chunk; });
  socket.on('error', reject);
  socket.on('close', () => {
    try {
      resolve(JSON.parse(text));
    } catch {
      reject(new Error('The browser closed the connection'));
    }
  });
});

const alive = (path) => new Promise((resolve) => {
  const socket = connect(path, () => {
    socket.end();
    resolve(true);
  });
  socket.on('error', (error) => {
    // Left behind by a browser that was killed
    if (error.code === 'ECONNREFUSED') rmSync(path, { force: true });
    resolve(false);
  });
});

// Every running browser (or browser profile) has its own socket, named after its process
async function browsers() {
  let names = [];
  try {
    names = readdirSync(runDir).filter((name) => name.endsWith('.sock'));
  } catch {}
  const found = [];
  for (const name of names) {
    const path = join(runDir, name);
    if (await alive(path)) found.push({ browser: name.slice(0, -5), path });
  }
  if (!found.length) throw new Error('No browser is connected. Open the browser and check "AI control" in the Header Switch popup.');
  return found;
}

export const list = async () => Promise.all((await browsers()).map(async ({ browser, path }) => {
  try {
    const { result, error } = await ask(path, { action: 'list' });
    return { browser, ...result, ...(error && { error }) };
  } catch (error) {
    return { browser, error: error.message };
  }
}));

// A change goes to one browser only: a value must not end up in a profile the user did not mean
export async function change(action, params, browser) {
  const found = await browsers();
  const targets = browser === undefined ? found : found.filter((each) => each.browser === browser);
  if (targets.length !== 1) throw new Error(`Say which browser: pass "browser" from list_groups (${found.map((each) => each.browser).join(', ')})`);
  const { result, error } = await ask(targets[0].path, { action, params });
  if (error) throw new Error(error);
  return result;
}
