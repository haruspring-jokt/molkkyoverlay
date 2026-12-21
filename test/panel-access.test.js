import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('panel token uses .env when needed and preserves environment precedence', async () => {
  const fixture = await mkdtemp(join(tmpdir(), 'molkky-panel-test-'));
  const moduleUrl = new URL('../server/panel-access.js', import.meta.url).href;
  const script = `import { getPanelToken } from ${JSON.stringify(moduleUrl)};
    if (getPanelToken() !== process.env.EXPECTED_TOKEN || process.env.OTHER_FROM_FILE) process.exit(1);`;
  const env = { ...process.env };
  delete env.PANEL_ACCESS_TOKEN;
  delete env.OTHER_FROM_FILE;
  const run = overrides => spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: fixture,
    env: { ...env, ...overrides },
    encoding: 'utf8',
  });
  try {
    await writeFile(join(fixture, '.env'), 'PANEL_ACCESS_TOKEN="file-token"\nOTHER_FROM_FILE=ignored\n');
    assert.equal(run({ EXPECTED_TOKEN: 'file-token' }).status, 0);
    assert.equal(run({ PANEL_ACCESS_TOKEN: 'environment-token', EXPECTED_TOKEN: 'environment-token' }).status, 0);
    await unlink(join(fixture, '.env'));
    assert.equal(run({ PANEL_ACCESS_TOKEN: 'environment-token', EXPECTED_TOKEN: 'environment-token' }).status, 0);
    assert.notEqual(run({ EXPECTED_TOKEN: 'file-token' }).status, 0);
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});
