import assert from 'node:assert/strict';
import test from 'node:test';
import { newArena, stepArena, type Arena, type Input, type Loadout } from './arena.ts';
import { STEP } from './loop.ts';
import { autoCommand, newPilot } from './auto.ts';
import { DODGE_COOLDOWN } from './dodge.ts';
import {
  currentUltimate, GMAX_MOVES, gmaxUltimate, ULTIMATE_CHARGE, ULTIMATE_IMPACT, ultimatePower, ultimateReady, Z_MOVES, zUltimate,
} from './ultimates.ts';

const idle: Input = { dx: 0, dy: 0, slot: null };
const stats = { hp: 100, atk: 90, def: 80, spa: 120, spd: 80, spe: 80 };
const body = { level: 50, types: ['fire'], stats, radius: 0.5, baseSpeed: 80 };
const move = (type: string, power: number): Loadout => ({
  name: `${type}-${power}`, cooldown: 2, windup: 0, shape: { kind: 'melee', range: 1 },
  data: { name: `${type}-${power}`, displayName: 'x', type, category: 'physical', power },
});
const fire = zUltimate('fire', [move('fire', 90)], stats)!;

function game(options: { mine?: Loadout; theirs?: Loadout; mode?: 'training' | 'trainer'; random?: () => number } = {}): Arena {
  return newArena({
    team: [{ setup: body, moves: [move('fire', 90)], ultimate: options.mine }],
    foes: [{ setup: { ...body, types: ['grass'], bulk: 20 }, ultimate: options.theirs }],
    effectiveness: () => 1, random: options.random ?? (() => 0.9), fights: !!options.theirs, mode: options.mode,
  });
}
const run = (arena: Arena, seconds: number, input: Input = idle) => { for (let t = 0; t < seconds; t += STEP) stepArena(arena, input, STEP); };

test('há um Z-move por tipo e um golpe para cada forma Gigantamax', () => {
  assert.equal(Object.keys(Z_MOVES).length, 18);
  assert.equal(Object.keys(GMAX_MOVES).length, 35);
  const ids = new Set([...Object.values(Z_MOVES), ...Object.values(GMAX_MOVES)].map((one) => one.id));
  assert.equal(ids.size, 52);
});

test('a força vem do golpe do mesmo tipo e a recarga é 30 s mais força / 10', () => {
  assert.equal(ultimatePower(40), 100);
  assert.equal(ultimatePower(90), 175);
  assert.equal(ultimatePower(150), 200);
  assert.equal(fire.data.power, 175);
  assert.equal(fire.data.category, 'physical');
  assert.equal(fire.cooldown, 47.5);
  const bare = gmaxUltimate('charizard-gmax', [move('water', 120)], stats)!;
  assert.equal(bare.data.power, 100);
  assert.equal(bare.data.category, 'special');
  assert.equal(bare.cooldown, 40);
});

test('a ultimate do jogador acerta sozinha, mesmo com o inimigo longe, e entra em recarga', () => {
  const arena = game({ mine: fire });
  arena.target.x = arena.player.x + 15;
  stepArena(arena, { ...idle, ultimate: true }, STEP);
  assert.equal(arena.ultimates.length, 1);
  run(arena, ULTIMATE_IMPACT);
  assert.ok(arena.target.hp < arena.target.maxHp);
  assert.ok(!ultimateReady(arena));
  assert.ok(arena.cooldowns.moves[fire.name]! > 44);
});

test('o dash perto do impacto anula o dano; cedo demais não', () => {
  const hit = (before: number) => {
    const arena = game({ theirs: fire });
    arena.rival.cooldowns.moves = {};
    arena.rival.moves = [];
    arena.rival.wait = 0;
    stepArena(arena, idle, STEP);
    assert.equal(arena.ultimates[0]?.by, 'target');
    run(arena, ULTIMATE_IMPACT - before - STEP);
    stepArena(arena, { ...idle, dodge: true }, STEP);
    run(arena, before + 0.1);
    assert.ok(arena.dodgeWait > 0 && arena.dodgeWait < DODGE_COOLDOWN);
    return arena.player.maxHp - arena.player.hp;
  };
  assert.equal(hit(0.3), 0);
  assert.ok(hit(0.8) > 0);
});

test('Pokémon de treinador pode escapar da ultimate; no treino não', () => {
  for (const [mode, escapes] of [['trainer', true], ['training', false]] as const) {
    const arena = game({ mine: fire, mode, random: () => 0.1 });
    stepArena(arena, { ...idle, ultimate: true }, STEP);
    run(arena, ULTIMATE_IMPACT + 0.1);
    assert.equal(arena.target.hp === arena.target.maxHp, escapes);
  }
});

test('trocar de Pokémon ou cair no preparo perde o golpe', () => {
  const arena = game({ mine: fire });
  stepArena(arena, { ...idle, ultimate: true }, STEP);
  arena.player.hp = 0;
  run(arena, ULTIMATE_CHARGE);
  assert.equal(arena.ultimates.length, 0);
  assert.equal(arena.target.hp, arena.target.maxHp);
});

test('Gigantamax troca o Z-move pelo golpe G-Max', () => {
  const gmax = gmaxUltimate('charizard-gmax', [move('fire', 90)], stats)!;
  const arena = newArena({
    team: [{ setup: body, moves: [move('fire', 90)], ultimate: fire, forms: [{ name: 'charizard-gmax', label: 'G-Max', kind: 'gmax', setup: body, ultimate: gmax }] }],
    foes: [{ setup: body }], effectiveness: () => 1,
  });
  assert.equal(currentUltimate(arena)!.name, 'inferno-overdrive');
  stepArena(arena, { ...idle, form: 'charizard-gmax' }, STEP);
  assert.equal(currentUltimate(arena)!.name, 'g-max-wildfire');
});

test('o auto battle usa a ultimate e escapa da do inimigo', () => {
  const arena = game({ mine: fire });
  assert.ok(autoCommand(arena, newPilot(), STEP).ultimate);
  const other = game({ theirs: fire });
  other.rival.cooldowns.moves = {};
  other.rival.moves = [];
  other.rival.wait = 0;
  stepArena(other, idle, STEP);
  run(other, ULTIMATE_IMPACT - 0.3);
  assert.ok(autoCommand(other, newPilot(), STEP).dodge);
});
