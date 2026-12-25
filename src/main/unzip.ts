// Abre um .zip sem programa nem biblioteca de fora: o Ubuntu novo não traz o `unzip`, e sem ele o motor
// do YouTube nunca instalava. Serve só para pacotes comuns (sem senha e abaixo de 4 GB).
import * as fs from 'fs';
import * as path from 'path';
import { promisify } from 'util';
import { inflateRaw } from 'zlib';

const MAX = 600 * 1024 * 1024;   // o Deno aberto passa de 100 MB

export async function unzipTo(zip: string, dir: string): Promise<void> {
  const b = await fs.promises.readFile(zip);
  let end = b.length - 22;
  while (end >= 0 && b.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('bad zip');
  const root = path.resolve(dir);
  let at = b.readUInt32LE(end + 16);
  for (let left = b.readUInt16LE(end + 10); left > 0; left--) {
    if (b.readUInt32LE(at) !== 0x02014b50) throw new Error('bad zip');
    const how = b.readUInt16LE(at + 10), packed = b.readUInt32LE(at + 20), size = b.readUInt32LE(at + 24);
    const nameLen = b.readUInt16LE(at + 28), local = b.readUInt32LE(at + 42);
    const name = b.toString('utf8', at + 46, at + 46 + nameLen);
    at += 46 + nameLen + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
    if (name.endsWith('/')) continue;
    const to = path.resolve(root, name);
    if (!to.startsWith(root + path.sep)) throw new Error('bad path in zip');   // nunca escreve fora da pasta
    if (size > MAX || (how !== 0 && how !== 8)) throw new Error('unsupported zip');
    const from = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const raw = b.subarray(from, from + packed);
    const data = how === 8 ? await promisify(inflateRaw)(raw, { maxOutputLength: MAX }) : raw;
    if (data.length !== size) throw new Error('bad zip');
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await fs.promises.writeFile(to, data);
  }
}
