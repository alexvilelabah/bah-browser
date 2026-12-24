// Abre um pacote do npm (.tgz) já conferido e guarda só os arquivos da raiz dele, sem criar subpastas.
import * as fs from 'fs';
import * as path from 'path';
import { promisify } from 'util';
import { gunzip } from 'zlib';

export async function unpackTgz(tgz: string, dir: string): Promise<void> {
  const tar = await promisify(gunzip)(await fs.promises.readFile(tgz), { maxOutputLength: 200 * 1024 * 1024 });
  const draft = `${dir}.new`;   // a pasta só ganha o nome certo quando está inteira
  await fs.promises.rm(draft, { recursive: true, force: true });
  await fs.promises.mkdir(draft, { recursive: true });
  const text = (from: number, len: number) => tar.toString('utf8', from, from + len).replace(/\0[\s\S]*$/, '');
  for (let at = 0; at + 512 <= tar.length && tar[at] !== 0;) {
    const size = parseInt(text(at + 124, 12).trim() || '0', 8), kind = tar[at + 156];
    if (!Number.isFinite(size) || size < 0 || at + 512 + size > tar.length) throw new Error('bad package');
    const name = /^package\/([\w.-]+)$/.exec(text(at, 100))?.[1];
    if ((kind === 48 || kind === 0) && name && !/^\.+$/.test(name) && !text(at + 345, 155)) await fs.promises.writeFile(path.join(draft, name), tar.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  await fs.promises.rm(dir, { recursive: true, force: true });
  await fs.promises.rename(draft, dir);
}
