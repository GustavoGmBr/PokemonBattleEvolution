// Ultimates: os 18 Z-moves (um por tipo) e os golpes G-Max. Miram sozinhas num alvo e só o dash na hora certa livra.
import { use, canUse } from './cooldowns.ts';
import { blocked, helpless, walkFactor } from './effects.ts';
import { DODGE_COOLDOWN } from './dodge.ts';
import { against, land, note, type Arena, type Fighter, type Loadout } from './arena.ts';
import { standing, type Foe } from './foes.ts';
import { step as stepTo } from './walls.ts';
import type { CombatStats, MoveData } from './damage.ts';

/** Recarga fixa; a força do golpe soma `força / 10` segundos. */
export const ULTIMATE_BASE_COOLDOWN = 30;
/** Preparo: quem usa fica quase parado e dá para ver o que vem. */
export const ULTIMATE_CHARGE = 0.8;
/** Momento do dano, contado do começo. */
export const ULTIMATE_IMPACT = 1.7;
/** Fim da animação. */
export const ULTIMATE_END = 2.5;
/** Dash começado até este tanto antes do impacto livra do dano. */
export const ULTIMATE_DODGE_WINDOW = 0.45;
/** Chance de o Pokémon de um treinador escapar da ultimate do jogador (chefes não escapam). */
export const FOE_DODGE_CHANCE = 0.35;
/** O adversário só usa a primeira depois deste tempo de luta. */
export const FOE_ULTIMATE_DELAY = 8;

export type UltimateKind = 'z' | 'gmax';
type Effect = Partial<Pick<MoveData, 'ailment' | 'ailmentChance' | 'statChanges' | 'drain' | 'critRate'>>;
export type UltimateDef = { id: string; label: string; type: string; effect?: Effect; /** atravessa Protect */ pierce?: boolean };

const z = (type: string, id: string, label: string): UltimateDef => ({ id, label, type });
export const Z_MOVES: Readonly<Record<string, UltimateDef>> = Object.fromEntries([
  z('normal', 'breakneck-blitz', 'Breakneck Blitz'), z('fighting', 'all-out-pummeling', 'All-Out Pummeling'),
  z('flying', 'supersonic-skystrike', 'Supersonic Skystrike'), z('poison', 'acid-downpour', 'Acid Downpour'),
  z('ground', 'tectonic-rage', 'Tectonic Rage'), z('rock', 'continental-crush', 'Continental Crush'),
  z('bug', 'savage-spin-out', 'Savage Spin-Out'), z('ghost', 'never-ending-nightmare', 'Never-Ending Nightmare'),
  z('steel', 'corkscrew-crash', 'Corkscrew Crash'), z('fire', 'inferno-overdrive', 'Inferno Overdrive'),
  z('water', 'hydro-vortex', 'Hydro Vortex'), z('grass', 'bloom-doom', 'Bloom Doom'),
  z('electric', 'gigavolt-havoc', 'Gigavolt Havoc'), z('psychic', 'shattered-psyche', 'Shattered Psyche'),
  z('ice', 'subzero-slammer', 'Subzero Slammer'), z('dragon', 'devastating-drake', 'Devastating Drake'),
  z('dark', 'black-hole-eclipse', 'Black Hole Eclipse'), z('fairy', 'twinkle-tackle', 'Twinkle Tackle'),
].map((one) => [one.type, one]));

const down = (stat: string, change = -1) => ({ statChanges: [{ stat, change }] });
const up = (stat: string) => ({ statChanges: [{ stat, change: 1 }] });
const afflicts = (ailment: string, ailmentChance = 100) => ({ ailment, ailmentChance });
const g = (form: string, id: string, label: string, type: string, effect?: Effect, pierce?: boolean) =>
  [`${form}-gmax`, { id: `g-max-${id}`, label: `G-Max ${label}`, type, effect, pierce }] as const;
/** Por nome da forma Gigantamax. */
export const GMAX_MOVES: Readonly<Record<string, UltimateDef>> = Object.fromEntries([
  g('venusaur', 'vine-lash', 'Vine Lash', 'grass', afflicts('trap')),
  g('charizard', 'wildfire', 'Wildfire', 'fire', afflicts('burn')),
  g('blastoise', 'cannonade', 'Cannonade', 'water', afflicts('trap')),
  g('butterfree', 'befuddle', 'Befuddle', 'bug', afflicts('confusion')),
  g('pikachu', 'volt-crash', 'Volt Crash', 'electric', afflicts('paralysis')),
  g('meowth', 'gold-rush', 'Gold Rush', 'normal', afflicts('confusion')),
  g('machamp', 'chi-strike', 'Chi Strike', 'fighting', up('attack')),
  g('gengar', 'terror', 'Terror', 'ghost', afflicts('trap')),
  g('kingler', 'foam-burst', 'Foam Burst', 'water', down('speed', -2)),
  g('lapras', 'resonance', 'Resonance', 'ice', up('defense')),
  g('eevee', 'cuddle', 'Cuddle', 'normal', afflicts('infatuation')),
  g('snorlax', 'replenish', 'Replenish', 'normal', { drain: 50 }),
  g('garbodor', 'malodor', 'Malodor', 'poison', afflicts('poison')),
  g('melmetal', 'meltdown', 'Meltdown', 'steel', down('defense')),
  g('rillaboom', 'drum-solo', 'Drum Solo', 'grass', down('speed')),
  g('cinderace', 'fireball', 'Fireball', 'fire', undefined, true),
  g('inteleon', 'hydrosnipe', 'Hydrosnipe', 'water', { critRate: 2 }, true),
  g('corviknight', 'wind-rage', 'Wind Rage', 'flying', up('speed')),
  g('orbeetle', 'gravitas', 'Gravitas', 'psychic', down('defense')),
  g('drednaw', 'stonesurge', 'Stonesurge', 'water', down('speed')),
  g('coalossal', 'volcalith', 'Volcalith', 'rock', afflicts('trap')),
  g('flapple', 'tartness', 'Tartness', 'grass', down('special-defense')),
  g('appletun', 'sweetness', 'Sweetness', 'grass', { drain: 30 }),
  g('sandaconda', 'sandblast', 'Sandblast', 'ground', afflicts('trap')),
  g('toxtricity-amped', 'stun-shock', 'Stun Shock', 'electric', afflicts('paralysis')),
  g('toxtricity-low-key', 'stun-shock', 'Stun Shock', 'electric', afflicts('poison')),
  g('centiskorch', 'centiferno', 'Centiferno', 'fire', afflicts('trap')),
  g('hatterene', 'smite', 'Smite', 'fairy', afflicts('confusion')),
  g('grimmsnarl', 'snooze', 'Snooze', 'dark', afflicts('sleep', 50)),
  g('alcremie', 'finale', 'Finale', 'fairy', { drain: 30 }),
  g('copperajah', 'steelsurge', 'Steelsurge', 'steel', down('speed')),
  g('duraludon', 'depletion', 'Depletion', 'dragon', down('special-attack')),
  g('urshifu-single-strike', 'one-blow', 'One Blow', 'dark', undefined, true),
  g('urshifu-rapid-strike', 'rapid-flow', 'Rapid Flow', 'water', undefined, true),
  // Eternamax não tem golpe G-Max nos jogos: usa o golpe assinatura do Eternatus.
  ['eternatus-gmax', { id: 'g-max-eternabeam', label: 'Eternabeam', type: 'dragon' }],
]);

/** A mesma tabela dos jogos: o Z-move vem da força do golpe em que se baseia. */
export function ultimatePower(base: number): number {
  const table: readonly (readonly [number, number])[] = [[55, 100], [65, 120], [75, 140], [85, 160], [95, 175], [100, 180], [110, 185], [125, 190], [130, 195]];
  return table.find(([most]) => base <= most)?.[1] ?? 200;
}

export const ultimateCooldown = (power: number) => ULTIMATE_BASE_COOLDOWN + power / 10;

/**
 * Monta a ultimate de um Pokémon: força e categoria saem do golpe de dano mais forte do mesmo tipo que ele sabe
 * (sem nenhum, a força mínima e o melhor dos dois ataques).
 */
export function ultimateLoadout(def: UltimateDef, kind: UltimateKind, moves: readonly Loadout[], stats: CombatStats): Loadout {
  const strength = (move: Loadout) => move.power ?? move.data.power;
  const base = moves.filter((move) => move.data.type === def.type && move.data.category !== 'status').sort((a, b) => strength(b) - strength(a))[0];
  const power = ultimatePower(base ? strength(base) : 0);
  const category = base?.data.category ?? (stats.atk >= stats.spa ? 'physical' : 'special');
  return {
    name: def.id, cooldown: ultimateCooldown(power), windup: 0, shape: { kind: 'self' }, ultimate: { kind, pierce: def.pierce },
    data: { name: def.id, displayName: def.label, type: def.type, category, power, ...def.effect },
  };
}

export const zUltimate = (type: string, moves: readonly Loadout[], stats: CombatStats): Loadout | undefined => {
  const def = Z_MOVES[type];
  return def && ultimateLoadout(def, 'z', moves, stats);
};
export const gmaxUltimate = (form: string, moves: readonly Loadout[], stats: CombatStats): Loadout | undefined => {
  const def = GMAX_MOVES[form];
  return def && ultimateLoadout(def, 'gmax', moves, stats);
};

/** Uma ultimate em andamento; `foe` é o inimigo envolvido (quem leva, se é do jogador; quem usa, se não). */
export type Cast = { move: Loadout; by: 'player' | 'target'; caster: Fighter; foe: Foe; age: number; landed: boolean; dodged: boolean };

export const charging = (arena: Arena, caster: Fighter) => arena.ultimates.some((cast) => cast.caster === caster && cast.age < ULTIMATE_CHARGE);

/** A ultimate do Pokémon em campo: a G-Max enquanto está Gigantamax, senão o Z-move liberado. */
export function currentUltimate(arena: Arena): Loadout | null {
  const member = arena.team[arena.current]!;
  return member.gmax ?? member.ultimate ?? null;
}

/** O inimigo que a ultimate do jogador pega: o mais perto do ponteiro, ou o em foco. */
export function ultimateTarget(arena: Arena): Foe | null {
  const [x, y] = arena.pointer ?? [arena.target.x, arena.target.y];
  const near = (foe: Foe) => Math.hypot(foe.body.x - x, foe.body.y - y);
  return [...standing(arena)].sort((a, b) => near(a) - near(b))[0] ?? null;
}

export function ultimateReady(arena: Arena): boolean {
  const move = currentUltimate(arena);
  const { player } = arena;
  return !!move && canUse(arena.cooldowns, move.name) && player.hp > 0 && !helpless(player) && !blocked(player, move.data)
    && !arena.switching && !arena.casting && !arena.dash && !arena.dodge && !charging(arena, player) && !arena.outcome
    && standing(arena).length > 0;
}

export function requestUltimate(arena: Arena) {
  if (!ultimateReady(arena)) return;
  const move = currentUltimate(arena)!;
  use(arena.cooldowns, move.name, move.cooldown);
  arena.ultimates.push({ move, by: 'player', caster: arena.player, foe: ultimateTarget(arena)!, age: 0, landed: false, dodged: false });
  note(arena, arena.player, `${move.data.displayName}!`, 'good');
}

/** O inimigo em foco solta a dele, se tiver e estiver pronta. */
export function foeUltimate(arena: Arena): boolean {
  const { target, rival } = arena;
  const move = rival.ultimate;
  if (!move || !canUse(rival.cooldowns, move.name) || blocked(target, move.data) || arena.ultimates.some((cast) => !cast.landed && cast.by === 'target')) return false;
  const foe = arena.foes.find((one) => one.body === target)!;
  use(rival.cooldowns, move.name, move.cooldown);
  arena.ultimates.push({ move, by: 'target', caster: target, foe, age: 0, landed: false, dodged: false });
  note(arena, target, `${move.data.displayName}!`, 'bad');
  return true;
}

/** O jogador escapa se está no dash ou o começou há pouco. */
const slipped = (arena: Arena) => !!arena.dodge || (arena.dodgeWait > 0 && DODGE_COOLDOWN - arena.dodgeWait <= ULTIMATE_DODGE_WINDOW);

function impact(arena: Arena, cast: Cast) {
  if (cast.by === 'target') {
    if (slipped(arena)) { cast.dodged = true; note(arena, arena.player, 'Esquivou!', 'good'); return; }
    against(arena, cast.foe, () => land(arena, 'target', cast.move, 1));
    return;
  }
  // Se o alvo já caiu, vai no próximo.
  if (cast.foe.body.hp <= 0 || cast.foe.state !== 'active') cast.foe = ultimateTarget(arena) ?? cast.foe;
  const { body, state } = cast.foe;
  if (state !== 'active' || body.hp <= 0) return;
  if (arena.mode === 'trainer' && !body.unyielding && !helpless(body) && walkFactor(body) && arena.random() < FOE_DODGE_CHANCE) {
    cast.dodged = true;
    const gap = Math.hypot(body.x - arena.player.x, body.y - arena.player.y) || 1;
    [body.x, body.y] = stepTo(arena.walls, body, body.x - ((body.y - arena.player.y) / gap) * 2, body.y + ((body.x - arena.player.x) / gap) * 2);
    note(arena, body, 'Esquivou!', 'info');
    return;
  }
  against(arena, cast.foe, () => land(arena, 'player', cast.move, 1));
}

export function ultimatesTurn(arena: Arena, dt: number) {
  arena.ultimates = arena.ultimates.filter((cast) => {
    cast.age += dt;
    // Derrubado, parado por sono ou gelo, ou tirado de campo durante o preparo: perde o golpe.
    const out = cast.by === 'player' && cast.caster !== arena.player;
    if (cast.age < ULTIMATE_CHARGE) return cast.caster.hp > 0 && !helpless(cast.caster) && !out;
    if (!cast.landed && cast.age >= ULTIMATE_IMPACT - 1e-9) { cast.landed = true; impact(arena, cast); }
    return cast.age < ULTIMATE_END;
  });
}
