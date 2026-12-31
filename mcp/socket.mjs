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

// Every running browser has its own socket
export async function askBrowsers(request) {
  let names = [];
  try {
    names = readdirSync(runDir).filter((name) => name.endsWith('.sock'));
  } catch {}
  const replies = [];
  for (const name of names) {
    const path = join(runDir, name);
    try {
      replies.push(await ask(path, request));
    } catch (error) {
      // Left behind by a browser that was killed
      if (error.code === 'ECONNREFUSED') rmSync(path, { force: true });
      else replies.push({ error: error.message });
    }
  }
  if (!replies.length) throw new Error('No browser is connected. Open the browser and check "AI control" in the Header Switch popup.');
  return replies;
}
