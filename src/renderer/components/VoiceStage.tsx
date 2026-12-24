import React from 'react';
import VoiceOrb, { type OrbMood } from './VoiceOrb';
import { t } from '../i18n';

/** Conversa por voz em tela cheia no painel: tudo escuro e só a esfera, que se mexe com a fala. */
export default function VoiceStage({ mood, level, spectrum, onTap, onStop, onChat, onOff }: {
  mood: OrbMood; level: () => number; spectrum: (bands: Float32Array) => void; onTap: () => void; onStop?: () => void; onChat: () => void; onOff: () => void;
}) {
  return (
    <div className="voice-stage" data-testid="voice-stage">
      <VoiceOrb big mood={mood} level={level} spectrum={spectrum} label={t(`orb.${mood}`)} onClick={onTap} />
      <div className="voice-stage-row">
        <button type="button" data-testid="voice-stage-chat" onClick={onChat}>{t('stage.chat')}</button>
        {onStop && <button type="button" data-testid="voice-stage-stop" onClick={onStop}>{t('stage.stop')}</button>}
        <button type="button" data-testid="voice-stage-off" onClick={onOff}>{t('stage.off')}</button>
      </div>
    </div>
  );
}
