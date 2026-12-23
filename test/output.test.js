import test from 'node:test';
import assert from 'node:assert/strict';
import { getOutputVisibility } from '../src/output.js';

test('output URLs select the requested layer and preserve legacy combined output', () => {
  assert.deepEqual(getOutputVisibility('?room=example'), { score: true, ticker: true });
  assert.deepEqual(getOutputVisibility('?room=example&view=score'), { score: true, ticker: false });
  assert.deepEqual(getOutputVisibility('?view=ticker&room=example'), { score: false, ticker: true });
  assert.equal(getOutputVisibility('?room=example&view='), null);
  assert.equal(getOutputVisibility('?room=example&view=unknown'), null);
});
