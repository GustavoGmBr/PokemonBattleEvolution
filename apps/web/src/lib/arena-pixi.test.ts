import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCamera } from './arena-pixi/camera';
import { arcSteps, dashes, multiply, scaleOfMatrix, sweep } from './arena-pixi/geometry';

test('transformação e arcos seguem as regras do canvas', () => {
  const m = multiply([1, 0, 0, 1, 10, 5], [2, 0, 0, 2, 0, 0]);
  assert.deepEqual(m, [2, 0, 0, 2, 10, 5]);
  assert.equal(scaleOfMatrix(m), 2);
  assert.equal(sweep(0, Math.PI * 2), Math.PI * 2);
  assert.ok(Math.abs(sweep(0, -Math.PI / 2) - Math.PI * 1.5) < 1e-9);
  assert.ok(Math.abs(sweep(0, Math.PI / 2, true) + Math.PI * 1.5) < 1e-9);
  assert.ok(arcSteps(2, Math.PI * 2) >= 10 && arcSteps(500, Math.PI * 2) <= 64);
});

test('tracejado alterna traço e vão', () => {
  assert.deepEqual(dashes([0, 0, 10, 0], [3, 2]), [[0, 0, 3, 0], [5, 0, 8, 0]]);
  assert.deepEqual(dashes([0, 0, 4, 0], []), [[0, 0, 4, 0]]);
});

test('a câmera aproxima no impacto sem mostrar fora do campo e volta', () => {
  const camera = createCamera(28, 16);
  camera.punch(0.09, 0, 0);
  camera.update(1 / 60, null);
  const near = camera.view();
  assert.ok(near.zoom > 1);
  // A borda do campo nunca entra na tela.
  assert.ok(near.left <= 1e-9 && near.top <= 1e-9);
  assert.ok(near.left + 28 * near.zoom >= 28 - 1e-9 && near.top + 16 * near.zoom >= 16 - 1e-9);
  for (let i = 0; i < 120; i += 1) camera.update(1 / 60, null);
  assert.ok(Math.abs(camera.view().zoom - 1) < 0.001);
});

test('o ponteiro continua valendo com a câmera aproximada', () => {
  const camera = createCamera(28, 16);
  for (let i = 0; i < 90; i += 1) camera.update(1 / 60, { zoom: 1.45, x: 8, y: 6 });
  const { zoom, left, top } = camera.view();
  const [x, y] = camera.toWorld(left + 10 * zoom, top + 4 * zoom);
  assert.ok(Math.abs(x - 10) < 1e-9 && Math.abs(y - 4) < 1e-9);
});
