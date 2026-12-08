// A luta contra um selvagem em tempo real, por cima do mapa.
import { useCallback, useMemo, useRef, useState } from 'react';
import { note, type Arena } from '@pokesim-evolution/engine';
import { getBattleItem } from '@pokesim-evolution/data/battle-data';
import { getPokemon } from '@pokesim-evolution/data/pokedex';
import { getWildMap, type WildMapId } from '@pokesim-evolution/data/wild-maps';
import { wildScenery } from '@/lib/arena-scenery';
import { startWildFight } from '@/lib/arena-wild';
import type { GameState } from '@/lib/game-state';
import type { JourneySave } from '@/lib/journey-saves';
import { getTrainerSprite } from '@/lib/trainer-sprites';
import { itemName } from '@/lib/training';
import type { WildEncounter } from '@/lib/wild';
import type { ArenaScene, BallOption } from '../arena-view';
import { BattleShell, END_DELAY } from './battle-shell';

type Props = {
  save: JourneySave;
  game: GameState;
  encounter: WildEncounter;
  map: WildMapId;
  /** onde o jogador estava no mapa, em tiles */
  spot: { x: number; y: number };
  onFinish: (settle: (state: GameState) => GameState) => void;
};

/** Espera até poder tentar fugir de novo. */
const FLEE_WAIT = 3;

export default function RealtimeBattle({ save, game, encounter, map, spot, onFinish }: Props) {
  // A luta é montada uma vez; o que mudar no save durante ela não a recomeça.
  const [{ fight, backdrop, start }] = useState(() => {
    const scenery = wildScenery(map, spot.x, spot.y, encounter.horde?.length ?? 1);
    return { fight: startWildFight(game, encounter, { walls: scenery?.walls }), backdrop: scenery?.backdrop, start: game };
  });
  const [result, setResult] = useState<ReturnType<typeof fight.finish> | null>(null);
  const [standing, setStanding] = useState(true);
  const ballsNow = (): BallOption[] => Object.entries(fight.balls())
    .filter(([name]) => getBattleItem(name)?.category === 'captura')
    .map(([name, count]) => ({ id: name, label: itemName(name), count }));
  const [balls, setBalls] = useState(ballsNow);
  const [cooling, setCooling] = useState(0);
  const wait = useRef(0);
  const waited = useRef(0);
  const done = useRef(false);
  const name = getPokemon(encounter.species)?.displayName ?? `Espécie ${encounter.species}`;
  const title = `${encounter.horde ? `Horda de ${name}` : name} · Nv. ${encounter.level} · ${getWildMap(map).name}`;

  const setup = useCallback((): ArenaScene => {
    const trainer = getTrainerSprite(save.trainerSprite);
    return {
      arena: fight.arena, foes: fight.looks, shinyTeam: fight.shinyTeam, title, backdrop,
      intro: trainer ? { trainerUrl: trainer.url, trainerName: save.trainer } : null,
    };
  }, [fight]); // eslint-disable-line react-hooks/exhaustive-deps

  const end = () => {
    if (done.current) return;
    done.current = true;
    setResult(fight.finish());
  };

  const flee = () => {
    if (done.current || wait.current > 0) return;
    if (fight.tryFlee()) { end(); return; }
    note(fight.arena, fight.arena.player, 'Não conseguiu fugir!', 'bad');
    wait.current = FLEE_WAIT;
    setCooling(FLEE_WAIT);
  };

  const step = (arena: Arena, dt: number, events: Arena['events']) => {
    fight.watch(events);
    for (const text of fight.reward()) note(arena, arena.player, text, 'good');
    if (wait.current > 0) {
      wait.current = Math.max(0, wait.current - dt);
      setCooling(Math.ceil(wait.current));
    }
    const left = ballsNow();
    if (left.some((ball, i) => ball.count !== balls[i]?.count)) setBalls(left);
    const up = arena.foes.some((foe) => foe.body.hp > 0);
    if (up !== standing) setStanding(up);
    // Acaba sozinha quando a arena decide, ou quando só restam desmaiados e não há mais bola.
    const stuck = !up && !arena.ball && left.every((ball) => !ball.count);
    if (!arena.outcome && !stuck) { waited.current = 0; return; }
    waited.current += dt;
    if (waited.current >= END_DELAY) end();
  };

  const outcome = useMemo(() => result?.settle(start).outcome ?? null, [result, start]);
  const heading = result?.battle.result === 'win' ? 'Você venceu!' : result?.battle.result === 'captured' ? 'Captura feita!'
    : result?.battle.result === 'fled' ? 'Você saiu da luta.' : 'Você perdeu...';

  return (
    <BattleShell title={title} setup={setup} balls={balls} onStep={step}
      leave={<button type="button" disabled={!!result || (standing && cooling > 0)} onClick={(event) => { event.currentTarget.blur(); if (standing) flee(); else end(); }}>
        {!standing ? 'Ir embora' : cooling > 0 ? `Fugir (${cooling} s)` : 'Fugir'}
      </button>}
      help="WASD ou setas andam; os golpes vão na direção do mouse; 1 a 4 atacam. Shift esquiva. Q e E (ou 5 a 0) trocam de Pokémon. V transforma. F lança a bola no desmaiado."
      result={result && outcome ? {
        heading,
        onContinue: () => onFinish((state) => result.settle(state).state),
        body: <>
          {outcome.caughtAll.map((pokemon) => <li key={pokemon.uid}>{getPokemon(pokemon.species)?.displayName ?? name} foi para o seu time ou PC.</li>)}
          {outcome.problem && <li className="rt-bad">{outcome.problem}</li>}
          {outcome.money > 0 && <li>Você ganhou ₽ {outcome.money.toLocaleString('pt-BR')}.</li>}
          {outcome.drops.length > 0 && <li>Itens encontrados: {outcome.drops.map(([item, quantity]) => `${quantity}× ${itemName(item)}`).join(', ')}.</li>}
          {outcome.levels.map((entry) => <li key={entry.name}>{entry.name} chegou ao nível {entry.level}.</li>)}
          {outcome.fainted.length > 0 && game.progress.mode !== 'permadeath' && <li>Desmaiados: {outcome.fainted.join(', ')}. Cure-os no Centro Pokémon ou no mapa.</li>}
          {outcome.lost.map((lost) => <li key={lost} className="rt-bad">{lost} foi derrotado e perdido para sempre.</li>)}
          {outcome.gameOver && <li className="rt-bad">Todos os seus Pokémon foram derrotados. O save será apagado.</li>}
          {result.battle.result === 'fled' && <li>{fight.horde && outcome.caughtAll.length ? 'O restante da horda foi embora.' : fight.horde ? 'A horda continua no mapa.' : 'O Pokémon continua no mapa.'}</li>}
        </>,
      } : null} />
  );
}
