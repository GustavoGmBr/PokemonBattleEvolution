// Montagem dos testes da arena: equipe, modos, ginásios e o sorteio da captura.
import {
  arenaMoves, gmaxUltimate, newArena, prototypeMoves, zUltimate, type Arena, type FighterSetup, type FormSetup, type Loadout, type Mode,
} from '@pokesim-evolution/engine';
import { battleMoves, getBattleSpecies, typeChart, type TypeName } from '@pokesim-evolution/data/battle-data';
import challenges from '@pokesim-evolution/data/challenges';
import { getPokemon, pokedexEntries } from '@pokesim-evolution/data/pokedex';
import { attemptCapture } from './battle/capture';
import { rngFrom } from './battle/rng';
import { calcStats } from './battle/stats';
import { formStats } from './battle/transform';
import { localFormSprite, speciesBattleForms } from './training';
import { effectiveness } from './battle/typechart';
import { bodyRadius } from './sprite-fit';

export const TEAM_SIZE = 6;
const LEVEL = 50;
/** Quantos níveis abaixo ficam os seguidores de uma horda. */
const HORDE_GAP = 15;
const ivs = { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 };

export type TestKind = 'treino' | 'selvagem' | 'horda' | 'ginasio' | 'chefe';
export const testKinds: readonly { id: TestKind; label: string }[] = [
  { id: 'treino', label: 'Treino' }, { id: 'selvagem', label: 'Selvagem (captura)' }, { id: 'horda', label: 'Horda' },
  { id: 'ginasio', label: 'Ginásio / Elite' }, { id: 'chefe', label: 'Chefe' },
];
export type Test = { kind: TestKind; species: number; size: number; leader: string };
export type TeamMember = { id: number; moves: readonly string[] };

const regionNames: Record<string, string> = {
  kanto: 'Kanto', johto: 'Johto', hoenn: 'Hoenn', sinnoh: 'Sinnoh', unova: 'Unova', kalos: 'Kalos', alola: 'Alola', galar: 'Galar', paldea: 'Paldea',
};
type Leader = { slug: string; name: string; type: string; level: number; team: readonly number[] };
type Circuit = { id: string; name: string; gyms: readonly Leader[]; elite: readonly Leader[]; champion?: Leader };

export const leaders = (challenges.regions as unknown as { id: string; circuits: readonly Circuit[] }[]).flatMap((region) =>
  region.circuits.flatMap((circuit) => [...circuit.gyms, ...circuit.elite, ...(circuit.champion ? [circuit.champion] : [])]
    .map((leader) => ({ ...leader, key: `${circuit.id}:${leader.slug}`, group: circuit.name || regionNames[region.id]! }))));
export const leaderOf = (key: string) => leaders.find((leader) => leader.key === key) ?? leaders[0]!;

export const nameOf = (id: number) => getPokemon(id)!.displayName;
/** A espécie que tem esta forma de batalha. */
export const speciesOfForm = (form: string) => pokedexEntries.find((entry) => speciesBattleForms(entry.id).some((one) => one.name === form))?.id;

export const loadoutOf = (name: string): Loadout => ({ ...arenaMoves.get(name)!, data: battleMoves.get(name)! });
/** Todos os golpes, para o Metronome sortear. */
export const everyMove = [...arenaMoves.keys()].map(loadoutOf);
export const defaultMoves = () => prototypeMoves.map((move) => move.name);

/** Os últimos golpes que a espécie aprende até o nível: três de dano e um de status. */
export function speciesKit(id: number, level = LEVEL): string[] {
  const learned = [...new Set(getBattleSpecies(id)!.learnset.filter(([at]) => at <= level).map(([, name]) => name))]
    .filter((name) => arenaMoves.has(name));
  const status = learned.filter((name) => battleMoves.get(name)!.category === 'status').slice(-1);
  const damaging = learned.filter((name) => battleMoves.get(name)!.category !== 'status').slice(-(4 - status.length));
  return [...damaging, ...status];
}

/** Os quatro espaços cheios, completando com os golpes padrão. */
export const fullKit = (id: number): string[] => {
  const kit = speciesKit(id);
  return [...kit, ...defaultMoves().filter((name) => !kit.includes(name))].slice(0, 4);
};

const TEAM_KEY = 'peb:arena-equipe';
/** Conjunto salvo antes de existir a equipe. */
const OLD_KEY = 'peb:arena-golpes';

const validMoves = (moves: unknown): moves is string[] =>
  Array.isArray(moves) && moves.length === 4 && moves.every((name) => arenaMoves.has(name as string));

export function savedTeam(): TeamMember[] {
  try {
    const team: unknown = JSON.parse(localStorage.getItem(TEAM_KEY) ?? 'null');
    if (Array.isArray(team) && team.length >= 1 && team.length <= TEAM_SIZE
      && team.every((member) => getBattleSpecies(member?.id) && validMoves(member?.moves))) return team as TeamMember[];
  } catch { /* sem armazenamento: fica o padrão */ }
  const team = [4, 7, 1, 25, 74, 92].map((id) => ({ id, moves: fullKit(id) }));
  try {
    const old: unknown = JSON.parse(localStorage.getItem(OLD_KEY) ?? 'null');
    if (validMoves(old)) team[0] = { id: 4, moves: old };
  } catch { /* idem */ }
  return team;
}

export function saveTeam(team: readonly TeamMember[]) {
  try { localStorage.setItem(TEAM_KEY, JSON.stringify(team)); } catch { /* sem armazenamento */ }
}

function setupOf(id: number, level: number, extra: { bulk?: number; grow?: number; unyielding?: boolean } = {}): FighterSetup {
  const species = getBattleSpecies(id)!;
  const { sprite, displayName } = getPokemon(id)!;
  const radius = bodyRadius(sprite);
  return {
    level, types: species.types, stats: calcStats(species.baseStats, level, ivs), baseSpeed: species.baseStats.spe,
    radius: Math.min(2, radius * (extra.grow ?? 1)), look: sprite, name: displayName, bulk: extra.bulk, unyielding: extra.unyielding,
  };
}

/** No teste, todas as formas de batalha da espécie ficam liberadas. */
function testForms(id: number, level: number, moves: readonly Loadout[]): FormSetup[] {
  return speciesBattleForms(id).map((form) => {
    const look = localFormSprite(form.name) ?? getPokemon(id)!.sprite;
    const stats = formStats({ level, ivs, shiny: false }, form.baseStats, form.kind);
    return {
      ultimate: gmaxUltimate(form.name, moves, stats),
      name: form.name, label: form.displayName, kind: form.kind,
      setup: {
        level, types: form.types, stats, baseSpeed: form.baseStats.spe,
        radius: bodyRadius(look), look, name: form.displayName,
      },
    };
  });
}

const rng = rngFrom((max) => Math.floor(Math.random() * max));

export type Built = {
  arena: Arena;
  /** espécie e tamanho do desenho de cada inimigo, na ordem de `arena.foes` */
  foes: { id: number; scale: number }[];
  title: string;
};

/** `special`: ultimate a demonstrar no lugar da do tipo de quem está em campo. */
export function buildTest(test: Test, team: readonly TeamMember[], fights: boolean, lead = 0, special?: Loadout): Built {
  const gym = test.kind === 'ginasio' ? leaderOf(test.leader) : null;
  // No ginásio a sua equipe luta no mesmo nível do líder.
  const level = gym?.level ?? LEVEL;
  const mode: Mode = test.kind === 'treino' ? 'training' : test.kind === 'selvagem' || test.kind === 'horda' ? 'wild' : 'trainer';
  const list = gym ? gym.team.map((id) => ({ id, scale: 1, setup: setupOf(id, level), leader: false }))
    : test.kind === 'horda' ? Array.from({ length: test.size }, (_, i) => {
      const leader = i === 0;
      return {
        id: test.species, scale: leader ? 1.3 : 1, leader,
        // Os seguidores são mais fracos que o líder: o perigo é o número.
        setup: setupOf(test.species, leader ? level : level - HORDE_GAP, leader ? { bulk: 1.1, grow: 1.3 } : { bulk: 0.6 }),
      };
    })
      : test.kind === 'chefe' ? [{ id: test.species, scale: 1.5, leader: false, setup: setupOf(test.species, level, { bulk: 6, grow: 1.6, unyielding: true }) }]
        : [{ id: test.species, scale: 1, leader: false, setup: setupOf(test.species, level) }];
  const bossType = gym ? (gym.type === 'champion' ? getBattleSpecies(gym.team.at(-1)!)!.types[0]! : gym.type)
    : test.kind === 'chefe' ? getBattleSpecies(test.species)!.types[0]! : null;

  const arena: Arena = newArena({
    mode, fights, lead, pool: everyMove,
    team: team.map((member) => {
      const setup = setupOf(member.id, level);
      const moves = member.moves.map(loadoutOf);
      // No teste todo mundo já tem o Z-move do primeiro tipo.
      return { setup, moves, forms: testForms(member.id, level, moves), ultimate: special ?? zUltimate(setup.types[0]!, moves, setup.stats) };
    }),
    foes: list.map(({ id, setup, leader }) => ({ setup, leader, moves: speciesKit(id, level).map(loadoutOf) })),
    boss: bossType ? { type: bossType } : undefined,
    effectiveness: (type, defender) => effectiveness(typeChart, type as TypeName, defender as TypeName[]),
    capture: (foe, ball, left) => attemptCapture(rng, {
      // Desmaiado, o HP não conta: vale a taxa da espécie e a bola.
      maxHp: foe.body.maxHp, currentHp: 0, captureRate: getBattleSpecies(list[arena.foes.indexOf(foe)]!.id)!.captureRate, ball,
      context: { types: foe.body.types as TypeName[], weight: 0, height: 0, firstTurn: left === 2, leadTypes: arena.player.types as TypeName[] },
    }),
  });
  const title = gym ? `${gym.name} · Nv. ${gym.level}` : test.kind === 'chefe' ? `Chefe ${nameOf(test.species)}`
    : test.kind === 'horda' ? `Horda de ${nameOf(test.species)}` : '';
  return { arena, foes: list.map(({ id, scale }) => ({ id, scale })), title };
}
