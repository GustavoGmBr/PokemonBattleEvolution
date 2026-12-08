import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoCommand, newPilot, spawnPoint, STEP, stepArena } from '@pokesim-evolution/engine';
import { startOpponentFight, startWildFight } from './arena-wild';
import { bossesOf, circuits, gymOpponents } from './battle/challenges';
import { beginFight, startRun, startTowerBattle, towerOf, towerOpponent } from './tower';
import { bossZone, wallsOf, wildCrop } from './arena-scenery';
import { apply, newGame, withBoxed } from './test-game';
import { perfectIvs } from './ivs';
import type { WildEncounter } from './wild';
import { terrain } from './zone-gen';
import { zoneOf, worldLayout } from './zones';

const encounter = (level = 2): WildEncounter => ({ id: 'alvo', species: 19, level, shiny: false, ivs: perfectIvs() });
const game = () => {
  const base = newGame();
  const team = base.collection.team.map((pokemon) => ({ ...pokemon, level: 30, exp: undefined }));
  return { ...base, collection: { ...base.collection, team }, progress: { ...base.progress, bag: { 'poke-ball': 3, 'master-ball': 1, potion: 2 } } };
};
/** O auto battle luta até o selvagem desmaiar. */
function beat(fight: ReturnType<typeof startWildFight>) {
  const pilot = newPilot();
  for (let i = 0; i < 120 / STEP && fight.arena.foes.some((foe) => foe.body.hp > 0); i += 1) {
    const command = autoCommand(fight.arena, pilot, STEP);
    fight.arena.pointer = command.pointer;
    stepArena(fight.arena, command, STEP);
    fight.arena.events = [];
  }
}

test('vencer um selvagem dá XP e dinheiro e tira o Pokémon do mapa', () => {
  const before = game();
  const fight = startWildFight(before, encounter(20), { random: () => 0.5 });
  beat(fight);
  assert.ok(fight.reward().some((text) => text.endsWith('XP')));
  assert.deepEqual(fight.reward(), []);
  const { battle, settle } = fight.finish();
  assert.equal(battle.result, 'win');
  const after = settle(before);
  assert.ok(after.state.progress.money > before.progress.money);
  assert.ok((after.state.collection.team[0]!.exp ?? 0) > 0);
});

test('capturar gasta a bola e guarda o Pokémon', () => {
  const before = game();
  const fight = startWildFight(before, encounter(), { random: () => 0.5 });
  beat(fight);
  const foe = fight.arena.foes[0]!;
  fight.arena.player.x = foe.body.x - 2;
  fight.arena.player.y = foe.body.y;
  fight.arena.pointer = null;
  stepArena(fight.arena, { dx: 0, dy: 0, slot: null, ball: 'master-ball' }, STEP);
  assert.equal(fight.balls()['master-ball'], 0);
  for (let i = 0; i < 6 / STEP; i += 1) stepArena(fight.arena, { dx: 0, dy: 0, slot: null }, STEP);
  const { battle, settle } = fight.finish();
  assert.equal(battle.result, 'captured');
  const { state, outcome } = settle(before);
  assert.equal(outcome.caughtAll.length, 1);
  assert.equal(outcome.caughtAll[0]!.ball, 'master-ball');
  assert.equal(state.progress.bag['master-ball'], undefined);
  assert.equal(state.progress.bag['poke-ball'], 3);
});

test('fugir mantém o selvagem, o HP perdido e os itens usados', () => {
  const before = game();
  const fight = startWildFight(before, encounter(), { random: () => 0.5 });
  const { player } = fight.arena;
  player.hp = Math.floor(player.maxHp / 4);
  stepArena(fight.arena, { dx: 0, dy: 0, slot: null, item: 'potion' }, STEP);
  const { battle, settle } = fight.finish();
  assert.equal(battle.result, 'fled');
  const { state } = settle(before);
  assert.equal(state.progress.bag.potion, 1);
  const hp = state.collection.team[0]!.hp!;
  assert.ok(hp > 0 && hp < battle.player.team[0]!.stats.hp);
});

test('uma horda entra com todos os membros e um líder', () => {
  const members = [3, 6, 4].map((level) => ({ level, shiny: false, ivs: perfectIvs() }));
  const fight = startWildFight(game(), { ...encounter(6), horde: members }, { random: () => 0.5 });
  assert.equal(fight.arena.foes.length, 3);
  assert.equal(fight.arena.foes.filter((foe) => foe.leader).length, 1);
  assert.equal(fight.arena.foes[1]!.leader, true);
});

test('o cenário de selvagem tem os obstáculos da zona, sem prender ninguém', () => {
  let obstacles = 0;
  for (const map of worldLayout.flat()) {
    const zone = zoneOf(map)!;
    for (const [x, y] of [[0, 0], [48, 28], [96, 56]] as const) {
      const crop = wildCrop(zone, x, y, 5);
      assert.equal(crop.tiles.length, 28 * 16);
      assert.ok(!crop.tiles.includes(terrain.barn));
      const walls = wallsOf(crop);
      obstacles += walls.filter(Boolean).length;
      // Todo ponto de partida é livre e alcançável a partir do jogador.
      for (let i = 0; i < 5; i += 1) {
        const [sx, sy] = spawnPoint(i, 'wild');
        assert.equal(walls[Math.floor(sy) * 28 + Math.floor(sx)], 0, `${map} ${x},${y} inimigo ${i}`);
      }
      assert.equal(walls[8 * 28 + 11], 0);
    }
  }
  assert.ok(obstacles > 0);
  assert.equal(wallsOf(bossZone('fire')).length, 28 * 16);
});

test('queimadura sai da luta junto, e some se um remédio for usado', () => {
  const before = game();
  const burned = startWildFight(before, encounter(), { random: () => 0.5 });
  burned.arena.player.effects.lasting = 'burn';
  assert.equal(burned.finish().settle(before).state.collection.team[0]!.status, 'burn');
  const sick = { ...before, collection: { ...before.collection, team: before.collection.team.map((one) => ({ ...one, status: 'poison' as const })) }, progress: { ...before.progress, bag: { antidote: 1 } } };
  const cured = startWildFight(sick, encounter(), { random: () => 0.5 });
  stepArena(cured.arena, { dx: 0, dy: 0, slot: null, item: 'antidote' }, STEP);
  const { state } = cured.finish().settle(sick);
  assert.equal(state.collection.team[0]!.status, null);
  assert.equal(state.progress.bag.antidote, undefined);
});

test('fugir pode falhar contra um selvagem muito mais rápido, e cada tentativa ajuda', () => {
  const fight = startWildFight(game(), encounter(100), { random: () => 0.99 });
  let tries = 1;
  while (!fight.tryFlee() && tries < 20) tries += 1;
  assert.ok(tries > 1 && tries < 20);
});

test('a pesquisa Persistência dá mais tentativas de captura', () => {
  const base = game();
  const researched = { ...base, progress: { ...base.progress, research: { persistence: 4 } } };
  assert.equal(startWildFight(base, encounter()).arena.foes[0]!.attempts, 3);
  assert.equal(startWildFight(researched, encounter()).arena.foes[0]!.attempts, 7);
});

/** Derruba os adversários um a um, sem lutar. */
function sweep(arena: ReturnType<typeof startOpponentFight>['arena']) {
  for (let i = 0; i < 60 / STEP && !arena.outcome; i += 1) {
    for (const foe of arena.foes) if (foe.state === 'active') { foe.body.hp = 0; foe.state = 'down'; foe.timer = 0.1; }
    stepArena(arena, { dx: 0, dy: 0, slot: null }, STEP);
  }
}

test('vencer um líder de ginásio paga, dá a insígnia e cura a equipe', () => {
  const base = game();
  const start = { ...base, progress: { ...base.progress, badges: 0 } };
  const brock = gymOpponents(circuits[0]!, [])[0]!;
  const fight = startOpponentFight(start, brock, { random: () => 0.5 });
  assert.ok(fight.arena.boss);
  sweep(fight.arena);
  const { battle, settle } = fight.finish();
  assert.equal(battle.result, 'win');
  const { state } = settle(start);
  assert.equal(state.progress.badges, 1);
  assert.ok(state.progress.challenges.defeated.includes(brock.id));
  assert.ok(state.progress.money > start.progress.money);
});

test('o chefe aguenta mais e pode ser capturado depois de vencido', () => {
  const before = game();
  const boss = bossesOf(7)[0]!;
  const fight = startOpponentFight(before, boss, { random: () => 0.5 });
  assert.ok(fight.arena.foes[0]!.body.unyielding);
  sweep(fight.arena);
  const { settle } = fight.finish();
  const { state } = settle(before, { spent: { 'master-ball': 1 }, caught: 'master-ball' });
  assert.equal(state.progress.bag['master-ball'], undefined);
  assert.equal(state.collection.team.length, before.collection.team.length + 1);
});

test('na Torre não há itens e a vitória avança a corrida', () => {
  const { game: boxed, uids } = withBoxed(newGame(4), [6, 9, 3]);
  const entered = apply(apply(boxed, startRun(uids, 1234)), beginFight);
  const run = towerOf(entered.progress).run!;
  const fight = startOpponentFight(entered, { ...towerOpponent(run), start: () => startTowerBattle(run) });
  assert.equal(Object.values(fight.arena.bag).reduce((a, b) => a + b, 0), 0);
  sweep(fight.arena);
  const { state } = fight.finish().settle(entered);
  assert.equal(towerOf(state.progress).run!.wins, 1);
});
