import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import pkg from '../package.json' with { type: 'json' };

const [executable, installer, arch] = process.argv.slice(2);
assert.equal(process.arch, arch, 'Use a native runner for this build');
const sha256 = createHash('sha256').update(await readFile(installer)).digest('hex');
console.log('Testing', installer, 'SHA-256', sha256);
const profile = await mkdtemp(join(tmpdir(), 'notefurl-startup-'));
const dataFile = join(profile, 'daybook-data.json');
const marker = 'Packaged startup check';

async function until(check, description, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result;
    await pause(150);
  }
  throw new Error('Timed out waiting for ' + description);
}

// A loopback port and disposable profile are used only by this test process.
async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

async function connect(child, port) {
  const page = await until(async () => {
    assert.equal(child.exitCode, null, 'Application exited before opening');
    assert.equal(child.signalCode, null, 'Application crashed on startup');
    const response = await fetch('http://127.0.0.1:' + port + '/json/list', {
      signal: AbortSignal.timeout(1500), redirect: 'error',
    }).catch(() => null);
    if (!response?.ok) return false;
    return (await response.json()).find(target => target.type === 'page' &&
      target.url === 'app://daybook/index.html');
  }, 'packaged calendar');
  const url = new URL(page.webSocketDebuggerUrl);
  assert.equal(url.origin, 'ws://127.0.0.1:' + port);
  const socket = new WebSocket(url);
  await once(socket, 'open', { signal: AbortSignal.timeout(5000) });
  let id = 0;
  async function evaluate(fn) {
    const reply = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Renderer unresponsive')), 6000);
      function onMessage(event) {
        const message = JSON.parse(event.data);
        if (message.id !== id) return;
        clearTimeout(timer);
        socket.removeEventListener('message', onMessage);
        if (message.error || message.result.exceptionDetails) {
          reject(new Error(JSON.stringify(message.error || message.result.exceptionDetails)));
        } else {
          resolve(message.result.result.value);
        }
      }
      socket.addEventListener('message', onMessage);
    });
    socket.send(JSON.stringify({
      id: ++id, method: 'Runtime.evaluate',
      params: { expression: '(' + fn + ')(' + JSON.stringify(marker) + ')', awaitPromise: true, returnByValue: true },
    }));
    return reply;
  }
  return { evaluate, socket };
}

async function launch(first) {
  const port = await freePort();
  const started = Date.now();
  const child = spawn(resolve(executable), [
    '--user-data-dir=' + profile, '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=' + port,
  ], { stdio: 'inherit' });
  const exited = once(child, 'exit');
  let connection;
  try {
    connection = await connect(child, port);
    const { evaluate } = connection;
    await until(() => evaluate(() => {
      const grid = document.querySelector('.app:not([inert]) #calendarGrid');
      return document.visibilityState === 'visible' && grid?.offsetWidth > 0 &&
        grid.querySelectorAll('button').length >= 28 && !!window.notefurlDesktop;
    }), 'visible, interactive calendar');
    console.log(first ? 'Cold launch' : 'Relaunch', Date.now() - started, 'ms');
    assert.equal(await evaluate(() => typeof require === 'undefined' &&
      typeof process === 'undefined' && !document.querySelector('dialog[open], input[type=password]')), true);
    if (pkg.version.includes('preview') || await evaluate(() => !!window.notefurlDesktop.ai)) {
      assert.equal(await evaluate(async () =>
        document.querySelector('#openAI').hidden && !document.querySelector('#aiEnabled').checked &&
        !!(await window.notefurlDesktop.ai('status', 'quick')).error), true, 'AI must start disabled');
    }
    if (first) {
      assert.equal(await evaluate(text => {
        document.querySelector('#newActivity').click();
        if (!document.querySelector('#activityDialog').open) return false;
        document.querySelector('#activityText').value = text;
        document.querySelector('#entryForm').requestSubmit();
        return true;
      }), true);
      await until(async () => {
        const data = JSON.parse(await readFile(dataFile, 'utf8'));
        return data.entries.some(entry => entry.text === marker);
      }, 'activity on disk');
    }
    assert.equal(await evaluate(async text => {
      const { records } = await window.notefurlDesktop.load();
      return records.entries.filter(entry => entry.text === text).length;
    }), 1, 'Expected the saved activity exactly once');
    if (process.platform === 'darwin') {
      execFileSync('osascript', ['-e', 'tell application id "com.daybook.calendar" to quit'], { timeout: 10000 });
    } else {
      await evaluate(() => { setTimeout(() => window.close(), 100); });
    }
    await until(() => child.exitCode !== null || child.signalCode, 'clean shutdown', 15000);
    assert.deepEqual(await exited, [0, null]);
  } finally {
    connection?.socket.close();
    if (child.exitCode === null && !child.signalCode) {
      child.kill('SIGKILL');
      await exited;
    }
  }
}

try {
  await launch(true);
  await launch(false);
  console.log('Packaged startup, persistence and shutdown passed:', pkg.version, process.platform, arch);
} finally {
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}
