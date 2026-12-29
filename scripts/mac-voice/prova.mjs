// Prova da conversa por voz num computador sem ninguém na frente (o Mac do GitHub): instala a voz como a pessoa
// instalaria, toca uma frase gravada no lugar do microfone e confere o que o Bah entendeu e o que ele falou.
// Uso: node scripts/mac-voice/prova.mjs <programa> <pasta-do-perfil> <pasta-das-provas> [argumento do programa]
import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , APP, PROFILE, OUT, ...EXTRA] = process.argv;
const HERE = path.dirname(fileURLToPath(import.meta.url)), PORT = 9377, AI = 8099;
const wait = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(PROFILE, { recursive: true });
const results = [];
const check = (name, ok, more = '') => { results.push([ok, name]); console.log(`${ok ? 'PASSOU' : 'FALHOU'}  ${name}${more ? `  (${more})` : ''}`); };

// Uma "IA" de mentira: responde sempre a mesma coisa. Aqui quem está em prova é a voz.
const ANSWER = 'A capital da Austrália é Camberra. Quer saber mais?';
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/wav/')) { res.setHeader('access-control-allow-origin', '*'); res.setHeader('content-type', 'audio/wav'); return res.end(fs.readFileSync(path.join(HERE, path.basename(u.pathname)))); }
  if (u.pathname === '/pagina') { res.setHeader('content-type', 'text/html; charset=utf-8'); return res.end('<title>Prova</title><h1>Prova da voz</h1>'); }
  if (u.pathname.endsWith('/models')) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ object: 'list', data: [{ id: 'prova', object: 'model' }] })); }
  let body = '';
  req.on('data', d => { body += d; }).on('end', () => {
    let q = {}; try { q = JSON.parse(body); } catch {}
    const all = (q.messages || []).map(m => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n');
    const text = /"action"/.test(all) ? JSON.stringify({ thought: '', action: 'report', summary: ANSWER }) : /ONE label|ONLY the word/i.test(all) ? 'CHAT' : /\bYES\b[\s\S]{0,40}\bNO\b/.test(all) ? 'YES' : ANSWER;
    if (q.stream) {
      res.setHeader('content-type', 'text/event-stream');
      res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text } }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\n`);
      return res.end('data: [DONE]\n\n');
    }
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }));
  });
}).listen(AI, '127.0.0.1');

const log = fs.createWriteStream(path.join(OUT, 'bah.log')); let said = '';
const args = [...EXTRA, `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`];
// Um .app abre pelo próprio macOS, como no clique da pessoa: aberto direto daqui, quem responderia pelas permissões
// (microfone) seria este terminal, e não o Bah.
const bundle = APP.endsWith('.app'), mac = process.platform === 'darwin';
let app = null, gone = null, times = 0, appLog = '';
function launch(byMac = bundle) {
  gone = null;
  if (byMac) {
    appLog = path.join(OUT, `app-${++times}.log`); fs.writeFileSync(appLog, '');
    app = spawn('/usr/bin/open', ['-W', '-n', '-a', APP, '--stdout', appLog, '--stderr', appLog, '--args', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  } else app = spawn(bundle ? path.join(APP, 'Contents/MacOS/Bah') : APP, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  for (const x of [app.stdout, app.stderr]) x.on('data', d => { said += d; log.write(d); });
  const me = app; me.on('exit', (c, x) => { if (app === me) gone = `${c ?? x}`; });
}
const sh = (cmd, ms = 30000) => { try { return execFileSync('/bin/bash', ['-c', cmd], { timeout: ms, maxBuffer: 1 << 26 }).toString().trim(); } catch (e) { return `erro: ${String(e.stderr || e.message).slice(0, 300)}`; } };
async function quit() {
  const old = app; app = null;
  if (bundle) {
    // Fechado de verdade: enquanto o anterior está saindo, um segundo Bah só entrega o recado a ele e fecha.
    sh(`pkill -f "user-data-dir=${PROFILE}"; for i in $(seq 20); do pgrep -f "user-data-dir=${PROFILE}" >/dev/null || exit 0; sleep 0.5; done; pkill -9 -f "user-data-dir=${PROFILE}"; sleep 1; true`);
  }
  old?.kill(); await wait(1500);
  if (appLog) { said += fs.readFileSync(appLog, 'utf8'); appLog = ''; }
}
/** Responde a janelinha do microfone do macOS, como a pessoa faria. Só existe nesta máquina de teste, que é apagada no fim. */
async function answerMac(yes) {
  const script = `tell application "System Events"
    set seen to ""
    repeat 15 times
      repeat with p in (every process whose name is "UserNotificationCenter")
        repeat with w in windows of p
          set seen to seen & "[janela]"
          repeat with e in (entire contents of w)
            try
              if class of e is button then
                set n to (name of e) as text
                set seen to seen & n & "|"
                if n is in {${yes ? '"Allow", "OK"' : '"Don’t Allow", "Don\'t Allow"'}} then
                  click e
                  return "respondi " & n
                end if
              end if
            end try
          end repeat
        end repeat
      end repeat
      delay 0.6
    end repeat
    return "não achei: " & seen
  end tell`;
  try { return execFileSync('/usr/bin/osascript', ['-e', script], { timeout: 60000 }).toString().trim(); } catch (e) { return 'erro: ' + String(e.stderr || e.message).slice(0, 300); }
}
/** O que o macOS decidiu sobre o microfone. */
const tcc = name => fs.writeFileSync(path.join(OUT, name), sh(`ps ax | grep -i "[N]otificationCenter\\|[t]ccd"; /usr/bin/log show --last 2m --style compact --info --predicate 'subsystem == "com.apple.TCC" AND (eventMessage CONTAINS[c] "vilelalab" OR eventMessage CONTAINS[c] "prompt" OR eventMessage CONTAINS[c] "kTCCServiceMicrophone")' | tail -400`, 90000));
setTimeout(() => { check('terminou no tempo', false); screen('preso'); fs.writeFileSync(path.join(OUT, 'resultado.txt'), 'PRESO'); process.exit(1); }, 11 * 60000).unref();

async function connect() {
  for (let i = 0; i < 90; i++) {
    if (gone !== null) throw new Error(`o Bah fechou (${gone})`);
    const list = await fetch(`http://127.0.0.1:${PORT}/json`).then(r => r.json()).catch(() => []);
    const t = list.find(x => /renderer\/index\.html/.test(x.url) && x.webSocketDebuggerUrl);
    if (t) {
      const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
      let id = 0; const waiting = {};
      ws.onmessage = e => { const m = JSON.parse(e.data); if (m.method === 'Runtime.consoleAPICalled') log.write(`[tela] ${m.params.args.map(a => a.value ?? a.description).join(' ')}\n`); waiting[m.id]?.(m.result || m.error); };
      const call = (method, params = {}) => new Promise(r => { waiting[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
      const js = async expression => { const r = await Promise.race([call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }), wait(90000).then(() => ({ result: { value: 'TRAVOU' } }))]); return r.result?.value ?? r.exceptionDetails?.exception?.description; };
      await call('Runtime.enable');
      return { js, shot: async n => { const s = await call('Page.captureScreenshot', { format: 'png' }); if (s.data) fs.writeFileSync(path.join(OUT, `${n}.png`), Buffer.from(s.data, 'base64')); } };
    }
    await wait(1000);
  }
  throw new Error('a tela do Bah não apareceu');
}
const screen = n => { if (process.platform === 'darwin') try { execFileSync('/usr/sbin/screencapture', ['-x', path.join(OUT, `${n}.png`)], { timeout: 15000 }); } catch (e) { console.log('sem foto da tela:', e.message.slice(0, 120)); } };
const wav = (b64, rate) => { const d = Buffer.from(b64, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); return Buffer.concat([h, d]); };

launch();
try {
  let u = await connect();
  await u.js(`localStorage.setItem('localSettings', ${JSON.stringify(JSON.stringify({ enabled: true, provider: 'openai-compatible', baseUrl: `http://127.0.0.1:${AI}/v1`, model: 'prova', authKey: '' }))}); localStorage.setItem('uiLang','pt'); location.reload()`);
  await wait(6000); u = await connect();
  console.log('computador:', process.platform, process.arch, '| aparelhos de som:', await u.js(`navigator.mediaDevices.enumerateDevices().then(d=>d.map(x=>x.kind+':'+(x.label||'?')).join(', '))`));

  // 1. A voz é oferecida e instalada pelo caminho da pessoa.
  let setup = JSON.parse(await u.js(`window.electronAPI.voiceSetup().then(JSON.stringify)`));
  check('a voz é oferecida neste computador', !!setup?.supported);
  const t0 = Date.now();
  if (!setup.installed) {
    await u.js(`void window.electronAPI.voiceGet('full')`);
    for (let i = 0; i < 1500 && !setup.installed && setup.job?.state !== 'error'; i++) { await wait(1000); setup = JSON.parse(await u.js(`window.electronAPI.voiceSetup().then(JSON.stringify)`)); }
  }
  check('baixou e instalou', setup.installed, `${Math.round((Date.now() - t0) / 1000)} s${setup.job ? ' ' + JSON.stringify(setup.job) : ''}`);

  // Os botões da janela: no Mac são os três coloridos, à esquerda, sem cobrir a aba e sem os do Windows repetidos.
  await u.js(`[...document.querySelectorAll('button')].filter(b=>/Começar a usar/.test(b.innerText)).forEach(b=>b.click())`);
  for (let i = 0; i < 3; i++) { await u.js(`document.querySelector('.new-tab-btn, .tab-new, [data-testid=new-tab]')?.click()`); await wait(500); }
  const bar = JSON.parse(await u.js(`JSON.stringify({left:Math.round(document.querySelector('.tab-bar').getBoundingClientRect().left),tabs:document.querySelectorAll('.tab').length,win:!!document.querySelector('.window-controls')})`));
  check('botões da janela sem cobrir a aba', mac ? bar.left >= 74 && !bar.win : bar.left < 10 && bar.win, JSON.stringify(bar));
  await wait(1500); screen('botoes');
  if (mac) {
    await u.js(`document.documentElement.requestFullscreen()`); await wait(4000); screen('tela-cheia');
    check('tela cheia: as abas usam o canto', +(await u.js(`document.querySelector('.tab-bar').getBoundingClientRect().left`)) < 10);
    await u.js(`document.exitFullscreen()`); await wait(4000); screen('voltou-da-tela-cheia');
    check('saiu da tela cheia: o espaço volta', +(await u.js(`document.querySelector('.tab-bar').getBoundingClientRect().left`)) >= 74);
  }

  // 2. O microfone de verdade, pelo botão da voz: o macOS pergunta; primeiro a pessoa diz não, depois diz sim.
  const mood = () => u.js(`(document.querySelector('.voice-stage .voice-orb')||{className:'desligada'}).className`);
  const until = async (ok, s) => { const t = Date.now(); for (let v; Date.now() - t < s * 1000; await wait(300)) { v = await ok(); if (v) return ((Date.now() - t) / 1000).toFixed(1); } return null; };
  const press = () => u.js(`document.querySelector('[data-testid=voice-chat]').click()`);
  let byMac = bundle;
  if (bundle) {
    await press(); await wait(3000); screen('pergunta-do-mac');
    tcc('macos-microfone.log');
    const no = await answerMac(false); console.log('disse não:', no);
    const told = () => u.js(`(document.body.innerText.match(/[^\\n]*(?:usar o microfone|Permission denied)[^\\n]*/)||[''])[0]`);
    const took = await until(told, 20);
    check('disse não ao microfone: explica o que fazer', /Ajustes do Sistema/.test(await told()), `${took} s: ${await told()}`);
    await wait(500); screen('disse-nao');
    byMac = /respondi/.test(no);
    await quit();
    try { console.log(execFileSync('/usr/bin/tccutil', ['reset', 'Microphone', 'com.vilelalab.bah']).toString().trim()); } catch (e) { console.log('tccutil:', e.message.slice(0, 160)); }
    if (!byMac) console.log('sem conseguir responder a janelinha: a conversa vai aberta pelo terminal, que já tem a permissão');
    launch(byMac); u = await connect(); await wait(5000);
    if (byMac) {
      await press(); await wait(3000);
      console.log('disse sim:', await answerMac(true)); tcc('macos-microfone-2.log');
      const on = await until(async () => /listening/.test(await mood()), 60);
      check('disse sim ao microfone: a voz liga com o microfone de verdade', !!on, `${on} s`);
      await wait(1000); screen('disse-sim');
      await u.js(`document.querySelector('[data-testid=voice-stage-off]')?.click()`); await wait(1000);
    }
  } else console.log('microfone de verdade:', await u.js(`Promise.race([navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{s.getTracks().forEach(t=>t.stop());return 'abriu'},e=>e.name+': '+e.message),new Promise(r=>setTimeout(()=>r('sem resposta em 8 s'),8000))])`));

  // 3. A conversa, com a frase gravada no lugar do microfone.
  await u.js(`(async()=>{const c=new AudioContext(),mic=c.createGain();await c.resume();
    const hb=c.createBuffer(1,c.sampleRate*2,c.sampleRate),d=hb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*0.0012;const h=c.createBufferSource();h.buffer=hb;h.loop=true;h.connect(mic);h.start();
    window.__out=[];const st=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...a){if(!this.__mine&&this.buffer&&this.buffer.sampleRate===24000&&this.buffer.duration>.3){const x=this.buffer.getChannelData(0),b=new Uint8Array(x.length*2),v=new DataView(b.buffer);for(let i=0;i<x.length;i++)v.setInt16(i*2,Math.max(-1,Math.min(1,x[i]))*32000,true);let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));window.__out.push(btoa(s))}return st.apply(this,a)};
    navigator.mediaDevices.getUserMedia=async()=>{const o=c.createMediaStreamDestination();mic.connect(o);return o.stream};
    window.__say=async f=>{const b=await c.decodeAudioData(await (await fetch('http://127.0.0.1:${AI}/wav/'+f)).arrayBuffer());const s=c.createBufferSource();s.__mine=1;s.buffer=b;s.connect(mic);s.start();return b.duration};return c.state})()`);
  await u.js(`document.querySelector('[data-testid=voice-chat]').click()`);
  const t1 = Date.now(); let on = false;
  for (let i = 0; i < 150 && !on; i++) { await wait(400); on = await u.js(`!!document.querySelector('.voice-orb.listening')`); }
  check('a voz liga', on, `${((Date.now() - t1) / 1000).toFixed(1)} s`);
  console.log('quadros por segundo:', await u.js(`new Promise(r=>{let n=0;const t=performance.now(),f=()=>{n++;performance.now()-t<2000?requestAnimationFrame(f):r(Math.round(n/2))};requestAnimationFrame(f);setTimeout(()=>r('parado: '+n+' em 4 s'),4000)})`), await u.js('document.visibilityState'));
  await u.shot('1-ouvindo');
  const words = by => u.js(`[...document.querySelectorAll('[data-testid=voice-words-${by}] p:not(.leaving)')].map(p=>p.innerText).join(' / ')`);
  for (const [file, expect] of [['pergunta.wav', /capital da austr[aá]lia/i], ['conta.wav', /(?:2|dois) (?:mais|\+) (?:2|dois)/i]]) {
    const before = +await u.js('window.__out.length'); let mine = '', live = 0, bah = '', shots = 0, quiet = 0, n = before;
    await u.js(`window.__say('${file}')`);
    for (let i = 0; i < 200; i++) {
      await wait(150);
      const m = await words('me'), b = await words('bah');
      if (m && m !== mine) { mine = m; live++; if (live === 3) await u.shot(`2-falando-${file}`); }
      if (b && b !== bah) { bah = b; if (!shots++) { await wait(700); await u.shot(`3-respondendo-${file}`); } }
      const k = +await u.js('window.__out.length'); if (k !== n) { n = k; quiet = 0; } else if (++quiet > 40 && k > before) break;
    }
    check(`${file}: entendeu a frase`, expect.test(mine), mine);
    check(`${file}: as palavras foram aparecendo`, live > 1, `${live} mudanças`);
    const out = JSON.parse(await u.js(`JSON.stringify(window.__out.slice(${before}))`));
    out.forEach((b, i) => fs.writeFileSync(path.join(OUT, `falou-${file.replace('.wav', '')}-${i}.wav`), wav(b, 24000)));
    // Ouve o que ele mesmo falou, com o mesmo ouvido: som mudo ou chiado não passa.
    const heard = await u.js(`(async()=>{let all='';for(const b of window.__out.slice(${before})){const r=atob(b),n=r.length/2,v=new DataView(Uint8Array.from(r,c=>c.charCodeAt(0)).buffer),o=new OfflineAudioContext(1,Math.ceil(n*16000/24000),16000),bf=o.createBuffer(1,n,24000),d=bf.getChannelData(0);for(let i=0;i<n;i++)d[i]=v.getInt16(i*2,true)/32000;const s=o.createBufferSource();s.__mine=1;s.buffer=bf;s.connect(o.destination);s.start();const y=await o.startRendering();const t=await window.electronAPI.voiceWrite(y.getChannelData(0));all+=' '+(t?.text||t?.error||'?')}return all.trim()})()`);
    check(`${file}: falou e dá para entender`, /camberra|canberra/i.test(heard), `${out.length} frases: ${heard}`);
  }
  await u.shot('4-fim'); screen('tela-inteira');
  check('desliga', await u.js(`(async()=>{document.querySelector('[data-testid=voice-stage-off]').click();await new Promise(r=>setTimeout(r,800));return !document.querySelector('[data-testid=voice-stage]')})()`));

} catch (e) { check('chegou até o fim', false, String(e?.stack || e).slice(0, 500)); screen('erro'); }
await quit();
console.log('\ntempos:\n' + said.split('\n').filter(l => /\[Voice\]/.test(l)).join('\n'));
fs.writeFileSync(path.join(OUT, 'resultado.txt'), results.map(([ok, n]) => `${ok ? 'PASSOU' : 'FALHOU'}  ${n}`).join('\n'));
process.exit(results.every(r => r[0]) ? 0 : 1);
