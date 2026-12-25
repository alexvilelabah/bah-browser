import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { unzipTo } from '../../src/main/unzip.ts';

function zip(files: Array<[string, string, boolean]>): Buffer {
  const parts: Buffer[] = [], dir: Buffer[] = []; let at = 0;
  for (const [name, text, pack] of files) {
    const raw = Buffer.from(text), data = pack ? deflateRawSync(raw) : raw, n = Buffer.from(name);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(pack ? 8 : 0, 8); l.writeUInt32LE(data.length, 18); l.writeUInt32LE(raw.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(pack ? 8 : 0, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(l, n, data); dir.push(c, n); at += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, d, e]);
}
const box = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bah-zip-'));

test('unzip: opens packed and plain files, with folders', async () => {
  const d = box(), z = path.join(d, 'a.zip');
  fs.writeFileSync(z, zip([['deno', 'x'.repeat(5000), true], ['bin/', '', false], ['bin/b.txt', 'olá', false]]));
  await unzipTo(z, path.join(d, 'out'));
  assert.equal(fs.readFileSync(path.join(d, 'out', 'deno'), 'utf8').length, 5000);
  assert.equal(fs.readFileSync(path.join(d, 'out', 'bin', 'b.txt'), 'utf8'), 'olá');
  fs.rmSync(d, { recursive: true });
});
test('unzip: never writes outside the folder, and refuses what is not a zip', async () => {
  const d = box(), z = path.join(d, 'a.zip');
  fs.writeFileSync(z, zip([['../fora.txt', 'x', false]]));
  await assert.rejects(unzipTo(z, path.join(d, 'out')));
  assert.equal(fs.existsSync(path.join(d, 'fora.txt')), false);
  fs.writeFileSync(z, 'not a zip at all, just some text here');
  await assert.rejects(unzipTo(z, path.join(d, 'out')));
  fs.rmSync(d, { recursive: true });
});
