import { test } from 'node:test';
import assert from 'node:assert';
import { isProgramDownload } from '../../src/shared/program-files.ts';

const U = 'https://site.com/';
test('programa é programa, com ou sem disfarce', () => {
  for (const n of ['setup.exe', 'foto.jpg.exe', 'SETUP.EXE', 'setup.exe.', 'setup.exe ', 'a.msi', 'a.msix', 'a.iso', 'a.dmg', 'a.sh', 'a.reg', 'a.lnk']) assert.ok(isProgramDownload(n, U), n);
  assert.ok(isProgramDownload('', U + 'app/setup.exe?token=1'));
  assert.ok(isProgramDownload('download.bin', U + 'setup.exe'));
});
test('arquivo comum não vira pergunta por causa do endereço', () => {
  for (const [n, u] of [['conta.pdf', U + 'ver?de=https://outro.com'], ['foto.jpg', 'https://get.sh/foto.jpg'], ['', U + 'foto.jpg?x=a.exe'], ['musica.mp3', U + 'setup.exe'], ['', 'https://site.com']]) assert.ok(!isProgramDownload(n, u), `${n} ${u}`);
});
