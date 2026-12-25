// O AppImage do electron-builder 25 usa um iniciador antigo que exige o FUSE 2, ausente no Ubuntu novo
// (o arquivo não abria com dois cliques). Aqui ele troca pelo iniciador oficial atual, que não precisa dele.
const fs = require('fs');
const crypto = require('crypto');

const TAG = '20251108';
const SHA256 = { x86_64: '2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d' };

// Fim do ELF = onde começa o conteúdo do AppImage.
function elfEnd(b) {
  if (b.readUInt32BE(0) !== 0x7f454c46 || b[4] !== 2) throw new Error('AppImage: not a 64-bit ELF');
  return Number(b.readBigUInt64LE(40)) + b.readUInt16LE(58) * b.readUInt16LE(60);
}

exports.default = async function afterAllArtifactBuild({ artifactPaths }) {
  for (const file of artifactPaths.filter((f) => f.endsWith('.AppImage'))) {
    const old = fs.readFileSync(file);
    const arch = old.readUInt16LE(18) === 62 ? 'x86_64' : null;
    if (!arch) { console.log('[AppImage] arquitetura sem iniciador novo:', file); continue; }
    const at = elfEnd(old);
    if (old.toString('latin1', at, at + 4) !== 'hsqs') throw new Error('AppImage: content not found');
    const res = await fetch(`https://github.com/AppImage/type2-runtime/releases/download/${TAG}/runtime-${arch}`);
    if (!res.ok) throw new Error(`AppImage runtime: HTTP ${res.status}`);
    const runtime = Buffer.from(await res.arrayBuffer());
    if (crypto.createHash('sha256').update(runtime).digest('hex') !== SHA256[arch]) throw new Error('AppImage runtime: wrong checksum');
    fs.writeFileSync(file, Buffer.concat([runtime, old.subarray(at)]));
    fs.chmodSync(file, 0o755);
    console.log('[AppImage] iniciador novo em', file);
  }
  return [];
};
