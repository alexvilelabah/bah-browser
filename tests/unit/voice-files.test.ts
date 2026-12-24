import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { bytesOnDisk, fetchFile } from '../../src/main/voice/fetch-file.ts';
import { unpackTgz } from '../../src/main/voice/unpack.ts';
import { engineItem, findVoice, isComplete, voiceBytes, voiceItems } from '../../src/main/voice/voice-files.ts';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bah-voz-'));
const DATA = randomBytes(300_000);
const SUM = createHash('sha256').update(DATA).digest('hex');

/** Servidor que se comporta mal de propósito. */
async function serve(on: (req: http.IncomingMessage, res: http.ServerResponse, n: number, from: number) => void) {
  let n = 0;
  const ranges: string[] = [];
  const s = http.createServer((req, res) => {
    const from = Number(/bytes=(\d+)-/.exec(String(req.headers.range || ''))?.[1] || 0);
    ranges.push(String(req.headers.range || ''));
    on(req, res, ++n, from);
  });
  await new Promise<void>(r => s.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${(s.address() as any).port}/f`, ranges, close: () => { s.closeAllConnections(); s.close(); } };
}
const good = (res: http.ServerResponse, from: number, data = DATA) => {
  res.writeHead(from ? 206 : 200, from ? { 'Content-Range': `bytes ${from}-${data.length - 1}/${data.length}`, 'Content-Length': data.length - from } : { 'Content-Length': data.length });
  res.end(data.subarray(from));
};
const opts = (url: string, to: string, extra = {}) => ({ url, to, bytes: DATA.length, sum: SUM, fetch: (u: string, i: any) => fetch(u, i), signal: new AbortController().signal, waitMs: 5, tries: 3, ...extra });

test('caiu no meio: continua do ponto em que parou', async () => {
  const s = await serve((_q, res, n, from) => {
    if (n > 1) return good(res, from);
    res.writeHead(200, { 'Content-Length': DATA.length });
    res.write(DATA.subarray(0, 120_000), () => setTimeout(() => res.destroy(), 30));
  });
  const to = path.join(tmp(), 'a', 'x.bin'), seen: number[] = [];
  await fetchFile(opts(s.url, to, { onBytes: (d: number) => seen.push(d) }));
  s.close();
  assert.deepEqual(fs.readFileSync(to), DATA);
  assert.match(s.ranges[1], /^bytes=[1-9]\d*-$/);
  assert.ok(!fs.existsSync(`${to}.part`));
  assert.equal(seen.at(-1), DATA.length);
});

test('fechou o Bah e abriu de novo: o pedaço no disco vale', async () => {
  const s = await serve((_q, res, _n, from) => good(res, from));
  const to = path.join(tmp(), 'x.bin');
  fs.writeFileSync(`${to}.part`, DATA.subarray(0, 200_000));
  assert.equal(bytesOnDisk(to), 200_000);
  await fetchFile(opts(s.url, to));
  s.close();
  assert.deepEqual(s.ranges, ['bytes=200000-']);
  assert.deepEqual(fs.readFileSync(to), DATA);
});

test('já baixado: nem pergunta ao servidor', async () => {
  const to = path.join(tmp(), 'x.bin');
  fs.writeFileSync(to, DATA);
  await fetchFile(opts('http://127.0.0.1:1/nada', to));
});

test('servidor que não sabe continuar: manda tudo de novo e dá certo', async () => {
  const s = await serve((_q, res) => good(res, 0));
  const to = path.join(tmp(), 'x.bin');
  fs.writeFileSync(`${to}.part`, DATA.subarray(0, 50_000));
  await fetchFile(opts(s.url, to));
  s.close();
  assert.deepEqual(fs.readFileSync(to), DATA);
});

test('pedaço estragado no disco: descobre pela soma e baixa limpo', async () => {
  const s = await serve((_q, res, _n, from) => good(res, from));
  const to = path.join(tmp(), 'x.bin');
  fs.writeFileSync(`${to}.part`, randomBytes(100_000));
  await fetchFile(opts(s.url, to));
  s.close();
  assert.deepEqual(fs.readFileSync(to), DATA);
});

test('arquivo trocado no servidor: recusa e não deixa nada no lugar', async () => {
  const other = randomBytes(DATA.length);
  const s = await serve((_q, res, _n, from) => good(res, from, other));
  const to = path.join(tmp(), 'x.bin');
  await assert.rejects(fetchFile(opts(s.url, to)), /match/);
  s.close();
  assert.ok(!fs.existsSync(to) && !fs.existsSync(`${to}.part`));
  assert.equal(s.ranges.length, 2);
});

test('sem internet: desiste depois das tentativas; pausar para na hora e guarda o pedaço', async () => {
  const dir = tmp();
  await assert.rejects(fetchFile(opts('http://127.0.0.1:1/f', path.join(dir, 'y.bin'))));
  const s = await serve((_q, res) => { res.writeHead(200, { 'Content-Length': DATA.length }); res.write(DATA.subarray(0, 80_000)); });
  const to = path.join(dir, 'x.bin'), c = new AbortController();
  const p = fetchFile(opts(s.url, to, { signal: c.signal, onBytes: (d: number) => { if (d >= 80_000) c.abort(); } }));
  await assert.rejects(p, /aborted/);
  s.close();
  assert.equal(bytesOnDisk(to), 80_000);
});

test('servidor mudo: não espera pra sempre', async () => {
  const s = await serve((_q, res, n, from) => { if (n > 1) good(res, from); });
  const to = path.join(tmp(), 'x.bin');
  await fetchFile(opts(s.url, to, { stallMs: 80 }));
  s.close();
  assert.equal(s.ranges.length, 2);
});

test('lista da voz: versão fixa, soma em tudo, modelo por último', () => {
  for (const kind of ['light', 'full'] as const) {
    const items = voiceItems(kind);
    for (const i of items) {
      assert.match(i.url, /^https:\/\/huggingface\.co\/csukuangfj\/[\w.-]+\/resolve\/[0-9a-f]{40}\//);
      assert.match(i.sum, /^[0-9a-f]{64}$/);
      assert.ok(i.bytes > 0 && !i.to.includes('..'));
    }
    assert.match(items.at(-1)!.to, kind === 'light' ? /model\.int8\.onnx$/ : /model\.onnx$/);
    assert.match(items[3].to, /encoder\.int8\.onnx$/);
  }
  assert.ok(voiceBytes('light') < voiceBytes('full'));
});

test('acha os arquivos que a pessoa já tem, na pasta ou acima dela', () => {
  const root = tmp();
  const put = (f: string, size = 1) => { const p = path.join(root, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, ''); fs.truncateSync(p, size); };
  for (const f of ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt']) put(`meus/parakeet-v3/${f}`);
  assert.deepEqual(Object.keys(findVoice([root])), ['hear']);
  for (const f of ['tokens.txt', 'espeak-ng-data/phontab', 'model.onnx', 'model.int8.onnx']) put(`meus/kokoro/${f}`);
  put('meus/kokoro/voices.bin', 1000);
  assert.ok(!isComplete(findVoice([root])), 'outra versão do Kokoro não serve');
  put('meus/kokoro/voices.bin', 54 * 510 * 256 * 4);
  assert.ok(isComplete(findVoice([root])));
  assert.ok(isComplete(findVoice([path.join(root, 'meus')])));
  assert.equal(findVoice([root], 'light').speakModel, 'model.int8.onnx');
  assert.equal(findVoice([root], 'full').speakModel, 'model.onnx');
  assert.deepEqual(findVoice([undefined, path.join(root, 'nada')]), {});
});

test('motor: mesma versão e mesma soma do package-lock, um por sistema', () => {
  const lock = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../package-lock.json'), 'utf8')).packages;
  for (const [p, a, id] of [['win32', 'x64', 'win-x64'], ['darwin', 'arm64', 'darwin-arm64'], ['darwin', 'x64', 'darwin-x64'], ['linux', 'x64', 'linux-x64'], ['linux', 'arm64', 'linux-arm64']]) {
    const e = engineItem(p, a)!, l = lock[`node_modules/sherpa-onnx-${id}`];
    assert.equal(e.url, l.resolved);
    assert.equal(e.sum, l.integrity);
    assert.equal(l.version, lock['node_modules/sherpa-onnx-node'].version, 'motor e pacote precisam ser da mesma versão');
  }
  assert.equal(engineItem('win32', 'arm64'), null);
});

test('soma no formato do npm: aceita a certa, recusa a errada', async () => {
  const s = await serve((_q, res, _n, from) => good(res, from));
  const sum = `sha512-${createHash('sha512').update(DATA).digest('base64')}`, dir = tmp();
  await fetchFile(opts(s.url, path.join(dir, 'a'), { sum }));
  await assert.rejects(fetchFile(opts(s.url, path.join(dir, 'b'), { sum: sum.replace(/.{6}$/, 'AAAA==') })), /match/);
  s.close();
});

test('abre o pacote só com os arquivos da raiz, sem escapar da pasta', async () => {
  const entry = (name: string, body: string, kind = '0') => {
    const h = Buffer.alloc(512); h.write(name, 0); h.write(body.length.toString(8).padStart(11, '0'), 124); h.write(kind, 156); h.write('ustar', 257);
    return Buffer.concat([h, Buffer.from(body), Buffer.alloc((512 - body.length % 512) % 512)]);
  };
  const dir = tmp(), tgz = path.join(dir, 'p.tgz'), out = path.join(dir, 'motor');
  fs.writeFileSync(tgz, gzipSync(Buffer.concat([
    entry('package/a.node', 'motor'), entry('package/sub/b.txt', 'x'), entry('package/../../fora.txt', 'x'), entry('/abs.txt', 'x'),
    entry('package/..', 'x'), entry('package/link', '', '2'), entry('package/c.dll', 'y'.repeat(700)), Buffer.alloc(1024),
  ])));
  await unpackTgz(tgz, out);
  assert.deepEqual(fs.readdirSync(out).sort(), ['a.node', 'c.dll']);
  assert.equal(fs.readFileSync(path.join(out, 'c.dll')).length, 700);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['motor', 'p.tgz']);
  fs.writeFileSync(tgz, gzipSync(Buffer.concat([entry('package/a.node', 'z'.repeat(5000)).subarray(0, 900)])));
  await assert.rejects(unpackTgz(tgz, out), /bad package/);
  assert.equal(fs.readFileSync(path.join(out, 'a.node'), 'utf8'), 'motor', 'pacote ruim não estraga o que já funciona');
});
