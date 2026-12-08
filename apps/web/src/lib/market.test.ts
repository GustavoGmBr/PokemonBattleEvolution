import assert from 'node:assert/strict';
import test from 'node:test';
import { getWildSpecies } from '@pokesim-evolution/data/wild-species';
import {
  buyEntry, discounted, marketPrice, marketSlots, needsSync, orderBasePrice, orderPokemon, orderPrice, orderableSpecies, pokemonValue,
  refreshMarket, refreshPriceOf, salesMultiplier, sellPokemon, syncStock,
} from './market';
import { ivStars } from './ivs';
import { createPokemon } from './pokemon-collection';
import { isRare } from './wild';
import { apply, newGame } from './test-game';

const hour = 60 * 60 * 1000;
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const withResearch = (research: Record<string, number>) => { const game = newGame(8); return { ...game, progress: { ...game.progress, research: research as never } }; };

test('o estoque premium tem perfeitas garantidas, sem espécies repetidas', () => {
  const game = newGame(8);
  const stock = syncStock(null, hour * 10, game.progress, seeded(7));
  assert.equal(stock.entries.length, marketSlots(game.progress).length);
  assert.equal(new Set(stock.entries.map((entry) => entry.species)).size, stock.entries.length);
  for (const entry of stock.entries) assert.ok(ivStars(entry.ivs) >= 2);
  assert.equal(stock.entries.filter((entry) => ivStars(entry.ivs) === 4).length >= 3, true);
  assert.equal(needsSync(stock, hour * 10 + 1000, game.progress), false);
  assert.equal(needsSync(stock, hour * 11, game.progress), true);
});

test('brilhante e Shadow são raros no estoque', () => {
  const { progress } = newGame(8);
  const random = seeded(11);
  const all = Array.from({ length: 500 }, () => syncStock(null, hour, progress, random).entries).flat();
  const shiny = all.filter((entry) => entry.shiny).length / all.length;
  const shadow = all.filter((entry) => entry.shadow).length / all.length;
  assert.ok(shiny > 0.01 && shiny < 0.03, `brilhante ${shiny}`);
  assert.ok(shadow > 0.004 && shadow < 0.018, `Shadow ${shadow}`);
  assert.ok(all.every((entry) => !(entry.shiny && entry.shadow)));
  assert.ok(all.filter((entry) => entry.shadow).every((entry) => ivStars(entry.ivs) === 4));
});

test('um fixado do estoque antigo não deixa vaga a mais', () => {
  const { progress } = newGame(8);
  const stock = syncStock(null, hour, progress, seeded(2));
  const old = { ...stock.entries[0]!, kind: undefined, shiny: true, favorite: true };
  assert.equal(syncStock({ period: stock.period, entries: [old] }, hour * 2, progress, seeded(4)).entries.length, marketSlots(progress).length);
});

test('as pesquisas do Mercado mudam preço, estoque e renovação', () => {
  const base = newGame(8).progress;
  assert.equal(discounted(base, 10_000), 10_000);
  const researched = withResearch({ haggle: 5, sales: 5, stock: 4, refresh: 5, rarity: 5 }).progress;
  assert.equal(discounted(researched, 10_000), 8_500);
  assert.equal(salesMultiplier(researched), 1.25);
  assert.equal(refreshPriceOf(base), 3_000);
  assert.equal(refreshPriceOf(researched), 500);
  assert.equal(marketSlots(researched).length, 8 + 4 + 3);
  assert.equal(marketSlots(researched).filter((kind) => kind === 'rare').length, 3);
});

test('o preço premium cresce com brilhante, Shadow, raro e estrelas', () => {
  assert.equal(marketPrice(false, 2), 10_000);
  assert.equal(marketPrice(false, 3), 100_000);
  assert.equal(marketPrice(false, 4), 250_000);
  assert.equal(marketPrice(true, 2), 2_000_000);
  assert.equal(marketPrice(true, 4), 2_000_000);
  assert.equal(marketPrice(false, 4, true), 5_000_000);
  assert.equal(marketPrice(false, 4, false, true), 750_000);
  const { progress } = newGame(8);
  for (const id of orderableSpecies(progress)) {
    assert.ok(orderPrice(progress, id, 'boa') >= 100_000);
    assert.ok(orderPrice(progress, id, 'perfeita') >= 250_000);
    assert.ok(orderPrice(progress, id, 'comum') < 100_000);
  }
});

test('comprar entrega o Pokémon e aplica o desconto', () => {
  const game = withResearch({ haggle: 5 });
  const funded = { ...game, progress: { ...game.progress, money: 10_000_000 } };
  const stock = syncStock(null, hour, funded.progress, seeded(3));
  const state = { ...funded, progress: { ...funded.progress, market: stock } };
  const entry = stock.entries[0]!;
  const bought = apply(state, buyEntry(entry.id, hour));
  assert.equal(bought.progress.money, 10_000_000 - discounted(funded.progress, entry.price));
  assert.equal(bought.progress.market!.entries.find((item) => item.id === entry.id)!.available, false);
  assert.ok(bought.progress.caughtSpecies.includes(entry.species));
  assert.match(String(buyEntry(entry.id, hour)(bought)), /já foi comprado/);
});

test('renovar custa o preço da pesquisa e mantém os fixados', () => {
  const game = withResearch({ refresh: 2 });
  const funded = { ...game, progress: { ...game.progress, money: 5_000 } };
  const stock = syncStock(null, hour, funded.progress, seeded(5));
  const pinned = { ...stock, entries: stock.entries.map((entry, index) => (index === 0 ? { ...entry, favorite: true } : entry)) };
  const next = apply({ ...funded, progress: { ...funded.progress, market: pinned } }, refreshMarket(hour));
  assert.equal(next.progress.money, 5_000 - 2_000);
  assert.ok(next.progress.market!.entries.some((entry) => entry.id === pinned.entries[0]!.id));
  assert.equal(next.progress.market!.entries.length, marketSlots(funded.progress).length);
});

test('a encomenda entrega a espécie escolhida com a qualidade pedida', () => {
  const game = newGame(8);
  const species = orderableSpecies(game.progress);
  assert.ok(species.length > 100);
  const id = species.find((candidate) => !isRare(getWildSpecies(candidate)!))!;
  const funded = { ...game, progress: { ...game.progress, money: 1_000_000 } };
  const ordered = apply(funded, orderPokemon(id, 'perfeita', seeded(9)));
  assert.equal(ordered.progress.money, 1_000_000 - orderPrice(funded.progress, id, 'perfeita'));
  const all = [...ordered.collection.team, ...ordered.collection.boxes.flatMap((box) => box.slots)];
  const received = all.find((pokemon) => pokemon && pokemon.species === id && pokemon.level === 1 && ivStars(pokemon.ivs) === 4);
  assert.ok(received);
  assert.match(String(orderPokemon(id, 'comum')({ ...game, progress: { ...game.progress, money: 0 } })), /insuficiente/);
  const early = { ...newGame(0), progress: { ...newGame(0).progress, money: 1_000_000 } };
  const locked = [...Array(1025).keys()].map((index) => index + 1).find((candidate) => { const entry = getWildSpecies(candidate); return entry && isRare(entry) && !orderableSpecies(early.progress).includes(candidate); })!;
  assert.ok(locked);
  assert.match(String(orderPokemon(locked, 'comum')(early)), /não pode ser encomendada/);
  assert.ok(orderBasePrice(id) > 0);
});

test('a Valorização aumenta o dinheiro da venda', () => {
  const game = withResearch({ sales: 5 });
  const extra = createPokemon(25, { uid: 'vende', level: 30 });
  const added = { ...game, collection: { ...game.collection, boxes: game.collection.boxes.map((box, index) => (index === 0 ? { ...box, slots: [extra, ...box.slots.slice(1)] } : box)) } };
  const sold = apply(added, sellPokemon(['vende']));
  assert.equal(sold.progress.money - added.progress.money, pokemonValue(extra, 1.25));
  assert.ok(pokemonValue(extra, 1.25) > pokemonValue(extra));
});
