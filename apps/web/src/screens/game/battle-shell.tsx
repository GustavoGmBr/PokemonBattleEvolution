// A moldura das lutas em tempo real dentro do jogo: cobre a janela, com o campo, o auto battle e o resultado.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Arena } from '@pokesim-evolution/engine';
import { schemeOf } from '@/lib/battle-controls';
import { duckRadio } from '@/lib/radio';
import { updateSettings, useSettings } from '@/lib/settings';
import { ArenaView, type ArenaScene, type BallOption } from '../arena-view';

/** Espera antes de mostrar o resultado, para dar para ver o último golpe ou a bola. */
export const END_DELAY = 1.2;

type Props = {
  title: string;
  setup: () => ArenaScene;
  balls: readonly BallOption[];
  onStep: (arena: Arena, dt: number, events: Arena['events']) => void;
  /** botão de fugir (ou o aviso de que não dá) */
  leave: ReactNode;
  /** o cartão do fim; enquanto não há, a luta corre */
  result: { heading: string; body: ReactNode; extra?: ReactNode; busy?: boolean; onContinue: () => void } | null;
};

export function BattleShell({ title, setup, balls, onStep, leave, result }: Props) {
  const { autoBattle: auto, controls } = useSettings();
  const scheme = schemeOf(controls);
  const done = useRef(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => duckRadio(), []);

  const proceed = () => {
    if (!result || result.busy || done.current) return;
    done.current = true;
    setLeaving(true);
    result.onContinue();
  };

  useEffect(() => {
    if (!result) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.repeat) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      proceed();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // Fora da área do jogo, para cobrir a janela toda (menu e barra do alto inclusive).
  return createPortal(
    <div className="rt-arena rt-battle" role="dialog" aria-modal="true" aria-label={title}>
      <header>
        <h1>{title}</h1>
        <label className="rt-auto">
          <input type="checkbox" checked={auto} onChange={(event) => { updateSettings({ autoBattle: event.target.checked }); event.target.blur(); }} />
          Auto battle (T)
        </label>
        <details className="rt-help">
          <summary>Controles</summary>
          <p><b>{scheme.label}:</b> {scheme.help}{balls.length > 0 && ` ${scheme.ballLabel} lança a bola no desmaiado.`}</p>
        </details>
        {leave}
      </header>
      <div className="rt-battle-body">
        <ArenaView setup={setup} auto={auto} onToggleAuto={() => updateSettings({ autoBattle: !auto })} balls={balls} onStep={onStep}
          paused={!!result} captureKeys endHint={null} />
      </div>
      {result && (
        <div className="rt-result">
          <div>
            <h2>{result.heading}</h2>
            <ul>{result.body}</ul>
            {result.extra}
            <button type="button" autoFocus disabled={result.busy || leaving} onClick={proceed}>Continuar (Enter)</button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
