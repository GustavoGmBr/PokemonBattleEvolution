// O chão de cada luta: recorte da zona em que o jogador está (selvagens), estádio (treinadores e ginásios)
// e arena do tipo (chefes). Cada tile da arena vira `artTile` pixels, como na arte das zonas.
import { ARENA, HIGH, LOW, spawnPoint, type Walls } from '@pokesim-evolution/engine';
import { wildMaps, type WildMapId } from '@pokesim-evolution/data/wild-maps';
import { palettes } from './battle-fx/glyphs';
import { artTile, renderZone } from './zone-art';
import { hash2, isWalkableTile, terrain, type Zone } from './zone-gen';
import { themes } from './zone-themes';
import { zoneOf } from './zones';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Onde a luta começa: o jogador e cada inimigo (`foes` deles). */
function startPoints(foes: number): [number, number][] {
  return [[ARENA.width / 2 - 3, ARENA.height / 2], ...Array.from({ length: Math.max(1, foes) }, (_, i) => spawnPoint(i, 'wild'))];
}

/** Abre o chão em volta de cada ponto de partida e um caminho do jogador até cada inimigo. */
function clearStarts(zone: Zone, foes: number) {
  const [player, ...others] = startPoints(foes);
  const clear = (x: number, y: number, radius: number) => {
    for (let ty = Math.floor(y - radius); ty <= Math.floor(y + radius); ty += 1) {
      for (let tx = Math.floor(x - radius); tx <= Math.floor(x + radius); tx += 1) {
        const i = ty * zone.cols + tx;
        if (tx >= 0 && ty >= 0 && tx < zone.cols && ty < zone.rows && !isWalkableTile(zone.tiles[i]!)) zone.tiles[i] = terrain.grass;
      }
    }
  };
  clear(...player!, 1.5);
  for (const [x, y] of others) {
    clear(x, y, 1.5);
    const steps = Math.ceil(Math.hypot(x - player![0], y - player![1]) * 2);
    for (let i = 0; i <= steps; i += 1) clear(player![0] + ((x - player![0]) * i) / steps, player![1] + ((y - player![1]) * i) / steps, 0.7);
  }
}

/** O pedaço da zona em volta do ponto (em tiles), com os obstáculos dela. */
export function wildCrop(zone: Zone, x: number, y: number, foes = 1): Zone {
  const { width: cols, height: rows } = ARENA;
  const left = clamp(Math.round(x - cols / 2), 0, zone.cols - cols);
  const top = clamp(Math.round(y - rows / 2), 0, zone.rows - rows);
  const tiles = new Uint8Array(cols * rows);
  for (let ty = 0; ty < rows; ty += 1) {
    for (let tx = 0; tx < cols; tx += 1) {
      let tile = zone.tiles[(top + ty) * zone.cols + left + tx]!;
      // Construção e portão não fazem sentido pela metade.
      if (tile === terrain.barn) tile = terrain.grass;
      if (tile === terrain.gate) tile = terrain.trail;
      tiles[ty * cols + tx] = tile;
    }
  }
  const crop: Zone = { cols, rows, tiles, gates: [], barn: null, fence: zone.fence };
  clearStarts(crop, foes);
  return crop;
}

/** Os obstáculos do chão para o motor. O que estiver livre mas cercado também é fechado, para ninguém ficar preso lá. */
export function wallsOf(zone: Zone): Walls {
  const walls = new Uint8Array(zone.tiles.length);
  zone.tiles.forEach((tile, i) => {
    if (!isWalkableTile(tile)) walls[i] = tile === terrain.water || tile === terrain.fence ? LOW : HIGH;
  });
  const [x, y] = startPoints(1)[0]!;
  const seen = new Set([Math.floor(y) * zone.cols + Math.floor(x)]);
  for (const at of seen) {
    const col = at % zone.cols;
    for (const next of [col > 0 ? at - 1 : -1, col < zone.cols - 1 ? at + 1 : -1, at - zone.cols, at + zone.cols]) {
      if (next >= 0 && next < walls.length && !walls[next]) seen.add(next);
    }
  }
  walls.forEach((wall, i) => { if (!wall && !seen.has(i)) walls[i] = LOW; });
  return walls;
}

/** O bioma que combina com o tipo. */
export const biomeOfType = (type: string): WildMapId =>
  wildMaps.find((map) => (map.types as readonly string[]).includes(type))?.id ?? 'campina';

export function wildScenery(map: WildMapId, x: number, y: number, foes = 1): { backdrop: HTMLCanvasElement; walls: Walls } | null {
  const zone = zoneOf(map);
  if (!zone) return null;
  const crop = wildCrop(zone, x, y, foes);
  return { backdrop: renderZone(crop, themes[map]), walls: wallsOf(crop) };
}

const colorOf = (type: string) => palettes[type as keyof typeof palettes] ?? palettes.normal;

/** Chão do bioma do tipo, cercado, com poças nos cantos e o selo do tipo no meio. */
export function bossZone(type: string): Zone {
  const { width: cols, height: rows } = ARENA;
  const tiles = new Uint8Array(cols * rows);
  for (let ty = 0; ty < rows; ty += 1) {
    for (let tx = 0; tx < cols; tx += 1) {
      const edge = Math.min(tx, ty, cols - 1 - tx, rows - 1 - ty);
      const corner = Math.hypot(Math.min(tx, cols - 1 - tx) - 2.5, Math.min(ty, rows - 1 - ty) - 2.5) < 2.2;
      tiles[ty * cols + tx] = edge === 0 ? terrain.tree : corner ? terrain.water
        : edge === 1 && hash2(tx, ty, 5) > 0.55 ? terrain.rock : hash2(tx, ty, 9) > 0.93 ? terrain.flowers : terrain.grass;
    }
  }
  return { cols, rows, tiles, gates: [], barn: null, fence: 'rails' };
}

export function bossScenery(type: string): HTMLCanvasElement {
  const canvas = renderZone(bossZone(type), themes[biomeOfType(type)]);
  const g = canvas.getContext('2d')!;
  const { light, mid, dark } = colorOf(type);
  const [x, y] = [canvas.width / 2, canvas.height / 2];
  const ring = (radius: number, color: string, width: number) => {
    g.strokeStyle = color;
    g.lineWidth = width * artTile;
    g.beginPath();
    g.arc(x, y, radius * artTile, 0, Math.PI * 2);
    g.stroke();
  };
  g.globalAlpha = 0.16;
  g.fillStyle = mid;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.beginPath();
  g.arc(x, y, 5.5 * artTile, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 0.6;
  ring(5.5, dark, 0.35);
  ring(4.8, mid, 0.18);
  ring(1.6, light, 0.2);
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    g.fillStyle = light;
    g.beginPath();
    g.arc(x + Math.cos(angle) * 5.15 * artTile, y + Math.sin(angle) * 5.15 * artTile, artTile * 0.3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  return canvas;
}

/** Quadra de ginásio: piso, linhas, selo no meio na cor do tipo e arquibancada nas bordas. */
export function stadiumScenery(type: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ARENA.width * artTile;
  canvas.height = ARENA.height * artTile;
  const g = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const { light, mid, dark } = colorOf(type);
  const t = artTile;
  g.fillStyle = '#2a3140';
  g.fillRect(0, 0, width, height);
  // Plateia: pontinhos coloridos em volta da quadra.
  const crowd = ['#e2e8f0', '#fca5a5', '#93c5fd', '#fde68a', light, mid];
  for (let y = 0; y < height; y += 6) {
    for (let x = 0; x < width; x += 6) {
      if (x > t && x < width - t && y > t && y < height - t) continue;
      g.fillStyle = crowd[Math.floor(hash2(x, y, 3) * crowd.length)]!;
      g.fillRect(x + 1, y + 1, 3, 3);
    }
  }
  g.fillStyle = dark;
  g.fillRect(t, t, width - 2 * t, height - 2 * t);
  for (let row = 0; row < ARENA.height - 3; row += 1) {
    for (let col = 0; col < ARENA.width - 3; col += 1) {
      g.fillStyle = (row + col) % 2 ? '#a89a80' : '#b3a58a';
      g.fillRect((col + 1.5) * t, (row + 1.5) * t, t, t);
    }
  }
  g.strokeStyle = '#f8fafc';
  g.lineWidth = 3;
  g.strokeRect(2.2 * t, 2.2 * t, width - 4.4 * t, height - 4.4 * t);
  g.beginPath();
  g.moveTo(width / 2, 2.2 * t);
  g.lineTo(width / 2, height - 2.2 * t);
  g.stroke();
  g.beginPath();
  g.arc(width / 2, height / 2, 3 * t, 0, Math.PI * 2);
  g.globalAlpha = 0.45;
  g.fillStyle = mid;
  g.fill();
  g.globalAlpha = 1;
  g.stroke();
  g.beginPath();
  g.arc(width / 2, height / 2, 0.9 * t, 0, Math.PI * 2);
  g.fillStyle = light;
  g.fill();
  g.stroke();
  return canvas;
}
