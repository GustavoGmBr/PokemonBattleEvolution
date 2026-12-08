import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arenaMoves, newArena, STEP, stepArena } from '@pokesim-evolution/engine';
import { arenaLooks, createArenaFx, styles } from './arena-fx';

type Entry = { name: string; type: string; category: 'physical' | 'special' | 'status'; power: number; displayName: string };
const catalog = new Map((JSON.parse(readFileSync(new URL('../../../../packages/data/catalog/battle-moves.json', import.meta.url), 'utf8')) as Entry[])
  .map((move) => [move.name, move]));

test('todo golpe da arena tem uma animação que combina com o formato', () => {
  assert.deepEqual(Object.keys(arenaLooks).sort(), [...arenaMoves.keys()].sort());
  for (const move of arenaMoves.values()) {
    const allowed: readonly string[] = styles[move.shape.kind];
    assert.ok(allowed.includes(arenaLooks[move.name]!.style), `${move.name}: ${arenaLooks[move.name]!.style}`);
  }
});

test('não há duas animações iguais', () => {
  const seen = new Set(Object.values(arenaLooks).map((look) => JSON.stringify(look)));
  assert.equal(seen.size, Object.keys(arenaLooks).length);
});

test('toda animação desenha do preparo ao impacto sem erro nem número inválido', () => {
  let calls = 0;
  const context = new Proxy({ canvas: { width: 960, height: 576 } } as Record<string, unknown>, {
    get: (target, key: string) => key in target ? target[key] : (...args: unknown[]) => {
      calls += 1;
      for (const value of args) if (typeof value === 'number') assert.ok(Number.isFinite(value), `${key}(${args.join()})`);
    },
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  const stats = { hp: 100, atk: 80, def: 80, spa: 80, spd: 80, spe: 80 };
  const fighter = { level: 50, types: ['normal'], stats, radius: 0.5, baseSpeed: 80 };
  for (const move of arenaMoves.values()) {
    const arena = newArena({ player: fighter, target: fighter, moves: [{ ...move, data: catalog.get(move.name)! }], effectiveness: () => 1 });
    arena.player.x = arena.target.x - 3;
    const fx = createArenaFx();
    const before = calls;
    for (let i = 0; i < 180; i += 1) {
      stepArena(arena, { dx: 0, dy: 0, slot: i === 0 ? 0 : null }, STEP);
      for (const event of arena.events) fx.react(arena, event);
      arena.events = [];
      fx.update(STEP);
      fx.drawGround(context, 48, arena);
      fx.drawOver(context, 48, arena);
    }
    assert.ok(calls > before, move.name);
  }
});
