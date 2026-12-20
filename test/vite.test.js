import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

test('development server protects panel routes but leaves output accessible', async () => {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const server = spawn(process.execPath, [
    fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)),
    '--host', '127.0.0.1', '--port', String(port), '--strictPort',
  ], { env: { ...process.env, PANEL_ACCESS_TOKEN: 'example-test-token' }, stdio: 'pipe' });
  const closed = new Promise(resolve => server.once('close', resolve));
  let errors = '';
  server.stderr.on('data', data => { errors += data; });
  const root = `http://127.0.0.1:${port}`;
  try {
    let response;
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        response = await fetch(root, { headers: { Accept: 'text/html' } });
        break;
      } catch (error) {
        if (server.exitCode !== null || attempt === 99) throw new Error(`Vite failed to start: ${errors}`, { cause: error });
        await new Promise(resolve => setTimeout(resolve, 50));
      }
    }
    assert.equal(response.status, 403);
    for (const path of ['/?token=wrong', '/index.html', '/other']) {
      assert.equal((await fetch(root + path, { headers: { Accept: 'text/html' } })).status, 403);
    }
    assert.equal((await fetch(`${root}/?token=example-test-token`, { headers: { Accept: 'text/html' } })).status, 200);
    assert.equal((await fetch(`${root}/output`, { headers: { Accept: 'text/html' } })).status, 200);
  } finally {
    server.kill();
    await closed;
  }
});
