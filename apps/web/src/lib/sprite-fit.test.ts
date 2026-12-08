import assert from 'node:assert/strict';
import test from 'node:test';
import { bodyRadius, sheetRow, sheetRowsOf, spriteFit } from './sprite-fit';

test('o tamanho segue a altura da Pokédex, com o treinador de régua', () => {
  const size = (sprite: string) => spriteFit(sprite).size;
  assert.ok(size('PIKACHU') < 1, 'Pikachu bate na cintura do treinador');
  assert.ok(size('PIKACHU') < size('CHARMANDER') && size('CHARMANDER') < size('CHARIZARD'));
  assert.ok(size('CHARIZARD') > 1.7 && size('CHARIZARD') < 2.4);
  assert.ok(size('WAILORD') <= 3.6 && size('JOLTIK') >= 0.75);
  assert.ok(size('CHARIZARD_gmax') > size('CHARIZARD_mega-x') && size('CHARIZARD_mega-x') > size('CHARIZARD'));
  assert.ok(bodyRadius('PIKACHU') < bodyRadius('SNORLAX'));
});

test('o Dreepy usa a ordem de linhas dele; as demais espécies, a padrão', () => {
  const rows = sheetRowsOf('DREEPY');
  // frente, esquerda, direita, costas → linhas 0, 2, 3, 1 da folha
  assert.deepEqual([0, 1, 2, 3].map((facing) => sheetRow(rows, facing)), [0, 2, 3, 1]);
  assert.equal(sheetRowsOf('PIKACHU'), undefined);
  assert.deepEqual([0, 1, 2, 3].map((facing) => sheetRow(undefined, facing)), [0, 1, 2, 3]);
});
