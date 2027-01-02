// O convite da voz: a esfera pequena acima da caixa de digitar. Clicou, baixa; enquanto baixa ela enche,
// clicar pausa e continua. Pronta, o clique abre a conversa — o microfone nunca liga sozinho.
import React, { useState } from 'react';
import VoiceOrb from './VoiceOrb';
import { getLang, t } from '../i18n';

export interface VoiceSetup {
  supported: boolean; installed: boolean; hidden: boolean;
  sizes: { light: number; full: number };
  job: { kind: 'light' | 'full'; state: 'downloading' | 'paused' | 'error'; done: number; total: number; error?: 'network' | 'space' | 'disk' | 'damaged'; need?: number } | null;
}
const api = () => (window as any).electronAPI;

// A menor baixa 200 MB a menos, mas num processador comum leva quase o triplo do tempo por frase.
const SUGGESTED = 'full' as const;
const OTHER = 'light' as const;

function size(bytes: number): string {
  const n = (v: number, d: number) => v.toLocaleString(getLang(), { maximumFractionDigits: d });
  const [gb, mb] = getLang() === 'ru' ? ['ГБ', 'МБ'] : ['GB', 'MB'];
  return bytes >= 1e9 ? `${n(bytes / 1e9, 1)} ${gb}` : `${n(Math.round(bytes / 1e6), 0)} ${mb}`;
}
const silent = () => 0;

export default function VoiceInvite({ setup, small, onTalk, onClose }: {
  setup: VoiceSetup; small: boolean; onTalk: () => void; onClose: () => void;
}) {
  const [note, setNote] = useState('');
  const { job, installed } = setup;
  const fill = installed ? undefined : job ? job.done / Math.max(1, job.total) : undefined;
  const pct = Math.floor((fill ?? 0) * 100);

  const pick = async () => {
    setNote('');
    const r = await api()?.voicePick?.();
    if (r?.error) setNote(t(`invite.${r.error}`));
  };
  const click = () => {
    setNote('');
    if (installed) onTalk();
    else if (!job) void api()?.voiceGet?.(SUGGESTED);
    else if (job.state === 'downloading') void api()?.voicePause?.();
    else void api()?.voiceGet?.(job.kind);
  };

  const label = installed ? t('invite.ready')
    : !job ? t('invite.title')
    : job.state === 'downloading' ? `${pct}%`
    : job.state === 'paused' ? t('invite.paused').replace('{pct}', String(pct))
    : t(`invite.err.${job.error || 'network'}`).replace('{size}', size(job.need || 0));
  const under = note ? note
    : installed ? ''
    : !job ? t('invite.about').replace('{size}', size(setup.sizes[SUGGESTED]))
    : job.state === 'downloading' ? t('invite.progress').replace('{done}', size(job.done)).replace('{total}', size(job.total))
    : t('invite.resume');

  return (
    <div className={`voice-invite${small ? ' small' : ''}${job?.state === 'error' ? ' failed' : ''}`} data-testid="voice-invite" data-state={installed ? 'ready' : job?.state || 'offer'}>
      <VoiceOrb mood="invite" level={silent} fill={fill} label={label} onClick={click} />
      {under && <div className="voice-invite-under" role={note ? 'alert' : undefined}>{under}</div>}
      {!installed && <div className="voice-invite-row">
        {job ? <button type="button" data-testid="voice-invite-cancel" onClick={() => { void api()?.voiceCancel?.(); }}>{t('invite.cancel')}</button> : <>
          <button type="button" data-testid="voice-invite-other" onClick={() => { setNote(''); void api()?.voiceGet?.(OTHER); }}>{t('invite.light').replace('{size}', size(setup.sizes[OTHER]))}</button>
          <button type="button" data-testid="voice-invite-have" onClick={() => { void pick(); }}>{t('invite.have')}</button>
        </>}
      </div>}
      {!job && <button type="button" className="voice-invite-x" data-testid="voice-invite-x" onClick={onClose} title={t('invite.hide')} aria-label={t('invite.hide')}>✕</button>}
    </div>
  );
}
