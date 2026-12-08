// Partículas por tipo: brasas que sobem, gotas que caem, faíscas, folhas, pedras…
import { Container, Sprite, Texture } from 'pixi.js';
import { palettes, type FxType, type GlyphKind } from '../battle-fx/glyphs';
import { glyphTexture, lightTexture } from './textures';

type Shape = GlyphKind | 'glow' | 'streak';
type Recipe = {
  shape: Shape;
  /** velocidade de saída, subida inicial e peso (tiles/s) */
  speed: number; rise: number; gravity: number;
  life: number; size: number;
  add?: boolean; spin?: number;
  /** segunda camada (fumaça do fogo, névoa da água…) */
  under?: { color: string; size: number; life: number; rise: number; alpha: number };
};

const burst: Recipe = { shape: 'spark', speed: 4, rise: 2, gravity: 7, life: 0.5, size: 0.16, add: true, spin: 6 };
export const recipes: Record<FxType, Recipe> = {
  normal: burst,
  fire: { shape: 'glow', speed: 2.4, rise: 2.6, gravity: -2.5, life: 0.75, size: 0.2, add: true, under: { color: '#2b211c', size: 0.55, life: 1.1, rise: 1.6, alpha: 0.4 } },
  water: { shape: 'drop', speed: 3.4, rise: 4.5, gravity: 13, life: 0.6, size: 0.13, under: { color: '#bfe8ff', size: 0.6, life: 0.55, rise: 0.4, alpha: 0.35 } },
  electric: { shape: 'streak', speed: 9, rise: 0, gravity: 0, life: 0.22, size: 0.5, add: true },
  grass: { shape: 'leaf', speed: 3, rise: 2.5, gravity: 4, life: 0.9, size: 0.17, spin: 7 },
  ice: { shape: 'snow', speed: 2.6, rise: 2, gravity: 3, life: 0.9, size: 0.17, add: true, spin: 3, under: { color: '#dff6ff', size: 0.7, life: 0.8, rise: 0.2, alpha: 0.3 } },
  fighting: { shape: 'star', speed: 6, rise: 1.5, gravity: 8, life: 0.4, size: 0.18, add: true, spin: 8 },
  poison: { shape: 'bubble', speed: 1.6, rise: 1.8, gravity: -1.2, life: 0.9, size: 0.17, under: { color: '#5a1a7a', size: 0.55, life: 0.9, rise: 0.8, alpha: 0.35 } },
  ground: { shape: 'rock', speed: 3.2, rise: 4, gravity: 14, life: 0.65, size: 0.15, spin: 9, under: { color: '#a8875a', size: 0.7, life: 0.8, rise: 0.5, alpha: 0.45 } },
  flying: { shape: 'feather', speed: 4, rise: 1.5, gravity: 2, life: 0.9, size: 0.17, spin: 4 },
  psychic: { shape: 'ring', speed: 2.2, rise: 1, gravity: -1, life: 0.7, size: 0.2, add: true },
  bug: { shape: 'dot', speed: 3, rise: 2, gravity: 1, life: 0.7, size: 0.09, add: true },
  rock: { shape: 'rock', speed: 3.8, rise: 4, gravity: 15, life: 0.6, size: 0.19, spin: 10, under: { color: '#8d8570', size: 0.65, life: 0.7, rise: 0.4, alpha: 0.4 } },
  ghost: { shape: 'wisp', speed: 1.5, rise: 2, gravity: -1.5, life: 1, size: 0.18, add: true, under: { color: '#2e2060', size: 0.6, life: 1, rise: 0.9, alpha: 0.4 } },
  dragon: { shape: 'glow', speed: 4, rise: 1.5, gravity: -0.5, life: 0.7, size: 0.2, add: true },
  dark: { shape: 'wisp', speed: 3, rise: 0.8, gravity: 0, life: 0.7, size: 0.18, under: { color: '#08050f', size: 0.7, life: 0.8, rise: 0.5, alpha: 0.5 } },
  steel: { shape: 'streak', speed: 8, rise: 2, gravity: 10, life: 0.3, size: 0.35, add: true },
  fairy: { shape: 'star', speed: 2, rise: 1.6, gravity: -0.6, life: 0.9, size: 0.14, add: true, spin: 3 },
};

type Particle = {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; gravity: number;
  age: number; life: number; size: number; shape: Shape; type: FxType; color: number; add: boolean; spin: number; angle: number; alpha: number;
};
const LIMIT = 700;
const hex = (color: string) => Number.parseInt(color.slice(1), 16);

export function createParticles() {
  const layer = new Container();
  const sprites: Sprite[] = [];
  let list: Particle[] = [];
  const random = (from: number, to: number) => from + Math.random() * (to - from);
  return {
    layer,
    get size() { return list.length; },
    /** Solta partículas do tipo no ponto (em tiles, nos pés). `force` espalha mais. */
    emit(type: string, x: number, y: number, count: number, force = 1, lift = 0.5) {
      const kind = (type in recipes ? type : 'normal') as FxType;
      const recipe = recipes[kind];
      const pal = palettes[kind];
      for (let i = 0; i < count; i += 1) {
        const angle = random(0, Math.PI * 2);
        const speed = recipe.speed * force * random(0.25, 1);
        if (recipe.under && i % 3 === 0) {
          const { under } = recipe;
          list.push({
            x: x + random(-0.4, 0.4), y: y + random(-0.2, 0.2), z: lift, vx: Math.cos(angle) * speed * 0.2, vy: Math.sin(angle) * speed * 0.1, vz: under.rise * random(0.4, 1), gravity: 0,
            age: 0, life: under.life * random(0.7, 1.2), size: under.size * random(0.8, 1.4) * force, shape: 'glow', type: kind, color: hex(under.color), add: false, spin: 0, angle: 0, alpha: under.alpha,
          });
        }
        list.push({
          x, y, z: lift, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6, vz: recipe.rise * random(0.3, 1.2), gravity: recipe.gravity,
          age: 0, life: recipe.life * random(0.6, 1.2), size: recipe.size * random(0.7, 1.3), shape: recipe.shape, type: kind,
          color: hex([pal.light, pal.mid, pal.glow][i % 3]!), add: !!recipe.add, spin: (recipe.spin ?? 0) * random(-1, 1), angle: random(0, Math.PI * 2), alpha: 1,
        });
      }
      if (list.length > LIMIT) list = list.slice(-LIMIT);
    },
    update(dt: number) {
      for (const one of list) {
        one.age += dt;
        one.x += one.vx * dt;
        one.y += one.vy * dt;
        one.z = Math.max(0, one.z + one.vz * dt);
        one.vz -= one.gravity * dt;
        one.vx *= 1 - dt * 2.2;
        one.vy *= 1 - dt * 2.2;
        one.angle += one.spin * dt;
      }
      list = list.filter((one) => one.age < one.life);
    },
    draw(tile: number) {
      layer.removeChildren();
      list.forEach((one, i) => {
        const sprite = sprites[i] ?? (sprites[i] = new Sprite());
        const share = one.age / one.life;
        sprite.anchor.set(0.5);
        sprite.position.set(one.x * tile, (one.y - one.z) * tile);
        sprite.blendMode = one.add ? 'add' : 'normal';
        sprite.alpha = one.alpha * Math.min(1, (1 - share) * 1.8);
        if (one.shape === 'streak') {
          sprite.texture = Texture.WHITE;
          sprite.tint = one.color;
          sprite.rotation = Math.atan2(one.vy - one.vz, one.vx);
          sprite.width = one.size * tile * (1 - share * 0.6);
          sprite.height = Math.max(1, tile * 0.05);
        } else if (one.shape === 'glow') {
          sprite.texture = lightTexture();
          sprite.tint = one.color;
          sprite.rotation = 0;
          // A fumaça cresce enquanto some; a brasa encolhe.
          const grow = one.add ? 1 - share * 0.6 : 0.7 + share;
          sprite.width = sprite.height = one.size * 2.6 * grow * tile;
        } else {
          sprite.texture = glyphTexture(one.shape, palettes[one.type]);
          sprite.tint = 0xffffff;
          sprite.rotation = one.angle;
          sprite.scale.set((one.size * (1 - share * 0.4) * tile) / 48);
        }
        layer.addChild(sprite);
      });
    },
    clear() { list = []; layer.removeChildren(); },
  };
}
