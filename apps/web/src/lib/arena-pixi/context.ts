// O pincel da arena em PixiJS: os mesmos comandos de desenho, só que viram formas, sprites e textos na placa de vídeo.
// Os Pokémon, o cenário, os avisos e as animações dos golpes passam todos por aqui.
import { Color, Container, Graphics, Sprite, Text, type BLEND_MODES } from 'pixi.js';
import type { GlyphKind, Palette } from '../battle-fx/glyphs';
import { arcSteps, dashes, IDENTITY, multiply, scaleOfMatrix, sweep, type Matrix } from './geometry';
import { frameTexture, GLYPH_RADIUS, glyphTexture, lightTexture, silhouetteOf } from './textures';

type Gradient = { radial: [number, number, number]; stops: [number, string][]; addColorStop: (at: number, color: string) => void };
type State = {
  matrix: Matrix; globalAlpha: number; fillStyle: string | Gradient; strokeStyle: string; lineWidth: number; lineCap: CanvasLineCap; lineJoin: CanvasLineJoin;
  dash: readonly number[]; font: string; textAlign: CanvasTextAlign; textBaseline: CanvasTextBaseline; filter: string; globalCompositeOperation: string;
};
type Path = { points: number[]; closed: boolean };

const colors = new Map<string, { color: number; alpha: number }>();
function paint(style: string) {
  let found = colors.get(style);
  if (!found) {
    const parsed = new Color(style.replace(/,\s*\.(\d)/, ',0.$1'));
    found = { color: parsed.toNumber(), alpha: parsed.alpha };
    if (colors.size > 2000) colors.clear();
    colors.set(style, found);
  }
  return found;
}

/** Objetos reaproveitados de um quadro para o outro. */
function pool<T>(make: () => T) {
  const all: T[] = [];
  let used = 0;
  return { next: () => all[used] ?? (all[used] = make(), all[used]!), take() { const item = this.next(); used += 1; return item; }, reset: () => { used = 0; } };
}

let meter: CanvasRenderingContext2D | null = null;

export class PixiContext {
  readonly layer = new Container();
  readonly canvas = { width: 1, height: 1 };
  imageSmoothingEnabled = false;
  /** as formas das animações saem de texturas prontas (`stamp`) */
  readonly stamps = true;
  private state: State = PixiContext.fresh();
  private saved: State[] = [];
  private paths: Path[] = [];
  private shapes = pool(() => new Graphics());
  private sprites = pool(() => new Sprite());
  private texts = new Map<string, { items: Text[]; used: number; idle: number }>();
  private open: Graphics | null = null;
  private openBlend: BLEND_MODES = 'normal';
  private outline: { text: string; x: number; y: number; color: string; width: number } | null = null;

  private static fresh(): State {
    return { matrix: IDENTITY, globalAlpha: 1, fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', dash: [], font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', filter: 'none', globalCompositeOperation: 'source-over' };
  }

  get globalAlpha() { return this.state.globalAlpha; }
  set globalAlpha(value: number) { this.state.globalAlpha = value; }
  get fillStyle() { return this.state.fillStyle as string; }
  set fillStyle(value: string | Gradient) { this.state.fillStyle = value; }
  get strokeStyle() { return this.state.strokeStyle; }
  set strokeStyle(value: string) { this.state.strokeStyle = value; }
  get lineWidth() { return this.state.lineWidth; }
  set lineWidth(value: number) { this.state.lineWidth = value; }
  set lineCap(value: CanvasLineCap) { this.state.lineCap = value; }
  set lineJoin(value: CanvasLineJoin) { this.state.lineJoin = value; }
  set font(value: string) { this.state.font = value; }
  set textAlign(value: CanvasTextAlign) { this.state.textAlign = value; }
  set textBaseline(value: CanvasTextBaseline) { this.state.textBaseline = value; }
  set filter(value: string) { this.state.filter = value; }
  set globalCompositeOperation(value: string) { this.state.globalCompositeOperation = value; }

  /** Começa o quadro: esvazia a camada. */
  begin(width: number, height: number) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.layer.removeChildren();
    this.shapes.reset();
    this.sprites.reset();
    for (const [key, entry] of this.texts) {
      entry.idle = entry.used ? 0 : entry.idle + 1;
      entry.used = 0;
      // Textos sem uso há alguns segundos são descartados.
      if (entry.idle > 600) { for (const text of entry.items) text.destroy(); this.texts.delete(key); }
    }
    this.state = PixiContext.fresh();
    this.saved = [];
    this.paths = [];
    this.open = null;
  }

  destroy() {
    this.layer.removeChildren();
    this.layer.destroy();
  }

  save() { this.saved.push({ ...this.state }); }
  restore() { const last = this.saved.pop(); if (last) this.state = last; }
  private apply(matrix: Matrix) { this.state.matrix = multiply(this.state.matrix, matrix); }
  translate(x: number, y: number) { this.apply([1, 0, 0, 1, x, y]); }
  scale(x: number, y: number) { this.apply([x, 0, 0, y, 0, 0]); }
  rotate(angle: number) { this.apply([Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0]); }
  setLineDash(pattern: readonly number[]) { this.state.dash = pattern; }

  // Caminhos: tudo vira pontos já transformados.
  beginPath() { this.paths = []; }
  private push(x: number, y: number) {
    const [a, b, c, d, tx, ty] = this.state.matrix;
    let path = this.paths[this.paths.length - 1];
    if (!path || path.closed) { path = { points: [], closed: false }; this.paths.push(path); }
    path.points.push(a * x + c * y + tx, b * x + d * y + ty);
  }
  private current: readonly [number, number] = [0, 0];
  moveTo(x: number, y: number) { this.paths.push({ points: [], closed: false }); this.push(x, y); this.current = [x, y]; }
  lineTo(x: number, y: number) { this.push(x, y); this.current = [x, y]; }
  closePath() { const path = this.paths[this.paths.length - 1]; if (path) path.closed = true; }
  private curve(at: (t: number) => readonly [number, number]) {
    for (let i = 1; i <= 8; i += 1) this.push(...at(i / 8));
    this.current = at(1);
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
    const [x0, y0] = this.current;
    this.curve((t) => [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y]);
  }
  bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number) {
    const [x0, y0] = this.current;
    const at = (t: number, p0: number, p1: number, p2: number, p3: number) => (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3;
    this.curve((t) => [at(t, x0, ax, bx, x), at(t, y0, ay, by, y)]);
  }
  ellipse(x: number, y: number, rx: number, ry: number, rotation: number, start: number, end: number, counter = false) {
    const angle = sweep(start, end, counter);
    const steps = arcSteps(Math.max(rx, ry) * scaleOfMatrix(this.state.matrix), angle);
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    for (let i = 0; i <= steps; i += 1) {
      const a = start + (angle * i) / steps;
      const px = Math.cos(a) * rx;
      const py = Math.sin(a) * ry;
      this.push(x + px * cos - py * sin, y + px * sin + py * cos);
    }
    this.current = [x + Math.cos(start + angle) * rx * cos - Math.sin(start + angle) * ry * sin, y + Math.cos(start + angle) * rx * sin + Math.sin(start + angle) * ry * cos];
  }
  arc(x: number, y: number, radius: number, start: number, end: number, counter = false) { this.ellipse(x, y, radius, radius, 0, start, end, counter); }
  rect(x: number, y: number, width: number, height: number) {
    this.moveTo(x, y);
    this.lineTo(x + width, y);
    this.lineTo(x + width, y + height);
    this.lineTo(x, y + height);
    this.closePath();
  }
  roundRect(x: number, y: number, width: number, height: number, radius = 0) {
    const r = Math.min(typeof radius === 'number' ? radius : 0, width / 2, height / 2);
    this.moveTo(x + r, y);
    this.arc(x + width - r, y + r, r, -Math.PI / 2, 0);
    this.arc(x + width - r, y + height - r, r, 0, Math.PI / 2);
    this.arc(x + r, y + height - r, r, Math.PI / 2, Math.PI);
    this.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    this.closePath();
  }

  private blend(): BLEND_MODES { return this.state.globalCompositeOperation === 'lighter' ? 'add' : 'normal'; }

  private graphics(): Graphics {
    const blend = this.blend();
    if (this.open && this.openBlend === blend) return this.open;
    const shape = this.shapes.take();
    shape.clear();
    shape.blendMode = blend;
    this.layer.addChild(shape);
    this.open = shape;
    this.openBlend = blend;
    return shape;
  }

  private sprite(): Sprite {
    const sprite = this.sprites.take();
    sprite.blendMode = this.blend();
    sprite.tint = 0xffffff;
    sprite.anchor.set(0);
    this.layer.addChild(sprite);
    // O que vier depois precisa ficar por cima do sprite.
    this.open = null;
    return sprite;
  }

  fill() {
    if (typeof this.state.fillStyle !== 'string') return;
    const { color, alpha } = paint(this.state.fillStyle);
    const opacity = alpha * this.state.globalAlpha;
    if (opacity <= 0.004) return;
    const shape = this.graphics();
    for (const { points } of this.paths) if (points.length >= 6) shape.poly(points, true).fill({ color, alpha: Math.min(1, opacity) });
  }

  stroke() {
    const { color, alpha } = paint(this.state.strokeStyle);
    const opacity = alpha * this.state.globalAlpha;
    const width = this.state.lineWidth * scaleOfMatrix(this.state.matrix);
    if (opacity <= 0.004 || width <= 0) return;
    const shape = this.graphics();
    const style = { color, alpha: Math.min(1, opacity), width, cap: this.state.lineCap, join: this.state.lineJoin } as const;
    const dash = this.state.dash.map((part) => part * scaleOfMatrix(this.state.matrix));
    for (const { points, closed } of this.paths) {
      if (points.length < 4) continue;
      const line = closed ? [...points, points[0]!, points[1]!] : points;
      for (const piece of dash.length ? dashes(line, dash) : [line]) {
        shape.moveTo(piece[0]!, piece[1]!);
        for (let i = 2; i < piece.length; i += 2) shape.lineTo(piece[i]!, piece[i + 1]!);
        if (!dash.length && closed) shape.closePath();
        shape.stroke(style);
      }
    }
  }

  fillRect(x: number, y: number, width: number, height: number) {
    const style = this.state.fillStyle;
    if (typeof style !== 'string') { this.glow(style); return; }
    const kept = this.paths;
    this.paths = [];
    this.rect(x, y, width, height);
    this.fill();
    this.paths = kept;
  }
  strokeRect(x: number, y: number, width: number, height: number) {
    const kept = this.paths;
    this.paths = [];
    this.rect(x, y, width, height);
    this.stroke();
    this.paths = kept;
  }

  createRadialGradient(x: number, y: number, _r0: number, _x1: number, _y1: number, radius: number): Gradient {
    const gradient: Gradient = { radial: [x, y, radius], stops: [], addColorStop: (at, color) => { gradient.stops.push([at, color]); } };
    return gradient;
  }
  private glow({ radial: [x, y, radius], stops }: Gradient) {
    const middle = stops[Math.min(1, stops.length - 1)];
    if (!middle) return;
    const { color, alpha } = paint(middle[1]);
    const sprite = this.sprite();
    sprite.texture = lightTexture();
    sprite.blendMode = 'add';
    sprite.tint = color;
    sprite.alpha = Math.min(1, alpha * 1.6 * this.state.globalAlpha);
    this.place(sprite, [1, 0, 0, 1, x - radius, y - radius], (radius * 2) / 128, (radius * 2) / 128);
  }

  private place(node: Sprite | Text, local: Matrix, scaleX: number, scaleY: number) {
    const [a, b, c, d, tx, ty] = multiply(multiply(this.state.matrix, local), [scaleX, 0, 0, scaleY, 0, 0]);
    const rotation = Math.atan2(b, a);
    const sx = Math.hypot(a, b);
    const sy = sx ? (a * d - b * c) / sx : 0;
    node.position.set(tx, ty);
    node.rotation = rotation;
    node.scale.set(sx, sy);
    node.skew.set(0);
  }

  drawImage(image: HTMLImageElement | HTMLCanvasElement, ...args: number[]) {
    if (image instanceof HTMLImageElement && (!image.complete || !image.naturalWidth)) return;
    const natural = image instanceof HTMLImageElement ? [image.naturalWidth, image.naturalHeight] : [image.width, image.height];
    const [sx, sy, sw, sh, dx, dy, dw, dh] = args.length === 8 ? args as [number, number, number, number, number, number, number, number]
      : [0, 0, natural[0]!, natural[1]!, args[0]!, args[1]!, args[2] ?? natural[0]!, args[3] ?? natural[1]!];
    const put = (source: HTMLImageElement | HTMLCanvasElement, alpha: number) => {
      const sprite = this.sprite();
      sprite.texture = frameTexture(source, sx, sy, sw, sh);
      sprite.alpha = Math.min(1, alpha);
      this.place(sprite, [1, 0, 0, 1, dx, dy], dw / sw, dh / sh);
    };
    put(image, this.state.globalAlpha);
    // brightness(n) do canvas: um clarão branco por cima do próprio desenho.
    const bright = Number(/brightness\(([\d.]+)\)/.exec(this.state.filter)?.[1] ?? 1);
    if (bright > 1) put(silhouetteOf(image), this.state.globalAlpha * Math.min(1, 1 - 1 / bright));
  }

  /** Uma das formas das animações, já pronta em textura. */
  stamp(kind: GlyphKind, x: number, y: number, size: number, rotation: number, pal: Palette, alpha: number) {
    if (alpha <= 0.01 || size <= 0.2) return;
    const sprite = this.sprite();
    sprite.texture = glyphTexture(kind, pal);
    sprite.anchor.set(0.5);
    sprite.alpha = Math.min(1, alpha) * this.state.globalAlpha;
    this.place(sprite, [Math.cos(rotation), Math.sin(rotation), -Math.sin(rotation), Math.cos(rotation), x, y], size / GLYPH_RADIUS, size / GLYPH_RADIUS);
  }

  measureText(text: string): { width: number } {
    meter ??= document.createElement('canvas').getContext('2d')!;
    meter.font = this.state.font;
    return meter.measureText(text);
  }
  strokeText(text: string, x: number, y: number) {
    this.outline = { text, x, y, color: this.state.strokeStyle, width: this.state.lineWidth };
  }
  fillText(text: string, x: number, y: number) {
    const outline = this.outline && this.outline.text === text && this.outline.x === x && this.outline.y === y ? this.outline : null;
    this.outline = null;
    const match = /^\s*(\d{3}|bold)?\s*([\d.]+)px\s+(.+)$/.exec(this.state.font);
    if (!match) return;
    const size = Math.max(1, Math.round(Number(match[2])));
    const fill = typeof this.state.fillStyle === 'string' ? this.state.fillStyle : '#ffffff';
    const key = `${text}|${size}|${match[1] ?? ''}|${fill}|${outline ? `${outline.color}${Math.round(outline.width)}` : ''}`;
    let entry = this.texts.get(key);
    if (!entry) { entry = { items: [], used: 0, idle: 0 }; this.texts.set(key, entry); }
    let node = entry.items[entry.used];
    if (!node) {
      node = new Text({
        text,
        style: {
          fontFamily: match[3]!.split(',')[0]!.replaceAll('"', '').trim(), fontSize: size, fontWeight: (match[1] ?? '400') as '400', fill,
          ...(outline ? { stroke: { color: outline.color, width: outline.width, join: 'round' as const } } : {}),
        },
      });
      entry.items[entry.used] = node;
    }
    entry.used += 1;
    const align = this.state.textAlign;
    node.anchor.set(align === 'center' ? 0.5 : align === 'right' || align === 'end' ? 1 : 0, this.state.textBaseline === 'middle' ? 0.5 : this.state.textBaseline === 'top' ? 0 : 0.78);
    node.alpha = Math.min(1, this.state.globalAlpha);
    this.place(node, [1, 0, 0, 1, x, y], 1, 1);
    this.layer.addChild(node);
    this.open = null;
  }

  /** Para quem desenha com o contexto do canvas. */
  get context(): CanvasRenderingContext2D { return this as unknown as CanvasRenderingContext2D; }
}
