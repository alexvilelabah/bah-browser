import { test } from 'node:test';
import assert from 'node:assert';
import { fmtBytes } from '../../src/renderer/torrent-bytes.ts';

test('fmtBytes: carries rounded sizes to the next unit', () => {
  const KB = 1024, MB = KB ** 2, GB = KB ** 3, TB = KB ** 4;
  assert.strictEqual(fmtBytes(1023.4), '1023 B');
  assert.strictEqual(fmtBytes(1023.5), '1.0 KB');
  assert.strictEqual(fmtBytes(1023.6), '1.0 KB');
  assert.strictEqual(fmtBytes(KB), '1.0 KB');
  assert.strictEqual(fmtBytes(MB - KB / 2 - 1), '1023 KB');
  assert.strictEqual(fmtBytes(MB - KB / 2), '1.0 MB');
  assert.strictEqual(fmtBytes(1048570), '1.0 MB');
  assert.strictEqual(fmtBytes(1048575), '1.0 MB');
  assert.strictEqual(fmtBytes(MB), '1.0 MB');
  assert.strictEqual(fmtBytes(GB - MB / 2 - 1), '1023 MB');
  assert.strictEqual(fmtBytes(GB - MB / 2), '1.0 GB');
  assert.strictEqual(fmtBytes(1073741000), '1.0 GB');
  assert.strictEqual(fmtBytes(GB), '1.0 GB');
  assert.strictEqual(fmtBytes(TB - GB / 2 - 1), '1023 GB');
  assert.strictEqual(fmtBytes(TB - GB / 2), '1.0 TB');
  assert.strictEqual(fmtBytes(1024 * TB), '1024 TB');
  assert.strictEqual(fmtBytes(1536), '1.5 KB');
  assert.strictEqual(fmtBytes(-1), '');
  assert.strictEqual(fmtBytes(0), '');
});
