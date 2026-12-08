// Explosões em folha de quadros (4 × 4) das ultimates. Sem arte própria, a folha é pintada por código;
// uma folha desenhada à mão entra por `artSheets`, sem mudar o resto.
import { Rectangle, Texture } from 'pixi.js';
import { palettes, type FxType } from '../battle-fx/glyphs';
import { makeCanvas } from './textures';

export const SHEET_SIDE = 4;
export const SHEET_FRAMES = SHEET_SIDE * SHEET_SIDE;
const CELL = 192;

/** Folhas de artista por tipo: arquivo em `public/efeitos/`, 4 × 4 quadros. Ex.: `{ fire: 'explosao-fogo.png' }`. */
export const artSheets: Partial<Record<FxType, string>> = {};

const noise = (i: number, salt = 0) => {
  const value = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

function paintSheet(type: FxType) {
  const pal = palettes[type];
  const canvas = makeCanvas(CELL * SHEET_SIDE, CELL * SHEET_SIDE);
  const g = canvas.getContext('2d')!;
  const puff = (x: number, y: number, radius: number, color: string, alpha: number) => {
    if (radius <= 0 || alpha <= 0) return;
    const gradient = g.createRadialGradient(x, y, radius * 0.35, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, `${color}00`);
    g.globalAlpha = Math.min(1, alpha);
    g.fillStyle = gradient;
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    g.fill();
  };
  for (let frame = 0; frame < SHEET_FRAMES; frame += 1) {
    const t = frame / (SHEET_FRAMES - 1);
    const grow = 1 - (1 - t) ** 3;
    const cx = (frame % SHEET_SIDE) * CELL + CELL / 2;
    const cy = Math.floor(frame / SHEET_SIDE) * CELL + CELL / 2;
    // Camadas de fora para dentro: contorno escuro, corpo e miolo, que se apaga primeiro.
    for (const [color, reach, size, count, until] of [[pal.dark, 0.34, 0.17, 22, 1], [pal.mid, 0.28, 0.16, 18, 0.85], [pal.glow, 0.2, 0.14, 14, 0.7], [pal.light, 0.1, 0.13, 9, 0.5]] as const) {
      for (let i = 0; i < count; i += 1) {
        const angle = noise(i, reach * 50) * Math.PI * 2;
        const distance = CELL * reach * grow * (0.35 + noise(i, 2) * 0.65);
        const radius = CELL * size * (0.4 + grow * 0.8) * (0.6 + noise(i, 3) * 0.6) * (1 - Math.max(0, t - 0.55) * 1.1);
        puff(cx + Math.cos(angle) * distance, cy + Math.sin(angle) * distance - t * CELL * 0.08, radius, color, (until - t) * 3);
      }
    }
    puff(cx, cy, CELL * 0.3 * (1 - t), '#ffffff', 1 - t * 3);
  }
  g.globalAlpha = 1;
  return canvas;
}

const cache = new Map<FxType, Texture[]>();
export function explosionFrames(type: string): Texture[] {
  const kind = (type in palettes ? type : 'normal') as FxType;
  let frames = cache.get(kind);
  if (!frames) {
    const art = artSheets[kind];
    let base: Texture;
    if (art) {
      const image = new Image();
      image.src = `${import.meta.env.BASE_URL}efeitos/${art}`;
      // Enquanto a folha não carrega, vale a pintada por código.
      if (!image.complete || !image.naturalWidth) {
        image.onload = () => cache.delete(kind);
        base = Texture.from(paintSheet(kind), true);
      } else base = Texture.from(image, true);
    } else base = Texture.from(paintSheet(kind), true);
    const width = base.source.width / SHEET_SIDE;
    const height = base.source.height / SHEET_SIDE;
    frames = Array.from({ length: SHEET_FRAMES }, (_, i) => new Texture({ source: base.source, frame: new Rectangle((i % SHEET_SIDE) * width, Math.floor(i / SHEET_SIDE) * height, width, height) }));
    cache.set(kind, frames);
  }
  return frames;
}
