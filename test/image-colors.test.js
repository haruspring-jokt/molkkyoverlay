import test from 'node:test';
import assert from 'node:assert/strict';
import { edgeColors } from '../src/image-colors.js';

test('image edges use desaturated alpha-weighted colors and skip transparent rows', () => {
  const data = new Uint8ClampedArray([
    0, 0, 0, 0, 0, 0, 0, 0,
    255, 0, 0, 255, 0, 0, 0, 0,
    0, 0, 255, 255, 0, 0, 255, 255,
    0, 0, 0, 0, 0, 0, 0, 0,
  ]);
  assert.deepEqual(edgeColors({ data, width: 2, height: 4 }), {
    top: 'rgb(230, 26, 26)',
    bottom: 'rgb(26, 26, 230)',
  });
  assert.equal(edgeColors({ data: new Uint8ClampedArray(16), width: 2, height: 2 }), null);
});
