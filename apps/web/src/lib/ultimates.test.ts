import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentUltimate, GMAX_MOVES, STEP, stepArena, Z_MOVES } from '@pokesim-evolution/engine';
import { shopItems } from '@pokesim-evolution/data/shop-items';
import { startWildFight } from './arena-wild';
import { speciesOfForm } from './arena-modes';
import { perfectIvs } from './ivs';
import { readPokemon, type OwnedPokemon } from './pokemon-collection';
import { apply, newGame } from './test-game';
import { speciesBattleForms, usePokemonItem, zChoices, zCrystals } from './training';

function gameWith(species: number, extra: Partial<OwnedPokemon> = {}) {
  const game = newGame(8);
  const pokemon = { ...game.collection.team[0]!, uid: 'a', species, level: 70, exp: undefined, moves: ['flamethrower'], ...extra };
  return { ...game, collection: { ...game.collection, team: [pokemon] }, progress: { ...game.progress, bag: { 'firium-z': 1, 'waterium-z': 1 } } };
}

test('há um cristal na loja para cada Z-move', () => {
  const sold = shopItems.filter((item) => item.category === 'z').map((item) => item.name);
  assert.deepEqual(sold.sort(), Object.keys(zCrystals).sort());
  assert.deepEqual(Object.values(zCrystals).sort(), Object.keys(Z_MOVES).sort());
});

test('toda forma Gigantamax do jogo tem o seu golpe', () => {
  for (const form of Object.keys(GMAX_MOVES)) assert.ok(speciesOfForm(form), form);
  const gmax = Array.from({ length: 1025 }, (_, i) => speciesBattleForms(i + 1)).flat().filter((form) => form.kind === 'gmax');
  assert.deepEqual(gmax.filter((form) => !GMAX_MOVES[form.name]).map((form) => form.name), []);
});

test('o cristal libera o Z-move só em quem tem o tipo, é gasto e fica no save', () => {
  const game = gameWith(6);
  assert.deepEqual(zChoices(game.collection.team[0]!).map((choice) => choice.item).sort(), ['firium-z', 'flyinium-z']);
  const next = apply(game, usePokemonItem('a', zChoices(game.collection.team[0]!).find((choice) => choice.z === 'fire')!));
  assert.deepEqual(next.collection.team[0]!.zMoves, ['fire']);
  assert.equal(next.progress.bag['firium-z'], undefined);
  assert.deepEqual(readPokemon(next.collection.team[0])!.zMoves, ['fire']);
});

test('na batalha ele leva o Z-move liberado; sem cristal, nenhum', () => {
  const wild = { id: 'alvo', species: 19, level: 20, shiny: false, ivs: perfectIvs() };
  assert.equal(currentUltimate(startWildFight(gameWith(6), wild).arena), null);
  const { arena } = startWildFight(gameWith(6, { zMoves: ['fire'] }), wild);
  assert.equal(currentUltimate(arena)!.data.displayName, 'Inferno Overdrive');
  assert.equal(currentUltimate(arena)!.data.power, 175);
  stepArena(arena, { dx: 0, dy: 0, slot: null, ultimate: true }, STEP);
  assert.equal(arena.ultimates.length, 1);
});

test('Gigantamax em batalha usa o golpe G-Max da espécie', () => {
  const { arena } = startWildFight(gameWith(6, { unlocked: ['charizard-gmax'] }), { id: 'alvo', species: 19, level: 20, shiny: false, ivs: perfectIvs() });
  stepArena(arena, { dx: 0, dy: 0, slot: null, form: 'charizard-gmax' }, STEP);
  assert.equal(currentUltimate(arena)!.data.displayName, 'G-Max Wildfire');
});
