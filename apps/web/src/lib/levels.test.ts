import assert from 'node:assert/strict';
import test from 'node:test';
import challenges from '@pokesim-evolution/data/challenges';
import { expForLevel, levelForExp } from './battle/experience';
import { circuits, gymOpponents, scaledLevel } from './battle/challenges';
import { leaderLevel, LEVEL_LIMIT, nextLeaderLevel, REGION_TOP } from './levels';
import { createPokemon, readPokemon } from './pokemon-collection';

const order = challenges.regions.flatMap((region) => region.circuits).flatMap((circuit) => [...circuit.gyms, ...circuit.elite, circuit.champion]);

test('os líderes sobem sem voltar: Kanto até 100 e as outras regiões até 200', () => {
  const levels = order.map(({ slug }) => leaderLevel(slug));
  assert.ok(levels.every((level, index) => index === 0 || level >= levels[index - 1]!));
  assert.equal(levels[0], 15);
  assert.equal(leaderLevel(circuits[0]!.champion.slug), 100);
  assert.equal(levels[13], 101);
  assert.equal(levels.at(-1), REGION_TOP);
});

test('em toda a campanha o teto alcança o nível do adversário seguinte', () => {
  const defeated: string[] = [];
  for (const { slug } of order) {
    assert.equal(nextLeaderLevel(defeated), leaderLevel(slug), slug);
    defeated.push(slug);
  }
  assert.equal(nextLeaderLevel(defeated), REGION_TOP);
});

test('o líder luta no nível da campanha', () => {
  const johto = circuits[1]!;
  const [first] = gymOpponents(johto, []);
  assert.ok(first!.team.every((member) => member.level === 101));
  assert.equal(first!.cap, 101);
});

test('experiência e atributos continuam crescendo acima de 100', () => {
  for (const rate of ['fast', 'medium', 'medium-slow', 'slow', 'slow-then-very-fast', 'fast-then-very-slow'] as const) {
    for (const level of [99, 100, 101, 160, 161, 200, 1000, LEVEL_LIMIT]) {
      const exp = expForLevel(rate, level);
      assert.ok(Number.isSafeInteger(exp) && exp > expForLevel(rate, level - 1), `${rate} ${level}`);
      assert.equal(levelForExp(rate, exp), level, `${rate} ${level}`);
      assert.equal(levelForExp(rate, exp - 1), level - 1, `${rate} ${level}`);
    }
  }
  assert.equal(scaledLevel(500, 6), 506);
  const pokemon = createPokemon(1, { level: 350 });
  assert.equal(readPokemon(JSON.parse(JSON.stringify(pokemon)))!.level, 350);
});
