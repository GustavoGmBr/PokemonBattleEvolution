// A tela da arena: um único renderizador PixiJS (reaproveitado entre as lutas) e as camadas, de baixo para cima.
import { autoDetectRenderer, Container, Rectangle, type Renderer } from 'pixi.js';
import { AdvancedBloomFilter } from 'pixi-filters/advanced-bloom';
import { PixiContext } from './context';
import { createDirector, type DirectorOptions } from './director';
import { createWarpFilter } from './shader';

let shared: Promise<Renderer> | null = null;
const renderer = () => (shared ??= autoDetectRenderer({ preference: 'webgl', antialias: true, background: '#10151f', width: 16, height: 16 }));

export function createStage(host: HTMLElement, options: DirectorOptions) {
  const director = createDirector(options);
  const layers = { ground: new PixiContext(), mid: new PixiContext(), actors: new PixiContext(), effects: new PixiContext(), hud: new PixiContext(), screen: new PixiContext() };
  const root = new Container();
  const scene = new Container();
  const world = new Container();
  const glow = new Container();
  const overlay = new Container();
  glow.addChild(layers.effects.layer);
  world.addChild(layers.ground.layer, director.lights, layers.mid.layer, layers.actors.layer, glow, director.booms, director.particles.layer);
  scene.addChild(world);
  overlay.addChild(layers.hud.layer);
  root.addChild(scene, overlay, director.cinema, layers.screen.layer);

  const warp = createWarpFilter();
  const bloom = new AdvancedBloomFilter({ threshold: 0.45, bloomScale: 0.85, brightness: 1, blur: 7, quality: 4 });
  glow.filters = [bloom];

  let gl: Renderer | null = null;
  let gone = false;
  let size = { width: 0, height: 0 };
  let canvas: HTMLCanvasElement | null = null;
  void renderer().then((ready) => {
    if (gone) return;
    gl = ready;
    canvas = ready.canvas as HTMLCanvasElement;
    canvas.setAttribute('aria-label', 'Arena');
    host.appendChild(canvas);
    if (size.width) ready.resize(size.width, size.height);
  }).catch(() => {
    shared = null;
    if (!gone) host.textContent = 'Não foi possível iniciar os gráficos (WebGL). Ative a aceleração de hardware do navegador e abra a arena de novo.';
  });

  return {
    director, layers,
    resize(width: number, height: number) {
      size = { width, height };
      gl?.resize(width, height);
    },
    /** Começa o quadro: limpa as camadas. */
    begin() {
      for (const layer of Object.values(layers)) layer.begin(size.width, size.height);
    },
    /** Aplica câmera, tremor e filtros e mostra o quadro. `tile` em pixels. */
    end(tile: number, shakeX: number, shakeY: number) {
      director.draw(tile);
      director.drawCinema(tile);
      const calm = options.calm();
      const { zoom, left, top } = director.camera.view();
      const x = (left + (calm ? 0 : shakeX)) * tile;
      const y = (top + (calm ? 0 : shakeY)) * tile;
      for (const node of [world, overlay]) {
        node.scale.set(zoom);
        node.position.set(x, y);
      }
      const warps = director.warps();
      if (warps.length) {
        warp.set(warps, director.time(), (wx, wy) => [x + wx * tile * zoom, y + wy * tile * zoom], tile * zoom);
        scene.filterArea = new Rectangle(0, 0, size.width, size.height);
        scene.filters = [warp.filter];
      } else scene.filters = [];
      gl?.render(root);
    },
    destroy() {
      gone = true;
      canvas?.remove();
      director.destroy();
      for (const layer of Object.values(layers)) layer.destroy();
      scene.filters = [];
      glow.filters = [];
      bloom.destroy();
      warp.filter.destroy();
      root.destroy({ children: false });
    },
  };
}
