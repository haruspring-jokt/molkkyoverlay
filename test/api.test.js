import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resizeTeams } from '../shared/state.js';

test('rooms synchronize while requiring the edit key', async () => {
  const token = 'example-test-token';
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const fixture = await mkdtemp(join(tmpdir(), 'molkky-overlay-test-'));
  await mkdir(join(fixture, 'dist'));
  await writeFile(join(fixture, 'dist', 'index.html'), '<!doctype html><title>Test</title>');
  const server = spawn(process.execPath, [fileURLToPath(new URL('../server/index.js', import.meta.url))], {
    cwd: fixture,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', MEMORY_STORE: '1', PANEL_ACCESS_TOKEN: token },
    stdio: 'pipe',
  });
  const closed = new Promise(resolve => server.once('close', resolve));
  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Server did not start')), 10000);
      server.stdout.on('data', () => { clearTimeout(timeout); resolve(); });
      server.once('error', reject);
      server.once('exit', code => reject(new Error(`Server exited: ${code}`)));
    });
    const root = `http://127.0.0.1:${port}`;
    assert.equal((await fetch(root)).status, 403);
    assert.equal((await fetch(`${root}/?token=wrong`)).status, 403);
    assert.equal((await fetch(`${root}/index.html`)).status, 403);
    assert.equal((await fetch(`${root}/?token=${token}&token=${token}`)).status, 403);
    assert.equal((await fetch(`${root}/?token=${token}`)).status, 200);
    assert.equal((await fetch(`${root}/output`)).status, 200);
    assert.equal((await fetch(`${root}/api/rooms`, { method: 'POST' })).status, 403);
    const created = await fetch(`${root}/api/rooms`, { method: 'POST', headers: { 'X-Panel-Token': token } });
    assert.equal(created.status, 201);
    const { id, key } = await created.json();
    const url = `${root}/api/rooms/${id}`;
    const { state } = await (await fetch(url)).json();
    state.score.teams[0].scores[0] = 123;
    state.score.currentSet = 30;
    state.score.teams[0].scores[29] = 50;
    state.info.visibleSets = 30;
    state.score.teams[0].fault = 1;
    state.info.showTeamImages = false;
    state.info.showTournamentImage = false;
    state.info.teamImages = ['/asset/team/7s.png', '/asset/team/asa.png'];
    state.info.tournamentImage = '/asset/tournament/9.png';
    state.info.ticker = '一行目';
    state.info.tickers = ['一行目', '二行目'];
    state.info.tickerInterval = 10;
    const options = { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state) };
    assert.equal((await fetch(url, options)).status, 403);
    options.headers['X-Edit-Key'] = key;
    assert.equal((await fetch(url, options)).status, 403);
    options.headers['X-Panel-Token'] = token;
    assert.equal((await fetch(url, options)).status, 204);
    const updated = (await (await fetch(url)).json()).state;
    assert.equal(updated.score.teams[0].scores[0], 123);
    assert.equal(updated.score.currentSet, 30);
    assert.equal(updated.score.teams[0].scores[29], 50);
    assert.equal(updated.info.visibleSets, 30);
    assert.equal(updated.info.showTeamImages, false);
    assert.equal(updated.info.showTournamentImage, false);
    assert.deepEqual(updated.info.teamImages, ['/asset/team/7s.png', '/asset/team/asa.png']);
    assert.equal(updated.info.tournamentImage, '/asset/tournament/9.png');
    assert.deepEqual(updated.info.tickers, ['一行目', '二行目']);
    assert.equal(updated.info.tickerInterval, 10);
    const fourTeams = resizeTeams(updated, 4);
    fourTeams.score.breakTeam = 3;
    options.body = JSON.stringify(fourTeams);
    assert.equal((await fetch(url, options)).status, 204);
    const multiTeamUpdated = (await (await fetch(url)).json()).state;
    assert.equal(multiTeamUpdated.score.teams.length, 4);
    assert.equal(multiTeamUpdated.score.breakTeam, 3);
    assert.deepEqual(multiTeamUpdated.info.names, ['チーム名1', 'チーム名2', 'チーム名3', 'チーム名4']);
    state.score.teams[0].fault = 3;
    options.body = JSON.stringify(state);
    assert.equal((await fetch(url, options)).status, 204);
    assert.equal((await (await fetch(url)).json()).state.score.teams[0].fault, 3);
    state.score.teams[0].fault = 4;
    options.body = JSON.stringify(state);
    assert.equal((await fetch(url, options)).status, 400);
    assert.equal((await (await fetch(url)).json()).state.score.teams[0].fault, 3);
  } finally {
    server.kill();
    await closed;
    await rm(fixture, { recursive: true, force: true });
  }
});
