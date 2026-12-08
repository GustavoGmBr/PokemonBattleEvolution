// O "diretor" dos efeitos: a partir do que o motor avisa, comanda luz no chão, partículas, distorção,
// câmera, pausa no impacto e a cena das ultimates.
import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { ULTIMATE_CHARGE, ULTIMATE_END, ULTIMATE_IMPACT, type Arena, type ArenaEvent, type Cast, type Fighter } from '@pokesim-evolution/engine';
import { palettes, type FxType } from '../battle-fx/glyphs';
import { createCamera, type Aim } from './camera';
import { createParticles } from './particles';
import { KIND, type Warp } from './shader';
import { explosionFrames } from './sheets';
import { lightTexture } from './textures';

type Light = { x: number; y: number; radius: number; color: number; age: number; life: number; strength: number };
type Boom = { x: number; y: number; size: number; frames: Texture[]; age: number; life: number; angle: number };

const paletteOf = (type: string) => palettes[(type in palettes ? type : 'normal') as FxType];
const hex = (color: string) => Number.parseInt(color.slice(1), 16);
const warpKind: Partial<Record<string, number>> = { fire: KIND.heat, water: KIND.water, electric: KIND.electric };
const ramp = (value: number) => Math.min(1, Math.max(0, value));

export type DirectorOptions = {
  width: number; height: number;
  /** "Reduzir animações": sem câmera, pausa, distorção nem clarão. */
  calm: () => boolean;
  /** o quadro do Pokémon para a apresentação da ultimate */
  portrait: (fighter: Fighter, toLeft: boolean) => Texture | null;
};

export function createDirector({ width, height, calm, portrait }: DirectorOptions) {
  const camera = createCamera(width, height);
  const particles = createParticles();
  const lights = new Container();
  const booms = new Container();
  /** o que fica preso à tela: faixas, apresentação e clarão */
  const cinema = new Container();
  const bars = new Graphics();
  const band = new Graphics();
  const face = new Sprite();
  const title = new Text({ text: '', style: { fontFamily: 'Manrope Variable', fontWeight: '900', fontSize: 64, fill: '#ffffff', stroke: { color: '#0b0f18', width: 12, join: 'round' } } });
  const subtitle = new Text({ text: '', style: { fontFamily: 'Manrope Variable', fontWeight: '800', fontSize: 28, fill: '#ffffff', stroke: { color: '#0b0f18', width: 6, join: 'round' }, letterSpacing: 4 } });
  const flash = new Graphics();
  face.anchor.set(0.5);
  title.anchor.set(0.5);
  subtitle.anchor.set(0.5);
  cinema.addChild(bars, band, face, title, subtitle, flash);

  const lightSprites: Sprite[] = [];
  const boomSprites: Sprite[] = [];
  let glows: Light[] = [];
  let bursts: Boom[] = [];
  let waves: Warp[] = [];
  let live: Warp[] = [];
  let still: Light[] = [];
  let stop = 0;
  let white = 0;
  let time = 0;
  let trail = 0;
  const landed = new WeakSet<Cast>();
  let scene: Cast | null = null;
  let last: [number, number] = [0, 0];

  const light = (x: number, y: number, radius: number, type: string, life: number, strength = 0.7) =>
    glows.push({ x, y, radius, color: hex(paletteOf(type).glow), age: 0, life, strength });
  const warp = (kind: number, x: number, y: number, radius: number, life: number) => waves.push({ kind, x, y, radius, age: 0, life });
  const boom = (type: string, x: number, y: number, size: number, delay = 0, life = 0.55) =>
    bursts.push({ x, y, size, frames: explosionFrames(type), age: -delay, life, angle: Math.random() * Math.PI * 2 });

  function impact(cast: Cast, x: number, y: number) {
    const { type } = cast.move.data;
    const weak = cast.dodged;
    boom(type, x, y - 0.6, weak ? 4 : 8, 0, 0.8);
    for (let i = 0; i < (weak ? 2 : 6); i += 1) boom(type, x + (Math.random() - 0.5) * 4, y - 0.6 + (Math.random() - 0.5) * 2.4, 2.5 + Math.random() * 2, 0.07 + i * 0.07);
    particles.emit(type, x, y, weak ? 30 : 110, 1.8, 0.6);
    light(x, y, 7, type, 1, 1);
    warp(KIND.shock, x, y - 0.5, 4.5, 0.65);
    warp(warpKind[type] ?? KIND.shock, x, y - 0.5, 3.5, 1);
    if (weak) return;
    white = 0.28;
    stop = Math.max(stop, 0.14);
  }

  return {
    camera, particles, lights, booms, cinema,
    /** distorções ativas neste quadro */
    warps: (): readonly Warp[] => (calm() ? [] : [...waves, ...live]),
    time: () => time,

    react(arena: Arena, event: ArenaEvent) {
      if (event.kind === 'note') return;
      if (event.kind === 'strike') {
        particles.emit(event.type, event.x, event.y, 24, 1.3);
        light(event.x, event.y, event.radius * 2.2, event.type, 0.5);
        warp(KIND.shock, event.x, event.y, event.radius * 1.4, 0.4);
        return;
      }
      // A ultimate tem a própria cena.
      if (event.move.ultimate) return;
      const { type, power } = event.move.data;
      const kind = warpKind[type];
      if (event.kind === 'cast') {
        const { shape } = event.move;
        light(event.x, event.y, shape.kind === 'area' ? shape.radius * 2.4 : 2.4, type, 0.45, 0.55);
        if (shape.kind === 'area') {
          particles.emit(type, event.x, event.y, 34, 1.5, 0.2);
          if (kind) warp(kind, event.x, event.y - 0.4, shape.radius, 0.8);
        } else if (shape.kind === 'cone') {
          for (let d = 1; d <= shape.range; d += 1) {
            const x = event.x + Math.cos(event.angle) * d;
            const y = event.y + Math.sin(event.angle) * d;
            particles.emit(type, x, y, 8, 0.7);
            light(x, y, 2.4, type, 0.4, 0.4);
            if (kind) warp(kind, x, y - 0.5, 1.4, 0.55);
          }
        }
      } else if (event.kind === 'burst') {
        particles.emit(type, event.x, event.y, 30, 1.4);
        light(event.x, event.y, event.radius * 2.6, type, 0.55, 0.85);
        if (kind) warp(kind, event.x, event.y - 0.4, event.radius * 1.3, 0.75);
        if (type === 'fire') boom(type, event.x, event.y - 0.5, event.radius * 2.2);
      } else if (event.kind === 'hit' && event.damage > 0) {
        const hurt = event.by === 'player' ? arena.foes.map((foe) => foe.body).sort((a, b) => Math.hypot(a.x - event.x, a.y - event.y) - Math.hypot(b.x - event.x, b.y - event.y))[0]! : arena.player;
        const share = event.damage / Math.max(1, hurt.maxHp);
        const heavy = event.crit || share > 0.18 || power >= 100;
        particles.emit(type, event.x, event.y, Math.round(10 + Math.min(30, share * 90)), heavy ? 1.4 : 1);
        light(event.x, event.y, heavy ? 4.5 : 2.8, type, 0.4, heavy ? 1 : 0.7);
        if (kind) warp(kind, event.x, event.y - 0.5, heavy ? 2.2 : 1.4, 0.55);
        if (type === 'fire' && (heavy || power >= 80)) boom(type, event.x, event.y - 0.6, heavy ? 3.6 : 2.4);
        if (heavy) {
          warp(KIND.shock, event.x, event.y - 0.5, 2, 0.35);
          camera.punch(Math.min(0.09, 0.04 + share * 0.15), event.x, event.y);
          stop = Math.max(stop, event.crit ? 0.09 : 0.065);
        } else if (event.effectiveness > 1) camera.punch(0.035, event.x, event.y);
      }
    },

    /** Pausa no impacto: enquanto devolver verdadeiro, a luta fica parada por um instante. */
    hold(dt: number): boolean {
      if (calm() || stop <= 0) { stop = 0; return false; }
      stop -= dt;
      return true;
    },

    update(dt: number, arena: Arena) {
      time += dt;
      white = Math.max(0, white - dt);
      for (const one of glows) one.age += dt;
      for (const one of bursts) one.age += dt;
      for (const one of waves) one.age += dt;
      glows = glows.filter((one) => one.age < one.life);
      bursts = bursts.filter((one) => one.age < one.life);
      waves = waves.filter((one) => one.age < one.life);

      // O que está voando ou investindo ilumina o chão e deixa rastro.
      live = [];
      still = [];
      trail += dt;
      const shed = trail >= 0.035;
      if (shed) trail = 0;
      const moving = [
        ...arena.projectiles.filter((shot) => shot.delay <= 1e-9).map((shot) => ({ x: shot.x, y: shot.y, type: shot.move.data.type })),
        ...(arena.dash ? [{ x: arena.player.x, y: arena.player.y, type: arena.dash.move.data.type }] : []),
        ...arena.foes.flatMap((foe) => (foe.mind.dash ? [{ x: foe.body.x, y: foe.body.y, type: foe.mind.dash.move.data.type }] : [])),
      ];
      for (const { x, y, type } of moving) {
        still.push({ x, y, radius: 3.2, color: hex(paletteOf(type).glow), age: 0, life: 1, strength: 0.75 });
        const kind = warpKind[type];
        if (kind) live.push({ kind, x, y: y - 0.5, radius: 1.1, age: 0.25, life: 1 });
        if (shed) particles.emit(type, x, y, 2, 0.35);
      }

      const cast = arena.ultimates.find((one) => one.age < ULTIMATE_END) ?? null;
      scene = cast;
      if (cast) {
        const body = cast.by === 'player' ? cast.foe.body : arena.player;
        if (!cast.landed) last = [body.x, body.y];
        else if (!landed.has(cast)) { landed.add(cast); impact(cast, ...last); }
        const { type } = cast.move.data;
        const focus = cast.age < ULTIMATE_CHARGE ? [cast.caster.x, cast.caster.y] as const : last;
        still.push({ x: focus[0], y: focus[1], radius: 6, color: hex(paletteOf(type).glow), age: 0, life: 1, strength: 0.8 });
        if (cast.age < ULTIMATE_CHARGE && shed) particles.emit(type, cast.caster.x, cast.caster.y, 4, 0.9, 0.2);
        const kind = warpKind[type];
        if (kind && cast.age < ULTIMATE_IMPACT) live.push({ kind, x: focus[0], y: focus[1] - 0.5, radius: 2.4, age: 0.1, life: 1 });
      }

      let aim: Aim | null = null;
      if (cast && !calm()) {
        if (cast.age < ULTIMATE_CHARGE) aim = { zoom: 1.45, x: cast.caster.x, y: cast.caster.y - 0.5 };
        else if (cast.age < ULTIMATE_IMPACT) {
          const q = ramp((cast.age - ULTIMATE_CHARGE) / (ULTIMATE_IMPACT - ULTIMATE_CHARGE));
          aim = { zoom: 1.22, x: cast.caster.x + (last[0] - cast.caster.x) * q, y: cast.caster.y + (last[1] - cast.caster.y) * q };
        } else if (cast.age < ULTIMATE_IMPACT + 0.45) aim = { zoom: 1.3, x: last[0], y: last[1] - 0.5 };
      }
      camera.update(dt, calm() ? { zoom: 1, x: width / 2, y: height / 2 } : aim);
      particles.update(dt);
    },

    /** Luzes, explosões e partículas, no campo. */
    draw(tile: number) {
      lights.removeChildren();
      [...glows, ...still].forEach((one, i) => {
        const sprite = lightSprites[i] ?? (lightSprites[i] = new Sprite());
        sprite.texture = lightTexture();
        sprite.anchor.set(0.5);
        sprite.blendMode = 'add';
        sprite.tint = one.color;
        sprite.alpha = one.strength * (1 - one.age / one.life) * 0.75;
        // Achatada, como uma poça de luz no chão.
        sprite.width = one.radius * 2 * tile;
        sprite.height = one.radius * 1.3 * tile;
        sprite.position.set(one.x * tile, one.y * tile);
        lights.addChild(sprite);
      });
      booms.removeChildren();
      bursts.forEach((one, i) => {
        if (one.age < 0) return;
        const sprite = boomSprites[i] ?? (boomSprites[i] = new Sprite());
        const share = one.age / one.life;
        sprite.texture = one.frames[Math.min(one.frames.length - 1, Math.floor(share * one.frames.length))]!;
        sprite.anchor.set(0.5);
        sprite.rotation = one.angle;
        sprite.alpha = 0.95;
        sprite.width = sprite.height = one.size * tile;
        sprite.position.set(one.x * tile, one.y * tile);
        booms.addChild(sprite);
      });
      particles.draw(tile);
    },

    /** Apresentação da ultimate e clarão, em pixels de tela. */
    drawCinema(tile: number) {
      const screenWidth = width * tile;
      const screenHeight = height * tile;
      bars.clear();
      band.clear();
      flash.clear();
      face.visible = title.visible = subtitle.visible = false;
      if (white > 0 && !calm()) flash.rect(0, 0, screenWidth, screenHeight).fill({ color: 0xffffff, alpha: Math.min(0.5, white * 1.8) });
      const cast = scene;
      if (!cast) return;
      const pal = paletteOf(cast.move.data.type);
      const open = ramp(cast.age / 0.18) * ramp((ULTIMATE_END - cast.age) / 0.3);
      const bar = calm() ? 0 : tile * 1.1 * open;
      bars.rect(0, 0, screenWidth, bar).rect(0, screenHeight - bar, screenWidth, bar).fill({ color: 0x03040a, alpha: 0.92 });

      // Faixa inclinada com o Pokémon e o nome do golpe, enquanto ele carrega.
      const shown = ramp(cast.age / 0.16) * ramp((ULTIMATE_CHARGE + 0.2 - cast.age) / 0.18);
      if (shown <= 0) return;
      const fromLeft = cast.by === 'player';
      const side = fromLeft ? 1 : -1;
      const middle = screenHeight - tile * 3.7;
      const half = tile * 1.7 * shown;
      const slope = tile * 0.9;
      band.poly([0, middle - half + slope, screenWidth, middle - half - slope, screenWidth, middle + half - slope, 0, middle + half + slope]).fill({ color: hex(pal.dark), alpha: 0.9 * shown });
      for (const [offset, color, thick] of [[-half, pal.light, 0.12], [half, pal.mid, 0.2]] as const) {
        band.moveTo(0, middle + offset + slope).lineTo(screenWidth, middle + offset - slope).stroke({ color: hex(color), width: tile * thick, alpha: shown });
      }
      // Riscos de velocidade.
      for (let i = 0; i < 16; i += 1) {
        const q = (time * 1.8 + i * 0.137) % 1;
        const x = fromLeft ? screenWidth * (1 - q) : screenWidth * q;
        const y = middle + ((i % 8) / 8 - 0.45) * tile * 2.6 + slope - (2 * slope * x) / screenWidth;
        band.moveTo(x, y).lineTo(x + side * tile * 2.4, y - side * tile * 2.4 * ((2 * slope) / screenWidth)).stroke({ color: hex(pal.glow), width: tile * 0.06, alpha: 0.55 * shown });
      }
      const slide = 1 - (1 - ramp(cast.age / 0.3)) ** 3;
      const texture = portrait(cast.caster, !fromLeft);
      if (texture) {
        face.visible = true;
        face.texture = texture;
        face.alpha = shown;
        face.scale.set((tile * 6.5) / texture.height);
        face.position.set(fromLeft ? -tile * 3 + slide * tile * 7.5 : screenWidth + tile * 3 - slide * tile * 7.5, middle - tile * 0.5);
      }
      const x = screenWidth / 2 + side * (tile * 2.5 + (1 - slide) * tile * 6);
      title.visible = subtitle.visible = true;
      title.alpha = subtitle.alpha = shown;
      title.text = cast.move.data.displayName.toUpperCase();
      title.style.fill = pal.light;
      title.scale.set(1);
      title.scale.set(Math.min((tile * 1.9) / title.height, (screenWidth * 0.55) / title.width));
      title.position.set(x, middle - (2 * slope * (x / screenWidth - 0.5)) - tile * 0.2);
      subtitle.text = `${cast.move.ultimate?.kind === 'gmax' ? 'G-MAX' : 'Z-MOVE'} · ${cast.caster.name.toUpperCase()}`;
      subtitle.scale.set(1);
      subtitle.scale.set((tile * 0.85) / subtitle.height);
      subtitle.position.set(x, title.position.y + tile * 1.25);
    },

    destroy() {
      particles.layer.destroy({ children: false });
      lights.destroy({ children: false });
      booms.destroy({ children: false });
      for (const sprite of [...lightSprites, ...boomSprites]) sprite.destroy();
      cinema.destroy({ children: true });
    },
  };
}
