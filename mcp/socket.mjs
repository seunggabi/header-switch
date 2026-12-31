import { readdirSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const runDir = join(process.env.HEADER_SWITCH_HOME ?? join(homedir(), '.header-switch'), 'run');

const ask = (path, request) => new Promise((resolve, reject) => {
  let text = '';
  const socket = connect(path, () => socket.write(`${JSON.stringify(request)}\n`));
  socket.setEncoding('utf8');
  socket.setTimeout(5000, () => socket.destroy(new Error('The browser did not answer')));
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

// Every running browser (or browser profile) has its own socket, named after its process
async function browsers() {
  let names = [];
  try {
    names = readdirSync(runDir).filter((name) => name.endsWith('.sock'));
  } catch {}
  const found = [];
  for (const name of names) {
    const path = join(runDir, name);
    try {
      found.push({ browser: name.slice(0, -5), path, ...await ask(path, { action: 'list' }) });
    } catch (error) {
      // Left behind by a browser that was killed
      if (error.code === 'ECONNREFUSED') rmSync(path, { force: true });
      else found.push({ browser: name.slice(0, -5), path, error: error.message });
    }
  }
  if (!found.length) throw new Error('No browser is connected. Open the browser and check "AI control" in the Header Switch popup.');
  return found;
}

export const list = async () => (await browsers()).map(({ path, result, ...rest }) => ({ ...rest, ...result }));

// A change goes to one browser only: a value must not end up in a profile the user did not mean
export async function change(action, params, browser) {
  const found = await browsers();
  const targets = browser === undefined ? found : found.filter((each) => each.browser === browser);
  if (targets.length !== 1) throw new Error(`Say which browser: pass "browser" from list_groups (${found.map((each) => each.browser).join(', ')})`);
  const { result, error } = await ask(targets[0].path, { action, params });
  if (error) throw new Error(error);
  return result;
}
