import React from 'react';

export interface ClickRipple {
  id: number;
  x: number;
  y: number;
}

// Sobre a página, só o toque de cada clique da IA. A luz verde em volta e a etiqueta "pensando" saíram a pedido do dono:
// acesas até numa pergunta simples, davam a impressão de que ele estava pesquisando na página.
export default function AgentVisualOverlay({ ripples }: { ripples: ClickRipple[] }) {
  return (
    <div className="agent-overlay" aria-hidden>
      {ripples.map(r => (
        <div key={r.id} className="agent-ripple" style={{ left: r.x, top: r.y }}>
          <div className="ripple-core" />
          <div className="ripple-wave" />
          <div className="ripple-wave delayed" />
        </div>
      ))}
    </div>
  );
}
