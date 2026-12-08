// Texturas criadas por código e guardadas: formas das animações, luz, silhueta e recortes de folhas de imagem.
import { Rectangle, Texture } from 'pixi.js';
import { drawGlyph, type GlyphKind, type Palette } from '../battle-fx/glyphs';

/** Raio em pixels com que cada forma é desenhada na textura. */
export const GLYPH_RADIUS = 48;
const GLYPH_BOX = 224;

export function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

const glyphs = new Map<string, Texture>();
export function glyphTexture(kind: GlyphKind, pal: Palette): Texture {
  const key = `${kind}|${pal.dark}${pal.mid}${pal.light}${pal.glow}`;
  let texture = glyphs.get(key);
  if (!texture) {
    const canvas = makeCanvas(GLYPH_BOX, GLYPH_BOX);
    drawGlyph(canvas.getContext('2d')!, kind, GLYPH_BOX / 2, GLYPH_BOX / 2, GLYPH_RADIUS, 0, pal, 1);
    texture = Texture.from(canvas, true);
    texture.source.autoGenerateMipmaps = true;
    glyphs.set(key, texture);
  }
  return texture;
}

let soft: Texture | null = null;
/** Disco branco que some para as bordas: luzes, brilhos e partículas redondas. */
export function lightTexture(): Texture {
  if (!soft) {
    const canvas = makeCanvas(128, 128);
    const g = canvas.getContext('2d')!;
    const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,.55)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 128, 128);
    soft = Texture.from(canvas, true);
  }
  return soft;
}

type Source = HTMLImageElement | HTMLCanvasElement;
const bases = new WeakMap<Source, Texture>();
const frames = new WeakMap<Source, Map<string, Texture>>();

/** Recorte [x, y, w, h] de uma imagem, com os pixels sem borrar. */
export function frameTexture(source: Source, x: number, y: number, width: number, height: number): Texture {
  let base = bases.get(source);
  if (!base) {
    base = Texture.from(source, true);
    base.source.scaleMode = 'nearest';
    bases.set(source, base);
    frames.set(source, new Map());
  }
  const cut = frames.get(source)!;
  const key = `${x},${y},${width},${height}`;
  let texture = cut.get(key);
  if (!texture) {
    texture = new Texture({ source: base.source, frame: new Rectangle(x, y, width, height) });
    cut.set(key, texture);
  }
  return texture;
}

const silhouettes = new WeakMap<Source, HTMLCanvasElement>();
/** A mesma imagem toda branca, para o clarão. */
export function silhouetteOf(source: Source): HTMLCanvasElement {
  let canvas = silhouettes.get(source);
  if (!canvas) {
    canvas = makeCanvas(source.width, source.height);
    const g = canvas.getContext('2d')!;
    g.drawImage(source, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    silhouettes.set(source, canvas);
  }
  return canvas;
}
