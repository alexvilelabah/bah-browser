import React from 'react';
import VoiceOrb, { type OrbMood } from './VoiceOrb';
import { VoiceWords, useSpoken, type WordsFrom } from './VoiceWords';
import { t } from '../i18n';

/** Conversa por voz em tela cheia no painel: tudo escuro, o anel que se mexe com a fala, e as palavras em volta dele. */
export default function VoiceStage({ mood, level, spectrum, words, onTap, onStop, onChat, onOff }: {
  mood: OrbMood; level: () => number; spectrum: (bands: Float32Array) => void; words?: WordsFrom; onTap: () => void; onStop?: () => void; onChat: () => void; onOff: () => void;
}) {
  const { bah, me } = useSpoken(words);
  return (
    <div className="voice-stage" data-testid="voice-stage">
      <VoiceWords by="bah" pages={bah} />
      <VoiceOrb big mood={mood} level={level} spectrum={spectrum} label={t(`orb.${mood}`)} onClick={onTap} />
      <VoiceWords by="me" pages={me} />
      {/* Que está ouvindo, o anel e as palavras já mostram. */}
      {mood !== 'listening' && mood !== 'hearing' && <div className={`voice-stage-state ${mood}`} aria-hidden="true">{t(`orb.${mood}`)}</div>}
      <div className="voice-stage-row">
        <button type="button" data-testid="voice-stage-chat" onClick={onChat}>{t('stage.chat')}</button>
        {onStop && <button type="button" data-testid="voice-stage-stop" onClick={onStop}>{t('stage.stop')}</button>}
        <button type="button" data-testid="voice-stage-off" onClick={onOff}>{t('stage.off')}</button>
      </div>
    </div>
  );
}
