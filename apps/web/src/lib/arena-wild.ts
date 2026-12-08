// Ponte entre o jogo e a arena: monta a luta com a equipe de verdade (selvagens, treinadores, ginásios, chefes e Torre),
// dá a experiência a cada desmaio e transforma o fim da arena no resultado que o save já sabe gravar.
import {
  AILMENT_TIME, arenaMoves, gmaxUltimate, zUltimate, boosted, has, HP_SCALE, ITEMS, newArena, standing, type Arena, type FighterSetup, type FormSetup, type Loadout, type Walls,
} from '@pokesim-evolution/engine';
import { battleMoves, getBattleSpecies, typeChart, type TypeName } from '@pokesim-evolution/data/battle-data';
import { getPokemon } from '@pokesim-evolution/data/pokedex';
import { isAreaMove } from './battle/area';
import { attemptCapture } from './battle/capture';
import { circuits, completeOpponent, type Opponent } from './battle/challenges';
import { awardFoeExp, type BattleEvent, type BattleState, type Combatant } from './battle/engine';
import { rngFrom } from './battle/rng';
import { battleContext, keepBoss, settleBattle, startHordeBattle, startOpponentBattle, startWildBattle, type BattleOutcome, foeFormLevel } from './battle/session';
import { availableForms, formStats, type BattleForm } from './battle/transform';
import { effectiveness } from './battle/typechart';
import { everyMove, loadoutOf } from './arena-modes';
import { catchBonusOf, luckyEggOf } from './charms';
import type { GameState } from './game-state';
import type { Bag } from './journey-saves';
import { captureAttemptsOf, researchXpMultiplier } from './research';
import { bodyRadius } from './sprite-fit';
import { finishFight } from './tower';
import { formOf, localFormSprite } from './training';
import { levelCapOf, type WildEncounter } from './wild';

/** Os seguidores de uma horda aguentam menos: o perigo é o número. */
const FOLLOWER_BULK = 0.6;
/** O chefe é um só: aguenta muito mais, é maior e não cai com golpe de nocaute. */
const BOSS = { bulk: 6, grow: 1.6, unyielding: true } as const;
/** HP (na escala do jogo) que a Super Poção do treinador adversário devolve. */
const TRAINER_POTION = 50;

type Extra = { bulk?: number; grow?: number; unyielding?: boolean };

const radiusOf = (look: string, grow = 1) => Math.min(2, bodyRadius(look) * grow);

function setupOf(c: Combatant, extra: Extra = {}): FighterSetup {
  const species = getBattleSpecies(c.speciesId)!;
  const form = c.form ? formOf({ species: c.speciesId, form: c.form }) : undefined;
  const look = (form && localFormSprite(form.name)) ?? getPokemon(c.speciesId)!.sprite;
  return {
    level: c.level, types: c.types, stats: c.stats, baseSpeed: (form?.baseStats ?? species.baseStats).spe,
    radius: radiusOf(look, extra.grow), look, name: c.name, bulk: extra.bulk, unyielding: extra.unyielding,
  };
}

/** O combatente já transformado na forma de batalha. */
function formSetup(c: Combatant, form: BattleForm, extra: Extra = {}): FighterSetup {
  const look = localFormSprite(form.name) ?? getPokemon(c.speciesId)!.sprite;
  return {
    level: c.level, types: form.types, stats: formStats(c, form.baseStats, form.kind), baseSpeed: form.baseStats.spe,
    radius: radiusOf(look, extra.grow), look,
    name: c.nicknamed ? c.name : form.displayName, bulk: extra.bulk, unyielding: extra.unyielding,
  };
}

const formsOf = (c: Combatant): FormSetup[] =>
  availableForms({ ...c, hp: 1 }).map((form) => {
    const setup = formSetup(c, form);
    return { name: form.name, label: form.displayName, kind: form.kind, setup, ultimate: gmaxUltimate(form.name, movesOf(c), setup.stats) };
  });

function movesOf(c: Combatant): Loadout[] {
  const names = c.moves.map((slot) => slot.name).filter((name) => arenaMoves.has(name));
  return (names.length ? names : ['tackle']).map(loadoutOf);
}

/** O Z-move que ele leva: dos liberados que combinam com os tipos, o mais forte (empate: o último liberado). */
function zOf(c: Combatant, unlocked: readonly string[] = []): Loadout | undefined {
  const moves = movesOf(c);
  return unlocked.filter((type) => (c.types as readonly string[]).includes(type)).reverse()
    .flatMap((type) => zUltimate(type, moves, c.stats) ?? [])
    .sort((a, b) => b.data.power - a.data.power)[0];
}
const memberOf = (game: GameState) => (c: Combatant) => ({
  setup: setupOf(c), moves: movesOf(c), forms: formsOf(c),
  ultimate: zOf(c, game.collection.team.find((pokemon) => pokemon.uid === c.ref)?.zMoves),
});
const matchup = (type: string, defender: readonly string[]) => effectiveness(typeChart, type as TypeName, defender as TypeName[]);
/** Passa o HP da arena para a escala do jogo. */
const scaled = (body: { hp: number; maxHp: number }, full: number) => (body.hp <= 0 ? 0 : Math.max(1, Math.round((body.hp / body.maxHp) * full)));

export type FightOptions = { random?: () => number; walls?: Walls | null };

/** O que as lutas têm em comum: a equipe entra com o que tinha, ganha XP, gasta itens e sai com o que sobrou. */
function bridge(game: GameState, state: BattleState, arena: Arena, items: boolean, experience: boolean) {
  const mine = state.player.team;
  const theirs = state.foe.team;
  // A equipe entra com o HP e o status que tinha.
  mine.forEach((c, i) => {
    const { body } = arena.team[i]!;
    body.hp = c.hp <= 0 ? 0 : Math.max(1, Math.round((body.maxHp * c.hp) / c.stats.hp));
    if (!c.status || body.hp <= 0) return;
    body.effects.ailment = { kind: c.status, left: AILMENT_TIME[c.status], bad: false, ticks: 0 };
    if (c.status === 'burn' || c.status === 'poison' || c.status === 'paralysis') body.effects.lasting = c.status;
  });
  for (const item of ITEMS) arena.bag[item.id] = items ? game.progress.bag[item.id] ?? 0 : 0;
  const started = { ...arena.bag };

  const sync = () => mine.forEach((c, i) => {
    const { body } = arena.team[i]!;
    c.hp = scaled(body, c.stats.hp);
    // Queimadura, veneno e paralisia ficam até um remédio; sono e gelo, só se ainda estiverem valendo.
    const { ailment, lasting } = body.effects;
    c.status = c.hp <= 0 ? null : ailment && (ailment.kind === 'sleep' || ailment.kind === 'freeze') ? ailment.kind : lasting;
  });

  const rewarded = new Set<number>();
  const expMultiplier = luckyEggOf(game.progress) * researchXpMultiplier(game.progress);
  /** dá a experiência de quem desmaiou agora e devolve os avisos */
  function reward() {
    const notes: string[] = [];
    arena.foes.forEach((foe, i) => {
      if (foe.body.hp > 0 || rewarded.has(i)) return;
      rewarded.add(i);
      if (!experience) return;
      sync();
      state.player.active = arena.current;
      const events: BattleEvent[] = [];
      awardFoeExp({ state, ctx: { ...battleContext, expMultiplier }, events }, theirs[i]);
      for (const event of events) {
        if (event.k === 'xp') notes.push(`+${event.amount} XP`);
        else if (event.k === 'level') notes.push(`Nível ${event.level}!`);
      }
    });
    return notes;
  }

  /** os golpes que saíram neste passo, para as missões de golpes em área */
  function watch(events: Arena['events']) {
    for (const event of events) {
      if (event.kind !== 'cast' || event.by !== 'player') continue;
      const move = battleMoves.get(event.move.name);
      if (move && isAreaMove(move)) state.areaUses = (state.areaUses ?? 0) + 1;
    }
  }

  /** a mochila de agora, menos o que foi usado na luta */
  function usedBag(current: Bag, thrown: Bag = {}): Bag {
    const bag: Bag = { ...current };
    const used = (name: string, quantity: number) => {
      if (quantity <= 0) return;
      bag[name] = Math.max(0, (bag[name] ?? 0) - quantity);
      if (!bag[name]) delete bag[name];
    };
    for (const item of ITEMS) used(item.id, started[item.id] - arena.bag[item.id]);
    for (const [name, quantity] of Object.entries(thrown)) used(name, quantity);
    return bag;
  }

  return { sync, reward, watch, usedBag };
}

type Common = {
  arena: Arena;
  /** desenho de cada inimigo, na ordem de `arena.foes` */
  looks: { scale: number; shiny: boolean; shadow: boolean }[];
  shinyTeam: boolean[];
  reward: () => string[];
  watch: (events: Arena['events']) => void;
};

export type WildFight = Common & {
  horde: boolean;
  /** bolas que ainda há na mochila */
  balls: () => Bag;
  /** tenta fugir; com todos desmaiados sempre dá para ir embora */
  tryFlee: () => boolean;
  /** o resultado para gravar */
  finish: () => { battle: BattleState; ball: string | null; settle: (game: GameState) => ReturnType<typeof settleBattle> };
};

export function startWildFight(game: GameState, encounter: WildEncounter, { random = Math.random, walls = null }: FightOptions = {}): WildFight {
  const cap = levelCapOf(game.progress);
  // Quem entra em campo é o primeiro da equipe que está de pé.
  const { state } = encounter.horde
    ? startHordeBattle(game.collection.team, encounter, null, cap)
    : startWildBattle(game.collection.team, encounter, null, cap);
  const mine = state.player.team;
  const theirs = state.foe.team;
  const horde = !!state.horde;
  const leader = horde ? theirs.indexOf([...theirs].sort((a, b) => b.level - a.level)[0]!) : -1;
  const rng = rngFrom((max) => Math.floor(random() * max));
  const catchBonus = catchBonusOf(game.progress);
  const attempts = captureAttemptsOf(game.progress);
  const owned: Bag = { ...game.progress.bag };
  const spent: Bag = {};
  const thrownAt = new Map<number, string>();

  const arena: Arena = newArena({
    mode: 'wild', fights: true, lead: state.player.active, pool: everyMove, random, walls, attempts,
    team: mine.map(memberOf(game)),
    foes: theirs.map((c, i) => ({
      setup: setupOf(c, !horde ? {} : i === leader ? { bulk: 1.1, grow: 1.3 } : { bulk: FOLLOWER_BULK }),
      moves: movesOf(c), leader: i === leader,
    })),
    effectiveness: matchup,
    capture: (foe, ball, left) => {
      const index = arena.foes.indexOf(foe);
      const target = theirs[index]!;
      const species = battleContext.species(target.speciesId);
      spent[ball] = (spent[ball] ?? 0) + 1;
      thrownAt.set(index, ball);
      return attemptCapture(rng, {
        // Desmaiado, o HP não conta.
        maxHp: target.stats.hp, currentHp: 0, captureRate: species.captureRate, ball, statusMultiplier: 1,
        catchingBonus: catchBonus(target.speciesId),
        context: { types: target.types, weight: species.weight, height: species.height, firstTurn: left === attempts - 1, leadTypes: arena.player.types as TypeName[] },
      });
    },
  });
  const { sync, reward, watch, usedBag } = bridge(game, state, arena, true, true);

  let runs = 0;
  /** A mesma conta de fuga das lutas por turnos: o Speed de cada um, e cada tentativa ajuda a próxima. */
  function tryFlee() {
    const up = standing(arena);
    if (!up.length || arena.player.hp <= 0) return true;
    if (has(arena.player, 'trap') || has(arena.player, 'root')) return false;
    const speed = (body: Arena['player']) => Math.max(1, boosted(body).stats.spe * (body.effects.ailment?.kind === 'paralysis' ? 0.5 : 1));
    runs += 1;
    const odds = Math.floor((speed(arena.player) * 128) / Math.max(...up.map((foe) => speed(foe.body)))) + 30 * runs;
    return odds > 255 || random() * 256 < odds;
  }

  function finish() {
    reward();
    sync();
    // Bola que já ia pegar conta, mesmo se a pessoa sair antes de ela parar.
    const flying = arena.ball?.caught ? arena.ball.foe : null;
    theirs.forEach((c, i) => {
      const foe = arena.foes[i]!;
      c.hp = scaled(foe.body, c.stats.hp);
      if (foe.state === 'caught' || foe === flying) c.caught = thrownAt.get(i);
    });
    const beaten = arena.foes.every((foe) => foe.body.hp <= 0);
    const result = beaten ? (!horde && theirs[0]!.caught ? 'captured' : 'win')
      : arena.team.every((member) => member.body.hp <= 0) ? 'lose' : 'fled';
    const battle: BattleState = { ...state, phase: 'ended', result, foe: { ...state.foe, active: 0 } };
    const ball = thrownAt.get(0) ?? null;
    const settle = (current: GameState) => settleBattle(current, battle, usedBag(current.progress.bag, spent), encounter.id, ball);
    return { battle, ball, settle };
  }

  return {
    arena, horde, reward, watch, tryFlee, finish,
    looks: theirs.map((c, i) => ({ scale: i === leader ? 1.3 : 1, shiny: c.shiny, shadow: !!c.shadow })),
    shinyTeam: mine.map((c) => c.shiny),
    balls: () => Object.fromEntries(Object.entries(owned).map(([name, quantity]) => [name, quantity - (spent[name] ?? 0)])),
  };
}

/** Arremessos no chefe vencido: as bolas gastas e a que o pegou. */
export type BossThrows = { spent: Bag; caught: string | null };

export type OpponentFight = Common & {
  /** tipo que dá o tema do cenário */
  theme: string;
  finish: () => { battle: BattleState; settle: (game: GameState, boss?: BossThrows) => { state: GameState; outcome: BattleOutcome | null } };
};

/** O tipo do ginásio (ou da Elite); o campeão usa o do último Pokémon. */
function gymType(opponent: Opponent): string | null {
  if (opponent.mode !== 'ginasios') return null;
  const entry = circuits.flatMap((circuit) => [...circuit.gyms, ...circuit.elite, circuit.champion]).find(({ slug }) => slug === opponent.id);
  const type = (entry as { type?: string } | undefined)?.type;
  return type && type !== 'champion' ? type : getBattleSpecies(opponent.team.at(-1)!.species)!.types[0]!;
}

export function startOpponentFight(game: GameState, opponent: Opponent, { random = Math.random, walls = null }: FightOptions = {}): OpponentFight {
  const tower = opponent.mode === 'torre';
  const boss = opponent.mode === 'chefes';
  const { state } = opponent.start ? opponent.start() : startOpponentBattle(game.collection.team, opponent.team,
    { name: opponent.name, title: opponent.title, skill: opponent.skill, lastSwitch: -3, bag: [] }, opponent.cap, levelCapOf(game.progress));
  const mine = state.player.team;
  const theirs = state.foe.team;
  const theme = gymType(opponent) ?? getBattleSpecies(theirs[0]!.speciesId)!.types[0]!;
  const extra: Extra = boss ? BOSS : {};

  const arena = newArena({
    mode: 'trainer', fights: true, lead: Math.max(0, mine.findIndex((c) => c.hp > 0)), pool: everyMove, random, walls,
    team: mine.map(memberOf(game)),
    // Quem pode transformar já entra transformado.
    foes: theirs.map((c, i) => {
      const setup = c.forms?.[0] ? formSetup(c, c.forms[0], extra) : setupOf(c, extra);
      const moves = movesOf(c);
      // Gigantamax usa o golpe G-Max; o último de ginásio, Elite ou campeão (e o chefe), do nível 50 em diante, tem Z-move.
      const ace = (boss || opponent.mode === 'ginasios') && i === theirs.length - 1 && c.level >= foeFormLevel;
      const ultimate = (c.forms?.[0] && gmaxUltimate(c.forms[0].name, moves, setup.stats)) || (ace ? zUltimate(setup.types[0]!, moves, setup.stats) : undefined);
      return { setup, moves, ultimate };
    }),
    boss: boss || opponent.mode === 'ginasios' ? { type: theme } : undefined,
    foePotion: !tower && opponent.skill > 1 ? TRAINER_POTION * HP_SCALE : 0,
    effectiveness: matchup,
  });
  // Nos torneios a XP não é guardada; na Torre os combatentes já não ganham.
  const { sync, reward, watch, usedBag } = bridge(game, state, arena, !tower, !tower && opponent.mode !== 'torneios');

  function finish() {
    reward();
    sync();
    theirs.forEach((c, i) => { c.hp = scaled(arena.foes[i]!.body, c.stats.hp); });
    const result = arena.foes.every((foe) => foe.body.hp <= 0) && arena.team.some((member) => member.body.hp > 0) ? 'win' : 'lose';
    const battle: BattleState = { ...state, phase: 'ended', result, foe: { ...state.foe, active: theirs.length - 1 } };
    const settle = (current: GameState, throws?: BossThrows) => {
      if (tower) {
        // A Torre é uma simulação: só a corrida muda.
        const next = finishFight(battle)(current);
        return { state: typeof next === 'string' ? current : next, outcome: null };
      }
      const paid = settleBattle(current, battle, usedBag(current.progress.bag, throws?.spent), null, null, opponent.reward, opponent.mode !== 'torneios');
      const completed = completeOpponent(paid.state, opponent, result === 'win');
      const kept = throws?.caught ? keepBoss(completed, opponent.team[0]!, throws.caught) : completed;
      return { state: typeof kept === 'string' ? completed : kept, outcome: paid.outcome };
    };
    return { battle, settle };
  }

  return {
    arena, theme, reward, watch, finish,
    looks: theirs.map((c) => ({ scale: boss ? 1.5 : 1, shiny: c.shiny, shadow: !!c.shadow })),
    shinyTeam: mine.map((c) => c.shiny),
  };
}
