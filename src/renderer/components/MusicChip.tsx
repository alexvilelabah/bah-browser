import React from 'react';
import type { Music } from '../music';
import type { MusicOrder } from '../../shared/music-request';
import { t } from '../i18n';

/** O que está tocando, na barra de cima. Só aparece com música. */
export default function MusicChip({ music, onOrder, onReveal }: { music: Music; onOrder: (o: MusicOrder) => void; onReveal: () => void }) {
  const icon = (d: string) => <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>;
  return (
    <div className={`music-chip${music.playing ? ' on' : ''}`} data-testid="music">
      <button className="music-name" onClick={onReveal} disabled={music.finding} title={`${music.name}\n${t('music.reveal')}`}>
        <i aria-hidden="true"><b /><b /><b /></i><span>{music.finding ? t('music.finding') : music.name}</span>
      </button>
      <button onClick={() => onOrder(music.playing ? 'pause' : 'resume')} disabled={music.finding} title={t(music.playing ? 'music.pause' : 'music.resume')}>
        {icon(music.playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l14 8-14 8z')}
      </button>
      <button onClick={() => onOrder('next')} disabled={music.finding} title={t('music.next')}>{icon('M5 4l11 8-11 8zM17 4h3v16h-3z')}</button>
      <button onClick={() => onOrder('close')} title={t('music.close')}>{icon('M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z')}</button>
    </div>
  );
}
