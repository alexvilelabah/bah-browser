// "Veio da internet": a marca que faz o Windows (SmartScreen) e o Mac (Gatekeeper) conferirem um programa
// antes de abrir. O Chromium põe nos downloads dele; o que o Bah grava por conta própria (várias
// conexões, download da IA) precisa pôr também. Sem o endereço: não deixa no disco de onde veio.
import { execFile } from 'child_process';
import fs from 'fs';

export function markFromInternet(file: string): void {
  try {
    if (process.platform === 'win32') {
      const mark = `${file}:Zone.Identifier`;
      try { if (/ZoneId=/.test(fs.readFileSync(mark, 'utf8'))) return; } catch {}
      fs.writeFileSync(mark, '[ZoneTransfer]\r\nZoneId=3\r\n');
    } else if (process.platform === 'darwin') {
      execFile('/usr/bin/xattr', ['-w', 'com.apple.quarantine', `0081;${Math.floor(Date.now() / 1000).toString(16)};Bah;`, file], () => {});
    }
  } catch {}   // pendrive FAT32 não guarda a marca
}
