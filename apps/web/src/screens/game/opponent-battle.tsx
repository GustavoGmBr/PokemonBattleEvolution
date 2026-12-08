// Treinadores, ginásios, torneios, chefes e a Torre em tempo real.
import { useCallback, useMemo, useRef, useState } from 'react';
import { note, type Arena } from '@pokesim-evolution/engine';
import { getBattleItem } from '@pokesim-evolution/data/battle-data';
import { bossScenery, bossZone, stadiumScenery, wallsOf } from '@/lib/arena-scenery';
import { startOpponentFight, type BossThrows } from '@/lib/arena-wild';
import type { Opponent } from '@/lib/battle/challenges';
import { bossCaptureOdds, speciesName, throwAtBoss } from '@/lib/battle/session';
import type { GameState } from '@/lib/game-state';
import type { JourneySave } from '@/lib/journey-saves';
import { getTrainerSprite } from '@/lib/trainer-sprites';
import { itemName } from '@/lib/training';
import type { ArenaScene, BallOption } from '../arena-view';
import { BattleShell, END_DELAY } from './battle-shell';

type Props = {
  save: JourneySave;
  game: GameState;
  opponent: Opponent;
  onFinish: (settle: (state: GameState) => GameState) => void;
};

const noBalls: readonly BallOption[] = [];
/** Tempo do balanço da bola no chefe. */
const SHAKE_TIME = 900;

export default function OpponentBattle({ save, game, opponent, onFinish }: Props) {
  const [{ fight, backdrop, start }] = useState(() => {
    const boss = opponent.mode === 'chefes';
    const built = startOpponentFight(game, opponent);
    // A arena do chefe tem árvores, pedras e água; a quadra é livre.
    if (boss) built.arena.walls = wallsOf(bossZone(built.theme));
    return { fight: built, backdrop: boss ? bossScenery(built.theme) : stadiumScenery(built.theme), start: game };
  });
  const [result, setResult] = useState<ReturnType<typeof fight.finish> | null>(null);
  const [throws, setThrows] = useState<BossThrows>({ spent: {}, caught: null });
  const [shaking, setShaking] = useState(false);
  const [misses, setMisses] = useState(0);
  const waited = useRef(0);
  const done = useRef(false);
  const foe = opponent.team[0]!;
  const title = opponent.mode === 'chefes' ? `Chefe ${opponent.name} · Nv. ${foe.level}` : `${opponent.title} ${opponent.name}`;

  const setup = useCallback((): ArenaScene => {
    const trainer = getTrainerSprite(save.trainerSprite);
    return {
      arena: fight.arena, foes: fight.looks, shinyTeam: fight.shinyTeam, title, backdrop,
      intro: trainer ? { trainerUrl: trainer.url, trainerName: save.trainer } : null,
    };
  }, [fight]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = (arena: Arena, dt: number, events: Arena['events']) => {
    fight.watch(events);
    for (const text of fight.reward()) note(arena, arena.player, text, 'good');
    if (!arena.outcome || done.current) return;
    waited.current += dt;
    if (waited.current < END_DELAY) return;
    done.current = true;
    setResult(fight.finish());
  };

  const outcome = useMemo(() => result?.settle(start).outcome ?? null, [result, start]);
  const won = result?.battle.result === 'win';
  const tower = opponent.mode === 'torre';
  // Chefe vencido: dá para jogar bolas nele antes de fechar.
  const balls = opponent.mode === 'chefes' && won && !throws.caught
    ? Object.entries(start.progress.bag)
      .map(([name, quantity]) => ({ name, left: quantity - (throws.spent[name] ?? 0) }))
      .filter(({ name, left }) => left > 0 && getBattleItem(name)?.category === 'captura')
    : [];

  const throwBall = (name: string) => {
    if (shaking) return;
    const attempt = throwAtBoss(foe, name, start.collection.team);
    setShaking(true);
    window.setTimeout(() => {
      setShaking(false);
      setThrows((now) => ({ spent: { ...now.spent, [name]: (now.spent[name] ?? 0) + 1 }, caught: attempt.caught ? name : null }));
      if (!attempt.caught) setMisses((count) => count + 1);
    }, SHAKE_TIME);
  };

  const name = speciesName(foe.species);
  return (
    <BattleShell title={title} setup={setup} balls={noBalls} onStep={step}
      leave={<button type="button" disabled title="Não dá para fugir de uma batalha de treinador ou de chefe.">Sem fuga</button>}
      help="WASD ou setas andam; os golpes vão na direção do mouse; 1 a 4 atacam. Shift esquiva. Q e E (ou 5 a 0) trocam de Pokémon. V transforma."
      result={result ? {
        heading: won ? 'Você venceu!' : 'Você perdeu...',
        busy: shaking,
        onContinue: () => onFinish((state) => result.settle(state, throws).state),
        body: <>
          {tower && <li>{won ? 'A corrida continua.' : 'A corrida terminou.'}</li>}
          {outcome && outcome.money > 0 && <li>Você ganhou ₽ {outcome.money.toLocaleString('pt-BR')}.</li>}
          {outcome?.levels.map((entry) => <li key={entry.name}>{entry.name} chegou ao nível {entry.level}.</li>)}
          {outcome?.lost.map((lost) => <li key={lost} className="rt-bad">{lost} foi derrotado e perdido para sempre.</li>)}
          {outcome?.gameOver && <li className="rt-bad">Todos os seus Pokémon foram derrotados. O save será apagado.</li>}
          {outcome && game.progress.mode !== 'permadeath' && <li>Sua equipe foi curada.</li>}
          {balls.length > 0 && misses === 0 && !shaking && <li>{name} está enfraquecido: dá para tentar capturá-lo antes de continuar.</li>}
          {shaking && <li>A bola está balançando…</li>}
          {misses > 0 && !throws.caught && !shaking && <li>{name} escapou {misses === 1 ? 'da bola' : `de ${misses} bolas`}.</li>}
          {throws.caught && <li>{name} foi capturado e vai para o seu time ou PC!</li>}
        </>,
        extra: balls.length > 0 && (
          <div className="rt-balls">
            {balls.map((ball) => (
              <button key={ball.name} type="button" disabled={shaking} onClick={() => throwBall(ball.name)}>
                {itemName(ball.name)} ×{ball.left} · {Math.round(bossCaptureOdds(foe, ball.name, start.collection.team) * 100)}%
              </button>
            ))}
          </div>
        ),
      } : null} />
  );
}
