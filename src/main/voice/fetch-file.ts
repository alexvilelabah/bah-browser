// Baixa um arquivo grande, confere a soma e continua de onde parou, mesmo depois de fechar o Bah: o que já
// veio fica em "arquivo.part". O arquivo só aparece com o nome certo depois de conferido.
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface FetchFileOptions {
  url: string;
  to: string;
  bytes: number;
  /** sha256 em hexadecimal, ou "sha512-<base64>" como o npm publica. */
  sum: string;
  fetch: (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;
  signal: AbortSignal;
  onBytes?: (done: number) => void;
  /** Tentativas SEGUIDAS sem avançar antes de desistir. */
  tries?: number;
  stallMs?: number;
  waitMs?: number;
}

const sizeOf = (file: string) => { try { return fs.statSync(file).size; } catch { return 0; } };
const drop = (file: string) => { try { fs.unlinkSync(file); } catch { /* já não existe */ } };
const NO_DISK = /^(ENOSPC|EACCES|EPERM|EROFS)$/;

/** Quanto deste arquivo já está no disco, pronto ou pela metade. */
export const bytesOnDisk = (to: string): number => sizeOf(to) || sizeOf(`${to}.part`);

async function matches(file: string, sum: string): Promise<boolean> {
  const npm = sum.startsWith('sha512-');
  const h = createHash(npm ? 'sha512' : 'sha256');
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 })) h.update(chunk as Buffer);
  return npm ? `sha512-${h.digest('base64')}` === sum : h.digest('hex') === sum;
}

export async function fetchFile(o: FetchFileOptions): Promise<void> {
  if (sizeOf(o.to) === o.bytes) return;
  const part = `${o.to}.part`, tries = o.tries ?? 8;
  fs.mkdirSync(path.dirname(o.to), { recursive: true });
  let left = tries, wrong = 0, last: unknown = null;
  while (left > 0) {
    if (o.signal.aborted) throw new Error('aborted');
    if (sizeOf(part) > o.bytes) drop(part);
    const before = sizeOf(part);
    const attempt = new AbortController();
    const stop = () => attempt.abort();
    o.signal.addEventListener('abort', stop, { once: true });
    let stall: ReturnType<typeof setTimeout> | undefined;
    const alive = () => { clearTimeout(stall); stall = setTimeout(stop, o.stallMs ?? 30_000); };
    let file: fs.promises.FileHandle | null = null;
    try {
      if (before < o.bytes) {
        alive();
        const r = await o.fetch(o.url, { headers: { 'Accept-Encoding': 'identity', ...(before ? { Range: `bytes=${before}-` } : {}) }, signal: attempt.signal });
        if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
        const more = r.status === 206 && Number(/bytes (\d+)-/.exec(r.headers.get('content-range') || '')?.[1]) === before;
        let done = more ? before : 0;   // o servidor não quis continuar: manda tudo de novo
        file = await fs.promises.open(part, more ? 'a' : 'w');
        o.onBytes?.(done);
        const body = r.body.getReader();
        for (;;) {
          const { done: end, value } = await body.read();
          if (end) break;
          alive();
          done += value.length;
          if (done > o.bytes) throw new Error('longer than expected');
          await file.write(value);
          o.onBytes?.(done);
        }
        await file.close(); file = null;
        if (done !== o.bytes) throw new Error(`incomplete: ${done} of ${o.bytes}`);
      }
      clearTimeout(stall);
      if (!await matches(part, o.sum)) {
        drop(part); o.onBytes?.(0);
        if (++wrong > 1) left = 0;   // veio errado duas vezes: não é azar da rede
        throw new Error('file does not match');
      }
      fs.renameSync(part, o.to);
      return;
    } catch (e: any) {
      last = e;
      if (o.signal.aborted) throw new Error('aborted');
      if (NO_DISK.test(e?.code || '')) throw e;
      left = sizeOf(part) > before ? tries : left - 1;   // avançou: a contagem recomeça
      if (left > 0) await new Promise<void>(res => {
        const go = () => { clearTimeout(id); o.signal.removeEventListener('abort', go); res(); };
        const id = setTimeout(go, (o.waitMs ?? 1500) * Math.min(8, tries - left + 1));
        o.signal.addEventListener('abort', go, { once: true });
      });
    } finally {
      clearTimeout(stall);
      o.signal.removeEventListener('abort', stop);
      try { await file?.close(); } catch { /* já fechado */ }
    }
  }
  throw last instanceof Error ? last : new Error('download failed');
}
