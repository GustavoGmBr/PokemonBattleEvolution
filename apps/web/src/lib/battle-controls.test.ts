import assert from 'node:assert/strict';
import test from 'node:test';
import { ARENA, step } from '@pokesim-evolution/engine';
import { assistTarget, controlSchemes, walkToward } from './battle-controls';
import { defaultSettings, readSettings } from './settings';

test('em cada esquema, nenhuma tecla faz duas coisas', () => {
  for (const scheme of controlSchemes) {
    const used = [
      ...Object.keys(scheme.moveKeys), ...Object.keys(scheme.directions), ...scheme.teamKeys, ...Object.keys(scheme.cycleKeys),
      ...scheme.dodgeKeys, scheme.ballKey, scheme.ultimateKey, ...(scheme.stopKey ? [scheme.stopKey] : []), 'z', 'x', 'c', 'g', 'v', 't',
    ];
    assert.deepEqual(used.filter((key, i) => used.indexOf(key) !== i), [], scheme.id);
    const slots = new Set([...Object.values(scheme.moveKeys), ...Object.values(scheme.mouseMoves)]);
    assert.deepEqual([...slots].sort(), [0, 1, 2, 3], scheme.id);
    if (scheme.walkButton !== null) assert.equal(scheme.mouseMoves[scheme.walkButton], undefined);
  }
});

test('o esquema escolhido é guardado; sem escolha vale o teclado', () => {
  assert.equal(defaultSettings.controls, 'classic');
  assert.equal(readSettings(JSON.stringify({ controls: 'moba', aimAssist: false })).controls, 'moba');
  assert.equal(readSettings(JSON.stringify({ controls: 'moba', aimAssist: false })).aimAssist, false);
  assert.equal(readSettings(JSON.stringify({ controls: 'xyz' })).controls, 'classic');
});

test('a mira assistida gruda no inimigo mais perto do ponteiro, só se estiver perto', () => {
  const near = { x: 5, y: 5, radius: 0.5 };
  const far = { x: 12, y: 5, radius: 0.5 };
  assert.equal(assistTarget([6, 5], [far, near]), near);
  assert.equal(assistTarget([9, 5], [far, near]), null);
});

test('andar até o ponto clicado chega lá e para', () => {
  const at = { x: 2, y: 2 };
  const goal = { x: 6, y: 5 };
  for (let i = 0; i < 400; i += 1) {
    const way = walkToward(null, at, goal);
    if (!way) break;
    at.x += way[0] * 0.05;
    at.y += way[1] * 0.05;
  }
  assert.equal(walkToward(null, at, goal), null);
});

test('o clique contorna um obstáculo no meio do caminho', () => {
  const walls = new Uint8Array(ARENA.width * ARENA.height);
  for (let row = 3; row <= 11; row += 1) walls[row * ARENA.width + 10] = 2;
  const at = { x: 6, y: 7, radius: 0.5 };
  const goal = { x: 15, y: 7 };
  for (let i = 0; i < 900; i += 1) {
    const way = walkToward(walls, at, goal);
    if (!way) break;
    [at.x, at.y] = step(walls, at, at.x + way[0] * 0.08, at.y + way[1] * 0.08);
  }
  assert.ok(Math.hypot(at.x - goal.x, at.y - goal.y) < 0.5, `${at.x} ${at.y}`);
});
