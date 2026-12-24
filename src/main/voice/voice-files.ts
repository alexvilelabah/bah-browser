// O que a conversa por voz precisa e onde está. Servem os arquivos que o Bah baixou ou os que a pessoa já
// tinha: basta apontar a pasta, ou uma pasta acima. O detector de fala (0,6 MB) já vem com o Bah.
// Cada pacote aponta uma VERSÃO FIXA, com a soma de cada arquivo: quem publica já trocou o arquivo no mesmo
// endereço mais de uma vez, e isto vai pra dentro de código nativo.
import * as fs from 'fs';
import * as path from 'path';

export type VoiceKind = 'light' | 'full';
export interface VoiceFiles { hear: string; speak: string; speakModel: string }
/** sum: sha256 em hexadecimal, ou "sha512-…" como o npm publica. unpack: pasta que sai do pacote. */
export interface VoiceItem { to: string; url: string; bytes: number; sum: string; unpack?: string }
/** Dentro de cada pacote o modelo é o ÚLTIMO: se ele está lá, o resto também está. */
interface Pack { folder: string; rev: string; files: Array<[path: string, bytes: number, sum: string]> }

const HOST = 'https://huggingface.co/csukuangfj';
const HEAR: Pack = {
  folder: 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8',
  rev: '47ae16ffe8296c615b38407145d645adf5f9e8c0',
  files: [
    ['tokens.txt', 93939, 'd58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d'],
    ['joiner.int8.onnx', 6355277, 'cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98'],
    ['decoder.int8.onnx', 11845274, '0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5'],
    ['encoder.int8.onnx', 653312901, '269c3819b33395c9a85b68afa6378d76cb52ccb2f38cb9e657285c23e0a1ebe8'],
  ],
};
const LIGHT: Pack = {
  folder: 'kokoro-int8-multi-lang-v1_0',
  rev: '57adb37fc0e8d4bd430cfc1b8f8c2294945b9af2',
  files: [
    ['tokens.txt', 687, '6ebb6bb288f20f3ae8d004d3c2ca27697da27c037d75e81a60e2a6a663f95425'],
    ['voices.bin', 28200960, '1c5a5b983d3d50d8586d437a51f3faa2da7919ce76a013c081e65671a3447c29'],
    ['espeak-ng-data/phontab', 55796, '886f3fa402cb0ba73d483aa8ad000af47a6b7cc06293c75a97913fba68a530f6'],
    ['espeak-ng-data/phonindex', 39074, '3ca7b8fa3b42624e4b0f152707e7a39245fce569aa99ea47c055d9e622fcf0c4'],
    ['espeak-ng-data/phondata', 550424, '4e0288957874029a8c3c9f41a8f517ad4bf18127046decbdd4b9d1d6807ce3a3'],
    ['espeak-ng-data/intonations', 2040, '3f8af65fd3eda9759a10f021d61361c120871f463515229c925995c7f90918cc'],
    ['espeak-ng-data/en_dict', 166944, '71bd330ba8a2e3e8076e631508208ef49449d6147c17b7bd2b4b1e1468292e35'],
    ['espeak-ng-data/pt_dict', 67817, '7e8398f15fa4a21db39a213381f28ec0d302b22663c644e865abb61a09c1b004'],
    ['espeak-ng-data/es_dict', 49252, '3fa93e251eab80838a2d6207ee58c9c847270a65fe3fae98850e0185b5a2186c'],
    ['espeak-ng-data/lang/gmw/en', 140, '4605d5330801de3641c6e366d15f129ea1f5ffbce8722642aba01ace07ab9c83'],
    ['espeak-ng-data/lang/gmw/en-US', 257, '41534c2a22df5dd4f1052ff9e1a33a3ea7bff5a26b5c02bdad5ba8ddb7524704'],
    ['espeak-ng-data/lang/roa/pt', 95, 'a44060072f790e41912c57b7d52f7b6438c4383e0dabdb052f6fdb7aacc23493'],
    ['espeak-ng-data/lang/roa/pt-BR', 109, '84dd4e34c970fadbe32211eadecfdfaab52432479c0911e43300da88a33398ba'],
    ['espeak-ng-data/lang/roa/es', 63, '966aa015ea5646d79f0ca4807cf5da7339aabd3782b55cfa5eb0d8c3fc8fc588'],
    ['espeak-ng-data/lang/roa/es-419', 167, 'ff0f84457ac40e3bcf61d6de58028312be74e0e6cbc3b742f31b3ce729c2aa0c'],
    ['model.int8.onnx', 114202993, '75635ea3b85a32d00094dcdd61a258aba87c160f7c264c304a7b3ae9d734195e'],
  ],
};
const FULL: Pack = {
  folder: 'kokoro-multi-lang-v1_0',
  rev: 'f7b96bb6bef5c5da4d3aa4f4e0498fbbf62dc78b',
  files: [
    ['tokens.txt', 687, '6ebb6bb288f20f3ae8d004d3c2ca27697da27c037d75e81a60e2a6a663f95425'],
    ['voices.bin', 28200960, '1c5a5b983d3d50d8586d437a51f3faa2da7919ce76a013c081e65671a3447c29'],
    ['espeak-ng-data/phontab', 55796, '886f3fa402cb0ba73d483aa8ad000af47a6b7cc06293c75a97913fba68a530f6'],
    ['espeak-ng-data/phonindex', 39074, '3ca7b8fa3b42624e4b0f152707e7a39245fce569aa99ea47c055d9e622fcf0c4'],
    ['espeak-ng-data/phondata', 550424, '4e0288957874029a8c3c9f41a8f517ad4bf18127046decbdd4b9d1d6807ce3a3'],
    ['espeak-ng-data/intonations', 2040, '3f8af65fd3eda9759a10f021d61361c120871f463515229c925995c7f90918cc'],
    ['espeak-ng-data/en_dict', 166944, '71bd330ba8a2e3e8076e631508208ef49449d6147c17b7bd2b4b1e1468292e35'],
    ['espeak-ng-data/pt_dict', 67817, '7e8398f15fa4a21db39a213381f28ec0d302b22663c644e865abb61a09c1b004'],
    ['espeak-ng-data/es_dict', 49252, '3fa93e251eab80838a2d6207ee58c9c847270a65fe3fae98850e0185b5a2186c'],
    ['espeak-ng-data/lang/gmw/en', 140, '4605d5330801de3641c6e366d15f129ea1f5ffbce8722642aba01ace07ab9c83'],
    ['espeak-ng-data/lang/gmw/en-US', 257, '41534c2a22df5dd4f1052ff9e1a33a3ea7bff5a26b5c02bdad5ba8ddb7524704'],
    ['espeak-ng-data/lang/roa/pt', 95, 'a44060072f790e41912c57b7d52f7b6438c4383e0dabdb052f6fdb7aacc23493'],
    ['espeak-ng-data/lang/roa/pt-BR', 109, '84dd4e34c970fadbe32211eadecfdfaab52432479c0911e43300da88a33398ba'],
    ['espeak-ng-data/lang/roa/es', 63, '966aa015ea5646d79f0ca4807cf5da7339aabd3782b55cfa5eb0d8c3fc8fc588'],
    ['espeak-ng-data/lang/roa/es-419', 167, 'ff0f84457ac40e3bcf61d6de58028312be74e0e6cbc3b742f31b3ce729c2aa0c'],
    ['model.onnx', 325560556, 'b40f62b166ac8164b0627ef48a0b358eda0985e272fb03ef5252e7206305da11'],
  ],
};

/** Tudo que falta baixar pra cada voz. A parte comum vem primeiro: trocar de voz no meio não joga nada fora. */
export function voiceItems(kind: VoiceKind, host = HOST): VoiceItem[] {
  return [HEAR, kind === 'light' ? LIGHT : FULL].flatMap(p => p.files.map(([f, bytes, sum]) =>
    ({ to: `${p.folder}/${f}`, url: `${host}/${p.folder}/resolve/${p.rev}/${f}`, bytes, sum })));
}

// O motor (sherpa-onnx) é baixado junto com a voz, e NÃO vai no instalador: dentro dele está o espeak-ng, que é
// GPL v3, e o Bah é MIT. Aqui fica só o endereço oficial dele no npm, onde uma versão publicada não muda mais.
const ENGINE_VERSION = '1.13.8';   // a 2.x fala sem o espeak-ng: perde o português e pula palavras em inglês
const ENGINES: Record<string, [bytes: number, sum: string]> = {
  'win-x64': [8894875, 'sha512-oZF1c9VPOKtMwn83Bboc5XSWL+76BRoyB3eUuVnCknBKxwSULZU2Foia9VHWzU+n4I12rPsP6z6H9Rp1hD9o8g=='],
  'darwin-arm64': [10047754, 'sha512-FPNgJMgnWVl/KhRTIhG3KL3A4Om63Rn4YKXc9/uHY7SzLcvqLJLc/h7UBWJwduXvv7K18t5NpxHR6XgXn4sjWw=='],
  'darwin-x64': [11191481, 'sha512-7BLRpjM6w4f9W46/nmkmq8lEKUayhebvcpslCVQ+6QN2uReYlZEMDZlSpXMjme+hUFrPfRz8P3UNq8ep/4d19g=='],
  'linux-x64': [11089653, 'sha512-6plnhjagsSeTntCgnlag86hWbs/uZE9Crms1LgOb68/1nKsIQjMd+WG519m+aPwT6TrsBOiEMzrx41t8sL5L5g=='],
  'linux-arm64': [13910679, 'sha512-Tlg7a70b/Wge3OF8IgTHF9jhSVCsLyKQKhwc4BsJ5A+dL/SrFtGBjzuHp4XeLhiiOT7afCxX5PdSn/D4c8Lnuw=='],
};
export const ENGINE_FILE = 'sherpa-onnx.node';
/** null = não existe motor pra este computador. */
export function engineItem(platform: string = process.platform, arch: string = process.arch, host = 'https://registry.npmjs.org'): VoiceItem | null {
  const id = `${platform === 'win32' ? 'win' : platform}-${arch}`, e = ENGINES[id];
  if (!e) return null;
  const name = `sherpa-onnx-${id}`, file = `${name}-${ENGINE_VERSION}`;
  return { to: `engine/${file}.tgz`, url: `${host}/${name}/-/${file}.tgz`, bytes: e[0], sum: e[1], unpack: `engine/${file}` };
}
export const voiceBytes = (kind: VoiceKind): number => voiceItems(kind).reduce((n, i) => n + i.bytes, 0);

const has = (dir: string, ...names: string[]) => names.every(n => fs.existsSync(path.join(dir, n)));
const VOICES_BIN = 54 * 510 * 256 * 4;   // Kokoro 1.0, 54 vozes: noutra versão os números das vozes são outros
const isHear = (d: string) => /parakeet/i.test(d) && has(d, 'encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt');
function speakModels(d: string): string[] {
  if (!has(d, 'voices.bin', 'tokens.txt', 'espeak-ng-data/phontab')) return [];
  try { if (fs.statSync(path.join(d, 'voices.bin')).size !== VOICES_BIN) return []; } catch { return []; }
  return ['model.onnx', 'model.int8.onnx'].filter(m => has(d, m));
}

/** A pasta, as de dentro e as de dentro dessas (com limite: a pessoa pode apontar o disco inteiro). */
function nearby(root: string): string[] {
  const out = [root];
  let level = [root];
  for (let depth = 0; depth < 2; depth++) {
    const next: string[] = [];
    for (const d of level) {
      if (next.length > 500) break;
      try { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory() || e.isSymbolicLink()) next.push(path.join(d, e.name)); } catch { /* sem permissão ou não é pasta */ }
    }
    out.push(...next); level = next;
  }
  return out;
}

export function findVoice(roots: Array<string | undefined>, prefer: VoiceKind = 'full'): Partial<VoiceFiles> {
  const found: Partial<VoiceFiles> = {};
  const speakers: Array<{ dir: string; model: string }> = [];
  for (const root of roots) {
    if (!root) continue;
    for (const d of nearby(root)) {
      if (!found.hear && isHear(d)) found.hear = d;
      for (const model of speakModels(d)) speakers.push({ dir: d, model });
    }
  }
  const pick = speakers.find(s => s.model === (prefer === 'light' ? 'model.int8.onnx' : 'model.onnx')) ?? speakers[0];
  if (pick) { found.speak = pick.dir; found.speakModel = pick.model; }
  return found;
}
export const isComplete = (f: Partial<VoiceFiles>): f is VoiceFiles => !!(f.hear && f.speak && f.speakModel);
