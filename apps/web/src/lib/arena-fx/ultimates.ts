// Animações dos Z-moves e golpes G-Max. Três tempos: preparo (energia se juntando), o golpe indo até o alvo e o impacto.
// Cada um tem a sua receita: como vai (`path`), o que o compõe (`glyph`/`extra`) e como explode (`end`).
import { ULTIMATE_CHARGE, ULTIMATE_DODGE_WINDOW, ULTIMATE_END, ULTIMATE_IMPACT, type Arena, type Cast } from '@pokesim-evolution/engine';
import { palettes, type FxType, type GlyphKind, type Palette } from '../battle-fx/glyphs';
import type { Brush } from './index';

export type Path =
  | 'comet' | 'meteor' | 'beam' | 'barrage' | 'rain' | 'vortex' | 'eruption' | 'cocoon' | 'orbit' | 'serpent' | 'giant' | 'bolts' | 'wave' | 'hole';
export type End = 'blast' | 'pillar' | 'shatter' | 'bloom' | 'implode' | 'splash' | 'quake';

export type UltimateLook = {
  path: Path; end: End; glyph: GlyphKind;
  /** segunda forma, misturada à principal */ extra: GlyphKind;
  /** quantas peças e o tamanho delas */ count: number; size: number;
  /** cores fora das do tipo */ palette?: Palette;
};

const u = (path: Path, end: End, glyph: GlyphKind, extra: GlyphKind, count = 14, size = 0.3, palette?: Palette): UltimateLook =>
  ({ path, end, glyph, extra, count, size, palette });
const gold: Palette = { dark: '#8a5a00', mid: '#f6c330', light: '#fff6c0', glow: '#ffdf60' };
const cream: Palette = { dark: '#c0607a', mid: '#ffd0da', light: '#fffaf2', glow: '#ffe6c8' };
const honey: Palette = { dark: '#a05a10', mid: '#f4b040', light: '#fff0b8', glow: '#ffd070' };

export const ultimateLooks: Record<string, UltimateLook> = {
  // Z-moves
  'breakneck-blitz': u('comet', 'blast', 'star', 'wind', 16, 0.9),
  'all-out-pummeling': u('barrage', 'quake', 'fist', 'star', 24, 0.42),
  'supersonic-skystrike': u('meteor', 'blast', 'arrow', 'feather', 18, 1.1),
  'acid-downpour': u('rain', 'splash', 'drop', 'bubble', 30, 0.34),
  'tectonic-rage': u('eruption', 'quake', 'rock', 'spike', 12, 0.55),
  'continental-crush': u('meteor', 'quake', 'rock', 'rock', 10, 2.1),
  'savage-spin-out': u('cocoon', 'shatter', 'web', 'dot', 16, 0.45),
  'never-ending-nightmare': u('cocoon', 'implode', 'eye', 'wisp', 12, 0.4),
  'corkscrew-crash': u('comet', 'shatter', 'gear', 'spike', 20, 0.85),
  'inferno-overdrive': u('comet', 'pillar', 'flame', 'orb', 22, 1.15),
  'hydro-vortex': u('vortex', 'splash', 'drop', 'bubble', 34, 0.3),
  'bloom-doom': u('eruption', 'bloom', 'petal', 'leaf', 22, 0.4),
  'gigavolt-havoc': u('beam', 'blast', 'bolt', 'spark', 16, 0.55),
  'shattered-psyche': u('orbit', 'shatter', 'shard', 'ring', 18, 0.38),
  'subzero-slammer': u('eruption', 'shatter', 'shard', 'snow', 16, 0.6),
  'devastating-drake': u('serpent', 'blast', 'orb', 'flame', 24, 0.55),
  'black-hole-eclipse': u('hole', 'implode', 'dot', 'crescent', 30, 0.2),
  'twinkle-tackle': u('barrage', 'bloom', 'star', 'heart', 22, 0.36),
  // G-Max
  'g-max-vine-lash': u('serpent', 'bloom', 'leaf', 'leaf', 30, 0.4),
  'g-max-wildfire': u('serpent', 'pillar', 'flame', 'wisp', 28, 0.6),
  'g-max-cannonade': u('barrage', 'splash', 'orb', 'drop', 14, 0.55, palettes.water),
  'g-max-befuddle': u('rain', 'bloom', 'dot', 'spark', 40, 0.18, palettes.psychic),
  'g-max-volt-crash': u('bolts', 'blast', 'bolt', 'spark', 9, 0.5),
  'g-max-gold-rush': u('rain', 'shatter', 'ring', 'star', 28, 0.32, gold),
  'g-max-chi-strike': u('giant', 'quake', 'fist', 'ring', 12, 1.6),
  'g-max-terror': u('orbit', 'implode', 'eye', 'wisp', 10, 0.55),
  'g-max-foam-burst': u('wave', 'splash', 'bubble', 'bubble', 36, 0.34, palettes.ice),
  'g-max-resonance': u('wave', 'shatter', 'note', 'snow', 18, 0.42),
  'g-max-cuddle': u('giant', 'bloom', 'heart', 'heart', 14, 1.5, palettes.fairy),
  'g-max-replenish': u('meteor', 'bloom', 'orb', 'star', 12, 1.5, honey),
  'g-max-malodor': u('wave', 'splash', 'blob', 'bubble', 22, 0.5),
  'g-max-meltdown': u('beam', 'pillar', 'gear', 'blob', 18, 0.45),
  'g-max-drum-solo': u('eruption', 'quake', 'note', 'leaf', 14, 0.6),
  'g-max-fireball': u('comet', 'blast', 'orb', 'flame', 18, 1.4, palettes.fire),
  'g-max-hydrosnipe': u('beam', 'splash', 'arrow', 'drop', 10, 0.4),
  'g-max-wind-rage': u('vortex', 'blast', 'wind', 'feather', 26, 0.45),
  'g-max-gravitas': u('hole', 'quake', 'ring', 'rock', 22, 0.35, palettes.psychic),
  'g-max-stonesurge': u('wave', 'quake', 'rock', 'drop', 24, 0.45),
  'g-max-volcalith': u('rain', 'quake', 'rock', 'flame', 22, 0.55),
  'g-max-tartness': u('meteor', 'splash', 'orb', 'drop', 14, 1.3, palettes.bug),
  'g-max-sweetness': u('rain', 'bloom', 'drop', 'heart', 26, 0.38, honey),
  'g-max-sandblast': u('vortex', 'quake', 'dot', 'rock', 44, 0.22),
  'g-max-stun-shock': u('orbit', 'blast', 'bolt', 'blob', 16, 0.45),
  'g-max-centiferno': u('cocoon', 'pillar', 'flame', 'flame', 20, 0.42),
  'g-max-smite': u('bolts', 'pillar', 'star', 'spark', 7, 0.5),
  'g-max-snooze': u('giant', 'implode', 'crescent', 'bubble', 16, 1.4),
  'g-max-finale': u('orbit', 'bloom', 'heart', 'star', 22, 0.42, cream),
  'g-max-eternabeam': u('beam', 'implode', 'orb', 'wisp', 22, 0.55, palettes.poison),
  'g-max-steelsurge': u('eruption', 'shatter', 'spike', 'gear', 18, 0.55),
  'g-max-depletion': u('beam', 'implode', 'shard', 'ring', 20, 0.4),
  'g-max-one-blow': u('giant', 'shatter', 'fist', 'crescent', 10, 1.9),
  'g-max-rapid-flow': u('barrage', 'splash', 'fist', 'drop', 18, 0.5, palettes.water),
};

export const lookOfUltimate = (cast: Cast) => {
  const look = ultimateLooks[cast.move.name] ?? u('comet', 'blast', 'orb', 'spark');
  return { look, pal: look.palette ?? palettes[cast.move.data.type as FxType] ?? palettes.normal };
};

const TAU = Math.PI * 2;
/** Ampliação do preparo e do impacto: são os golpes mais fortes e precisam parecer. */
const CHARGE_SIZE = 1.35;
const IMPACT_SIZE = 1.6;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (t: number) => 1 - (1 - t) * (1 - t);
const noise = (i: number, salt = 0) => {
  const value = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
type Point = readonly [number, number];
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Onde está o alvo de cada uma; depois do impacto fica parado ali (quem esquivou sai de dentro). */
const spots = new WeakMap<Cast, Point>();
function targetOf(arena: Arena, cast: Cast): Point {
  const body = cast.by === 'player' ? cast.foe.body : arena.player;
  if (!cast.landed || !spots.has(cast)) spots.set(cast, [body.x, body.y]);
  return spots.get(cast)!;
}

type Make = (pal: Palette) => Brush;

/** No chão: o campo escurece e o anel que fecha no alvo mostra a hora do dash. */
export function drawUltimateGround(g: CanvasRenderingContext2D, tile: number, arena: Arena, make: Make) {
  for (const cast of arena.ultimates) {
    const { pal } = lookOfUltimate(cast);
    const b = make(pal);
    const dim = 0.4 * clamp(cast.age / 0.3) * clamp((ULTIMATE_END - cast.age) / 0.5);
    g.save();
    g.globalAlpha = dim;
    g.fillStyle = '#05060d';
    g.fillRect(-tile, -tile, g.canvas.width + tile * 2, g.canvas.height + tile * 2);
    g.restore();
    if (cast.landed) continue;
    const [x, y] = targetOf(arena, cast);
    const body = cast.by === 'player' ? cast.foe.body : arena.player;
    const left = ULTIMATE_IMPACT - cast.age;
    const now = cast.by === 'target' && left <= ULTIMATE_DODGE_WINDOW;
    const base = body.radius + 0.35;
    const color = now ? '#4ade80' : cast.by === 'target' ? '#f87171' : '#fde047';
    b.disc(x, y, base, color, 0.28, 0.6);
    b.ring(x, y, base, 0.07, color, 0.95, 0.6);
    b.ring(x, y, base + (left / ULTIMATE_IMPACT) * 3, now ? 0.14 : 0.09, color, 0.9, 0.6);
  }
}

/** Energia se juntando em quem vai atacar. */
function charge(b: Brush, look: UltimateLook, [x, y]: Point, t: number, age: number) {
  b.disc(x, y - 0.4, 0.5 + t * 0.9, b.pal.glow, 0.25 + t * 0.25);
  for (let i = 0; i < 3; i += 1) {
    const q = (age * 1.8 + i / 3) % 1;
    b.ring(x, y - 0.4, 2.4 * (1 - q), 0.08, b.pal.light, q);
  }
  for (let i = 0; i < 18; i += 1) {
    const q = (age * 1.6 + noise(i)) % 1;
    const a = noise(i, 1) * TAU + age * 3;
    const d = (1 - q) * 2.6;
    b.glyph(i % 3 ? look.glyph : look.extra, x + Math.cos(a) * d, y - 0.4 + Math.sin(a) * d * 0.7, 0.1 + q * 0.18, a, q);
  }
}

/** O golpe a caminho: `p` vai de 0 (saiu) a 1 (chegou). */
function travel(b: Brush, look: UltimateLook, from: Point, to: Point, p: number, age: number) {
  const { glyph, extra, count, size, path } = look;
  const [tx, ty] = [to[0], to[1] - 0.5];
  const start: Point = [from[0], from[1] - 0.5];
  const angle = Math.atan2(ty - start[1], tx - start[0]);
  const piece = (i: number) => (i % 3 === 2 ? extra : glyph);
  switch (path) {
    case 'comet': {
      const fast = p * p;
      const [x, y] = mix(start, [tx, ty], fast);
      for (let i = 0; i < count; i += 1) {
        const back = i / count;
        const [px, py] = mix(start, [tx, ty], Math.max(0, fast - back * 0.35));
        const wob = Math.sin(age * 18 + i) * 0.45 * back;
        b.glyph(piece(i), px - Math.sin(angle) * wob, py + Math.cos(angle) * wob, size * 0.55 * (1 - back), angle + i, 1 - back);
      }
      b.disc(x, y, size * 1.5, b.pal.glow, 0.5);
      b.glyph(glyph, x, y, size, glyph === 'flame' ? angle - Math.PI / 2 : angle + (glyph === 'gear' ? age * 14 : 0), 1);
      break;
    }
    case 'meteor': {
      const fall = p * p;
      const [x, y] = [tx - (1 - fall) * 5, ty - (1 - fall) * 9];
      b.disc(tx, ty + 0.5, size * (0.4 + p), '#000000', 0.35, 0.5);
      for (let i = 0; i < count; i += 1) {
        const k = i / count;
        b.glyph(extra, x - k * 2.2 + (noise(i) - 0.5), y - k * 3.6, size * 0.28 * (1 - k), i, 1 - k);
      }
      b.disc(x, y, size * 1.2, b.pal.glow, 0.45);
      b.glyph(glyph, x, y, size, glyph === 'arrow' ? 1.05 : age * 2, 1);
      break;
    }
    case 'beam': {
      const reach = clamp(p * 1.8);
      const end = mix(start, [tx, ty], reach);
      const pulse = 1 + Math.sin(age * 40) * 0.12;
      b.line([start, end], 1.5 * p * pulse, b.pal.glow, 0.5);
      b.line([start, end], 0.85 * p * pulse, b.pal.mid, 0.95);
      b.line([start, end], 0.34 * p * pulse, b.pal.light, 1);
      for (let i = 0; i < count; i += 1) {
        const q = (age * 2.5 + noise(i)) % 1;
        const [x, y] = mix(start, end, q);
        const wave = Math.sin(q * 20 + age * 12 + i) * 0.7 * p;
        b.glyph(piece(i), x - Math.sin(angle) * wave, y + Math.cos(angle) * wave, size * 0.7, angle, 1);
      }
      b.disc(start[0], start[1], 0.8 * p, b.pal.light, 0.8);
      break;
    }
    case 'barrage': {
      for (let i = 0; i < count; i += 1) {
        const q = clamp((p - (i / count) * 0.65) / 0.35);
        if (q <= 0 || q >= 1) continue;
        const bow = (noise(i) - 0.5) * 5;
        const [x, y] = mix(start, [tx + (noise(i, 1) - 0.5), ty + (noise(i, 2) - 0.5)], q);
        const arc = Math.sin(q * Math.PI) * bow;
        const px = x - Math.sin(angle) * arc;
        const py = y + Math.cos(angle) * arc;
        b.disc(px, py, size * 0.8, b.pal.glow, 0.4);
        b.glyph(piece(i), px, py, size, angle, 1);
        if (q > 0.85) b.ring(px, py, (q - 0.85) * 5, 0.09, b.pal.light, (1 - q) * 6);
      }
      break;
    }
    case 'rain': {
      b.disc(tx, ty - 5, 2.2 * clamp(p * 3), b.pal.dark, 0.7, 0.4);
      for (let i = 0; i < count; i += 1) {
        const q = clamp((p - noise(i) * 0.6) / 0.4);
        if (q <= 0) continue;
        const x = tx + (noise(i, 1) - 0.5) * 4.2;
        const land = ty + 0.5 + (noise(i, 2) - 0.5) * 1.6;
        const y = land - (1 - q * q) * 6;
        if (q >= 1) b.ring(x, land, 0.35, 0.05, b.pal.mid, 0.8, 0.45);
        b.glyph(piece(i), x, Math.min(y, land), size * (0.7 + noise(i, 3) * 0.5), glyph === 'drop' ? 0 : i + age * 4, 1);
      }
      break;
    }
    case 'vortex': {
      const radius = 3.4 * (1 - p * 0.75);
      for (let i = 0; i < count; i += 1) {
        const level = noise(i);
        const a = noise(i, 1) * TAU + age * (9 + level * 6);
        const r = radius * (0.35 + level * 0.65);
        b.glyph(piece(i), tx + Math.cos(a) * r, ty + 0.5 - level * 2.6 * p + Math.sin(a) * r * 0.4, size * (0.6 + p * 0.8), a, clamp(p * 4));
      }
      for (let i = 0; i < 4; i += 1) b.ring(tx, ty + 0.5 - i * 0.6 * p, radius * (0.4 + i * 0.2), 0.12, b.pal.mid, 0.6 * p, 0.38);
      break;
    }
    case 'eruption': {
      const points: Point[] = Array.from({ length: 9 }, (_, i) => {
        const [x, y] = mix(from, to, (i / 8) * clamp(p * 1.6));
        return [x + (i && i < 8 ? (noise(i) - 0.5) * 0.8 : 0), y + (i && i < 8 ? (noise(i, 1) - 0.5) * 0.8 : 0)];
      });
      b.line(points, 0.3, b.pal.dark, 0.9);
      b.line(points, 0.12, b.pal.glow, 1);
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * TAU;
        const ring = 0.7 + (i % 3) * 0.55;
        const q = clamp((p - 0.35 - (i % 3) * 0.12) / 0.35);
        if (!q) continue;
        const x = to[0] + Math.cos(a) * ring;
        const y = to[1] + Math.sin(a) * ring * 0.55;
        b.glyph(piece(i), x, y - ease(q) * 0.9, size * ease(q), glyph === 'petal' ? a : 0, 1);
      }
      break;
    }
    case 'cocoon': {
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * TAU + age;
        const far = 5.5;
        const edge: Point = [tx + Math.cos(a) * far, ty + Math.sin(a) * far * 0.65];
        const tip = mix(edge, [tx, ty], ease(clamp(p * 1.5 - noise(i) * 0.4)) * 0.92);
        const bend = mix(edge, tip, 0.5);
        b.line([edge, [bend[0] + Math.sin(age * 10 + i) * 0.35, bend[1] + Math.cos(age * 9 + i) * 0.35], tip], 0.09, b.pal.mid, 0.85);
        b.glyph(piece(i), tip[0], tip[1], size, a + Math.PI, 1);
      }
      if (p > 0.6) for (let i = 0; i < 3; i += 1) b.ring(tx, ty, 1.1 - i * 0.2, 0.14, b.pal.light, (p - 0.6) * 2, 0.5 + i * 0.25);
      break;
    }
    case 'orbit': {
      const radius = p < 0.7 ? 2.6 - p : (2.6 - 0.7) * (1 - (p - 0.7) / 0.3);
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * TAU + age * (3 + p * 7);
        b.glyph(piece(i), tx + Math.cos(a) * radius, ty + Math.sin(a) * radius * 0.7, size, a, clamp(p * 5));
        b.line([[tx + Math.cos(a) * radius, ty + Math.sin(a) * radius * 0.7], [tx + Math.cos(a - 0.4) * radius, ty + Math.sin(a - 0.4) * radius * 0.7]], 0.08, b.pal.glow, 0.7);
      }
      b.disc(tx, ty, 0.3 + p * 0.6, b.pal.glow, p * 0.6);
      break;
    }
    case 'serpent': {
      const head = ease(p);
      for (let i = count - 1; i >= 0; i -= 1) {
        const k = head - (i / count) * 0.55;
        if (k <= 0) continue;
        const [x, y] = mix(start, [tx, ty], k);
        const wave = Math.sin(k * 11 + age * 4) * 1.5 * (1 - k * 0.6);
        const s = size * (1 - (i / count) * 0.65) * (i ? 1 : 1.7);
        const px = x - Math.sin(angle) * wave;
        const py = y + Math.cos(angle) * wave;
        b.disc(px, py, s * 0.9, b.pal.glow, 0.3);
        b.glyph(piece(i), px, py, s, angle + (glyph === 'flame' ? -Math.PI / 2 : 0), 1);
        if (!i) b.glyph('eye', px, py, s * 0.55, 0, 1);
      }
      break;
    }
    case 'giant': {
      const slam = clamp((p - 0.55) / 0.45) ** 2;
      const grow = ease(clamp(p / 0.55));
      const y = ty - 3.6 * (1 - slam);
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * TAU + age * 2;
        b.glyph(extra, tx + Math.cos(a) * size * 1.6, y + Math.sin(a) * size, 0.24, a, grow);
      }
      b.disc(tx, ty + 0.5, size * grow, '#000000', 0.35, 0.5);
      b.disc(tx, y, size * 1.5 * grow, b.pal.glow, 0.5);
      b.glyph(glyph, tx, y, size * grow, glyph === 'fist' ? Math.PI / 2 : Math.sin(age * 6) * 0.12, 1);
      break;
    }
    case 'bolts': {
      for (let i = 0; i < count; i += 1) {
        const q = (p - (i / count) * 0.8) / 0.2;
        if (q <= 0 || q >= 1.6) continue;
        const last = i === count - 1;
        const x = tx + (last ? 0 : (noise(i) - 0.5) * 3.4);
        const y = ty + 0.5 + (last ? 0 : (noise(i, 1) - 0.5) * 1.6);
        const points: Point[] = Array.from({ length: 8 }, (_, k) => [x + (k && k < 7 ? (noise(k, i + Math.floor(age * 20)) - 0.5) * 1.1 : 0), y - 8 + (8 * k) / 7]);
        const fade = clamp(1.6 - q);
        b.line(points, last ? 0.7 : 0.4, b.pal.glow, 0.6 * fade);
        b.line(points, last ? 0.3 : 0.16, b.pal.light, fade);
        b.ring(x, y, q * 0.8, 0.1, b.pal.mid, fade, 0.45);
        b.glyph(i % 2 ? extra : glyph, x, y - 0.4, size, i, fade);
      }
      break;
    }
    case 'wave': {
      const [cx, cy] = mix(start, [tx, ty], p);
      for (let k = 0; k < 3; k += 1) {
        const [x, y] = mix(start, [tx, ty], Math.max(0, p - k * 0.14));
        const arc: Point[] = Array.from({ length: 17 }, (_, i) => {
          const a = angle - 1.25 + (2.5 * i) / 16;
          return [x + Math.cos(a) * (1 + p * 1.4), y + Math.sin(a) * (1 + p * 1.4)];
        });
        b.line(arc, 0.5 - k * 0.13, k ? b.pal.mid : b.pal.light, 0.9 - k * 0.25);
      }
      for (let i = 0; i < count; i += 1) {
        const a = angle + (noise(i) - 0.5) * 2.5;
        const r = (0.4 + noise(i, 1)) * (1 + p * 1.2);
        b.glyph(piece(i), cx + Math.cos(a) * r, cy + Math.sin(a) * r, size * (0.6 + noise(i, 2) * 0.6), glyph === 'note' ? 0 : a + age * 5, clamp(p * 4));
      }
      break;
    }
    case 'hole': {
      const radius = 0.3 + ease(p) * 1.5;
      b.disc(tx, ty, radius * 1.5, b.pal.glow, 0.35);
      b.disc(tx, ty, radius, '#05020c', 0.95);
      b.ring(tx, ty, radius * 1.05, 0.14, b.pal.light, 0.9);
      b.ring(tx, ty, radius * 1.7, 0.09, b.pal.mid, 0.7, 0.3);
      for (let i = 0; i < count; i += 1) {
        const q = (age * 1.7 + noise(i)) % 1;
        const a = noise(i, 1) * TAU + q * 5;
        const r = radius + (1 - q) * 3.6;
        b.glyph(piece(i), tx + Math.cos(a) * r, ty + Math.sin(a) * r * 0.7, size * (1.2 - q * 0.7), a, q);
      }
      break;
    }
  }
}

/** O impacto: `q` vai de 0 a 1. */
function finale(b: Brush, look: UltimateLook, [x, floor]: Point, q: number) {
  const y = floor - 0.5;
  const fade = 1 - q;
  const out = ease(q);
  const { glyph, extra, end } = look;
  const burst = (n: number, reach: number, rise = 0) => {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU + noise(i) * 0.4;
      const r = out * reach * (0.5 + noise(i, 1) * 0.5);
      b.glyph(i % 2 ? glyph : extra, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7 - rise * q, 0.38 * fade + 0.08, a + q * 3, fade);
    }
  };
  b.disc(x, y, 0.6 + out * 2.2, b.pal.light, fade * fade * 0.9);
  b.ring(x, floor, 0.4 + out * 3.8, 0.3 * fade, b.pal.mid, fade, 0.5);
  switch (end) {
    case 'blast':
      b.disc(x, y, 0.4 + out * 1.6, b.pal.mid, fade * 0.7);
      b.ring(x, y, 0.3 + out * 3, 0.18, b.pal.light, fade);
      burst(26, 4.2);
      break;
    case 'pillar':
      for (const [width, color, alpha] of [[2.4, b.pal.glow, 0.45], [1.5, b.pal.mid, 0.85], [0.6, b.pal.light, 1]] as const) {
        b.line([[x, floor], [x, floor - 9]], width * Math.sin(clamp(q * 1.4) * Math.PI), color, alpha);
      }
      for (let i = 0; i < 22; i += 1) {
        const up = (q * 1.6 + noise(i)) % 1;
        b.glyph(i % 2 ? glyph : extra, x + (noise(i, 1) - 0.5) * 2, floor - up * 6, 0.3 * (1 - up) + 0.08, 0, fade);
      }
      break;
    case 'shatter':
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * TAU + noise(i);
        const mid: Point = [x + Math.cos(a + 0.3) * out * 1.6, y + Math.sin(a + 0.3) * out * 1.2];
        b.line([[x, y], mid, [x + Math.cos(a) * out * 3.4, y + Math.sin(a) * out * 2.4]], 0.14 * fade, b.pal.light, fade);
      }
      burst(22, 3.8, -1.2);
      break;
    case 'bloom':
      for (let k = 0; k < 3; k += 1) {
        for (let i = 0; i < 8 + k * 4; i += 1) {
          const a = (i / (8 + k * 4)) * TAU + k * 0.4 + q;
          const r = out * (0.9 + k * 0.9);
          b.glyph(k % 2 ? extra : glyph, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.65, 0.42 - k * 0.07, a + Math.PI / 2, fade);
        }
      }
      break;
    case 'implode':
      for (let k = 0; k < 3; k += 1) b.ring(x, y, 3.5 * (1 - clamp(q * 1.8 - k * 0.2)), 0.14, b.pal.mid, fade);
      b.disc(x, y, 1.4 * Math.sin(q * Math.PI), '#05020c', 0.85);
      b.ring(x, y, 1.5 * Math.sin(q * Math.PI), 0.12, b.pal.light, fade);
      if (q > 0.35) burst(18, 3.2);
      break;
    case 'splash':
      for (let i = 0; i < 28; i += 1) {
        const a = noise(i) * TAU;
        const reach = (0.6 + noise(i, 1) * 2.6) * out;
        const arc = Math.sin(q * Math.PI) * (1 + noise(i, 2) * 2.2);
        b.glyph(i % 2 ? glyph : extra, x + Math.cos(a) * reach, floor + Math.sin(a) * reach * 0.5 - arc, 0.28 * fade + 0.1, 0, fade);
      }
      b.disc(x, floor, out * 2.6, b.pal.mid, fade * 0.5, 0.45);
      break;
    case 'quake':
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * TAU + noise(i);
        const mid: Point = [x + Math.cos(a + 0.35) * 1.8 * out, floor + Math.sin(a + 0.35) * out];
        b.line([[x, floor], mid, [x + Math.cos(a) * 3.8 * out, floor + Math.sin(a) * 2.2 * out]], 0.18, b.pal.dark, fade);
      }
      for (let i = 0; i < 18; i += 1) {
        const a = noise(i, 3) * TAU;
        const r = out * (0.5 + noise(i, 4) * 3);
        b.glyph(i % 3 ? 'rock' : glyph, x + Math.cos(a) * r, floor + Math.sin(a) * r * 0.5 - Math.sin(q * Math.PI) * (0.5 + noise(i) * 1.8), 0.3 * fade + 0.08, a + q * 4, fade);
      }
      break;
  }
}

/** Por cima dos Pokémon: o preparo, o golpe, o impacto, o nome e o aviso de dash. */
export function drawUltimateOver(g: CanvasRenderingContext2D, tile: number, arena: Arena, make: Make, title = true) {
  for (const cast of arena.ultimates) {
    const { look, pal } = lookOfUltimate(cast);
    const b = make(pal);
    const target = targetOf(arena, cast);
    const caster: Point = [cast.caster.x, cast.caster.y];
    /** amplia o desenho em torno de um ponto */
    const around = ([x, y]: Point, scale: number, draw: () => void) => {
      g.save();
      g.translate(x * tile, y * tile);
      g.scale(scale, scale);
      g.translate(-x * tile, -y * tile);
      draw();
      g.restore();
    };
    if (cast.age < ULTIMATE_CHARGE) around(caster, CHARGE_SIZE, () => charge(b, look, caster, cast.age / ULTIMATE_CHARGE, cast.age));
    else if (!cast.landed) travel(b, look, caster, target, clamp((cast.age - ULTIMATE_CHARGE) / (ULTIMATE_IMPACT - ULTIMATE_CHARGE)), cast.age);
    else around(target, IMPACT_SIZE, () => finale(b, look, target, clamp((cast.age - ULTIMATE_IMPACT) / (ULTIMATE_END - ULTIMATE_IMPACT))));

    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const write = (text: string, x: number, y: number, size: number, color: string) => {
      g.font = `900 ${size * tile}px "Manrope Variable", sans-serif`;
      g.lineWidth = size * tile * 0.22;
      g.strokeStyle = '#0b0f18';
      g.strokeText(text, x * tile, y * tile);
      g.fillStyle = color;
      g.fillText(text, x * tile, y * tile);
    };
    if (title && cast.age < ULTIMATE_IMPACT) {
      g.globalAlpha = clamp(cast.age / 0.2) * clamp((ULTIMATE_IMPACT - cast.age) / 0.3);
      write(cast.move.data.displayName.toUpperCase(), g.canvas.width / tile / 2, 2.4, 0.95, pal.light);
      g.globalAlpha = 1;
    }
    if (cast.by === 'target' && !cast.landed && ULTIMATE_IMPACT - cast.age <= ULTIMATE_DODGE_WINDOW) {
      write('DASH!', target[0], target[1] + 1.1, 0.75, '#4ade80');
    }
    g.restore();
  }
}
