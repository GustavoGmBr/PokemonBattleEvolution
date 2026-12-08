import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEP, stepArena } from '@pokesim-evolution/engine';
import { seededRng } from './battle/rng';
import { buildTest, fullKit, leaders, savedTeam, type Test } from './arena-modes';

const balls = ['poke-ball', 'great-ball', 'ultra-ball', 'master-ball'];

/** Luta uns segundos apertando coisas ao acaso: nada pode quebrar nem sair do campo. */
function play(setup: Test, seconds: number, seed: number) {
  const rng = seededRng(seed);
  const { arena, foes } = buildTest(setup, savedTeam(), true);
  assert.equal(foes.length, arena.foes.length);
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < seconds / STEP; i += 1) {
    if (i % 30 === 0) { dx = rng.int(3) - 1; dy = rng.int(3) - 1; }
    arena.pointer = [rng.int(28), rng.int(16)];
    stepArena(arena, {
      dx, dy, slot: rng.int(20) < 4 ? rng.int(4) : null, swap: rng.int(300) === 0 ? rng.int(6) : null,
      ball: rng.int(120) === 0 ? balls[rng.int(balls.length)]! : null,
    }, STEP);
    arena.events = [];
  }
  for (const body of [arena.player, ...arena.foes.map((foe) => foe.body)]) {
    assert.ok(Number.isFinite(body.x) && Number.isFinite(body.y) && Number.isFinite(body.hp), body.name);
    assert.ok(body.hp >= 0 && body.hp <= body.maxHp, body.name);
  }
  return arena;
}

test('a equipe padrão tem seis, cada um com quatro golpes', () => {
  const team = savedTeam();
  assert.equal(team.length, 6);
  for (const member of team) assert.equal(member.moves.length, 4);
  assert.equal(fullKit(132).length, 4);
});

test('todo líder, elite e campeão monta e luta', () => {
  assert.ok(leaders.length > 100);
  leaders.forEach((leader, i) => {
    const arena = play({ kind: 'ginasio', species: 1, size: 4, leader: leader.key }, 12, i + 1);
    assert.equal(arena.foes.length, leader.team.length);
    assert.equal(arena.foes[0]!.body.level, leader.level);
  });
});

test('selvagem, horda e chefe lutam com várias espécies', () => {
  let seed = 7;
  for (const species of [1, 19, 74, 92, 95, 129, 132, 143, 150, 151, 235, 384, 1025]) {
    for (const kind of ['treino', 'selvagem', 'horda', 'chefe'] as const) play({ kind, species, size: 6, leader: '' }, 15, seed++);
  }
});
