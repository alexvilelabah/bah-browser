// O que conta como PROGRAMA na hora de baixar: roda código, instala, ou é um disco com um dentro.
const PROGRAM = /\.(?:exe|msi|msix|msixbundle|msp|appx|appxbundle|appinstaller|bat|cmd|scr|com|pif|cpl|msc|reg|inf|lnk|url|hta|application|ps1|js|jse|vbs|vbe|ws|wsf|wsh|jar|xll|iso|img|vhd|vhdx|apk|dmg|pkg|deb|rpm|sh|run|appimage)$/i;

const lastPart = (url: string): string => {
  try { return decodeURIComponent(new URL(url).pathname.split('/').pop() || ''); } catch { return ''; }
};
/** Vale o NOME do arquivo; o endereço só desempata quando o nome não tem extensão. Olhar o endereço inteiro
 *  confundia ".../pdf?de=site.com" com programa. */
export function isProgramDownload(filename: string | undefined, url: string): boolean {
  const name = String(filename || '').trim().replace(/[. ]+$/, '');   // o Windows ignora ponto/espaço no fim
  if (/\.[a-z0-9]{1,12}$/i.test(name) && !/\.(?:bin|dat|download|octet-stream)$/i.test(name)) return PROGRAM.test(name);
  return PROGRAM.test(name) || PROGRAM.test(lastPart(url));
}
