// A arena em tela: o campo, a equipe, os golpes, as bolas e os itens. A arena de teste e as lutas do jogo usam a mesma.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  advance, ARENA, arenaMoves, autoCommand, newPilot, badgesOf, blocked, canUse, formsReady, cooldownFor, currentUltimate, ultimateReady, DODGE_COOLDOWN, ITEMS, newClock, stepArena, STEP,
  type Arena, type Fighter, type Foe, type HazardKind, type ItemId, type ItemShortcut,
} from '@pokesim-evolution/engine';
import { battleMoves } from '@pokesim-evolution/data/battle-data';
import { effectivenessLabel, TYPE_LABELS } from '@/lib/battle/typechart';
import { sheetPath } from '@/lib/form-sheet-path';
import { sheetRow, sheetRowsOf, spriteFit } from '@/lib/sprite-fit';
import { createArenaFx, drawFootprint, drawRange, LIFT } from '@/lib/arena-fx';
import { BLAST_TIME, drawBall, drawBlasts, drawBoard, drawDowned, drawStrikes, hidden, type Blast } from '@/lib/arena-draw';
import { drawTransform, INTRO_TIME } from '@/lib/arena-intro';
import { palettes } from '@/lib/battle-fx/glyphs';
import { assistTarget, schemeOf, walkToward } from '@/lib/battle-controls';
import { createStage } from '@/lib/arena-pixi/stage';
import { frameTexture } from '@/lib/arena-pixi/textures';
import { useSettings } from '@/lib/settings';
import '@/styles/realtime-arena.css';

export type FoeLook = { scale: number; shiny?: boolean; shadow?: boolean };
export type ArenaScene = {
  arena: Arena;
  /** desenho de cada inimigo, na ordem de `arena.foes` */
  foes: readonly FoeLook[];
  title: string;
  /** chão pintado; sem ele, o gramado liso */
  backdrop?: CanvasImageSource | null;
  shinyTeam?: readonly boolean[];
  /** animação de entrada: o treinador vira o Pokémon */
  intro?: { trainerUrl: string; trainerName: string } | null;
  /** só mostrando a animação de um golpe */
  demo?: boolean;
  /** demonstração de ultimate (e a forma Gigantamax a assumir antes) */
  demoUltimate?: boolean;
  demoForm?: string;
};
export type BallOption = { id: string; label: string; count?: number };

type Props = {
  /** monta a luta; trocar a função recomeça */
  setup: () => ArenaScene;
  auto: boolean;
  onToggleAuto: () => void;
  /** bolas à mão; vazio esconde a fileira */
  balls: readonly BallOption[];
  onRestart?: () => void;
  /** depois de cada passo; `events` são os avisos que o passo gerou */
  onStep?: (arena: Arena, dt: number, events: Arena['events']) => void;
  paused?: boolean;
  /** as teclas ficam só com a luta (dentro do jogo) */
  captureKeys?: boolean;
  /** linha sob o resultado no campo; `null` não desenha o resultado */
  endHint?: string | null;
  children?: ReactNode;
};

/** A tecla apertada; os números saem pela posição, para o Shift não os virar em símbolos. */
const keyOf = (event: KeyboardEvent) => (event.code.startsWith('Digit') ? event.code.slice(5) : event.key.toLowerCase());

/** Cores no chão das armadilhas e do céu de cada clima e terreno. */
const hazardColors: Record<HazardKind, string> = { spikes: '#6b5b4b', 'toxic-spikes': '#7e3fa0', 'stealth-rock': '#8d7a3d', 'sticky-web': '#e5e7eb' };
const fieldTints: Record<string, string> = {
  'sunny-day': 'rgba(255, 170, 40, .18)', 'rain-dance': 'rgba(40, 90, 200, .2)', sandstorm: 'rgba(190, 150, 80, .22)',
  hail: 'rgba(200, 235, 255, .22)', snowscape: 'rgba(235, 245, 255, .25)', 'electric-terrain': 'rgba(250, 220, 40, .16)',
  'grassy-terrain': 'rgba(30, 160, 60, .2)', 'misty-terrain': 'rgba(245, 150, 210, .18)', 'psychic-terrain': 'rgba(170, 80, 220, .18)',
};

const sheetCache = new Map<string, HTMLImageElement>();
function sheet(sprite: string, shiny = false) {
  const path = sheetPath(sprite, shiny);
  let image = sheetCache.get(path);
  if (!image) {
    image = new Image();
    image.src = `${import.meta.env.BASE_URL}${path}`;
    sheetCache.set(path, image);
  }
  return image;
}

/** Selo dos golpes que pegam vários de uma vez: em volta do usuário, na explosão do projétil ou em cone. */
export function AreaMark({ name }: { name: string }) {
  const { shape } = arenaMoves.get(name)!;
  const mark = shape.kind === 'area' ? { label: '◎ ÁREA', title: `Pega tudo em volta (raio ${shape.radius})` }
    : shape.kind === 'projectile' && shape.splash ? { label: '✹ ÁREA', title: `Explode e pega em volta (raio ${shape.splash})` }
      : shape.kind === 'cone' ? { label: '◭ CONE', title: `Pega todos num leque à frente (alcance ${shape.range})` }
        : null;
  return mark && <b className="rt-area" title={mark.title}>{mark.label}</b>;
}

export const seconds = (value: number) => `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;

/** Poder do golpe; nos múltiplos, o de cada acerto e quantas vezes bate. */
export function powerLabel(name: string): string {
  const { category, power, minHits, maxHits } = battleMoves.get(name)!;
  if (category === 'status') return 'status';
  const each = arenaMoves.get(name)!.power ?? power;
  if (!maxHits || maxHits < 2) return String(each);
  if (arenaMoves.get(name)!.rising) return Array.from({ length: maxHits }, (_, i) => each * (i + 1)).join(' + ');
  return `${each} × ${minHits === maxHits ? maxHits : `${minHits}–${maxHits}`}`;
}

/** Na demonstração, deixa o jogador a uma distância em que o golpe pega e já o solta. */
function stageDemo(arena: Arena) {
  const { player, target } = arena;
  const { shape } = arena.moves[0]!;
  const distance = shape.kind === 'projectile' ? Math.min(5, shape.range * 0.8) : shape.kind === 'melee' ? shape.range + target.radius * 0.5
    : shape.kind === 'cone' ? shape.range * 0.7 : shape.kind === 'dash' ? shape.distance * 0.8
      : shape.kind === 'area' ? shape.radius * 0.8 : 3;
  player.x = target.x - Math.max(distance, player.radius + target.radius + 0.05);
}

/** Deslocamento visual curto do sprite (avanço ao atacar, tranco ao apanhar) e clarão do acerto. */
type Kick = { x: number; y: number; age: number; flash: boolean };
const KICK_TIME = 0.18;

type Floater = { x: number; y: number; text: string; color: string; age: number };

export function ArenaView({ setup, auto, onToggleAuto, balls, onRestart, onStep, paused = false, captureKeys = false, endHint = 'Aperte R para recomeçar', children }: Props) {
  /** golpes nos botões agora (a troca e o Transform mudam) */
  const [kit, setKit] = useState<readonly string[]>([]);
  const [names, setNames] = useState<readonly string[]>([]);
  const [chosen, setBall] = useState<string | null>(null);
  /** formas que o Pokémon em campo pode assumir agora */
  const [forms, setForms] = useState<readonly { name: string; label: string }[]>([]);
  /** itens que há nesta luta (posições em `ITEMS`) */
  const [stock, setStock] = useState<readonly number[]>([]);
  const queuedForm = useRef<string | null>(null);
  const [caught, setCaught] = useState<readonly string[]>([]);
  // A bola escolhida; se acabou, passa para a primeira que ainda há.
  const available = balls.filter((one) => one.count !== 0);
  const ball = available.find((one) => one.id === chosen)?.id ?? available[0]?.id ?? null;
  const settings = useSettings();
  const scheme = schemeOf(settings.controls);
  const schemeRef = useRef(scheme);
  schemeRef.current = scheme;
  const assistRef = useRef(false);
  assistRef.current = scheme.assist && settings.aimAssist;
  /** onde a tela do PixiJS é colocada */
  const fieldRef = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const queued = useRef<number | null>(null);
  const queuedSwap = useRef<number | null>(null);
  const queuedBall = useRef<string | null>(null);
  const queuedDodge = useRef(false);
  const queuedUltimate = useRef(false);
  const ultimateButton = useRef<HTMLButtonElement>(null);
  const [ultimate, setUltimate] = useState<{ name: string; label: string; type: string; kind: 'z' | 'gmax' } | null>(null);
  const queuedItem = useRef<ItemId | ItemShortcut | null>(null);
  const itemButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const dodgeButton = useRef<HTMLButtonElement>(null);
  /** mouse sobre o campo, em tiles; fica entre um recomeço e outro */
  const mouse = useRef<readonly [number, number] | null>(null);
  /** golpe sendo segurado: mostra o alcance e sai ao soltar */
  const aiming = useRef<number | null>(null);
  const release = useRef<(slot: number) => void>(() => {});
  // O laço do campo lê sempre o valor atual, sem recomeçar a luta.
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const autoToggleRef = useRef(onToggleAuto);
  autoToggleRef.current = onToggleAuto;
  const restartRef = useRef(onRestart);
  restartRef.current = onRestart;
  const stepRef = useRef(onStep);
  stepRef.current = onStep;
  const throwRef = useRef(() => {});
  throwRef.current = () => { if (ball) queuedBall.current = ball; };
  const nextBallRef = useRef(() => {});
  nextBallRef.current = () => {
    if (available.length) setBall(available[(available.findIndex((one) => one.id === ball) + 1) % available.length]!.id);
  };

  useEffect(() => {
    const field = fieldRef.current!;
    const scene = setup();
    const { arena, demo } = scene;
    const looks = new Map<Fighter, FoeLook>(arena.foes.map((foe, i) => [foe.body, scene.foes[i]!]));
    arena.team.forEach((member, i) => { if (scene.shinyTeam?.[i]) looks.set(member.body, { scale: 1, shiny: true }); });
    const shinyOf = (fighter: Fighter) => looks.get(fighter)?.shiny ?? false;
    const scaleOf = (fighter: Fighter) => looks.get(fighter)?.scale ?? 1;
    const trainer = scene.intro ? new Image() : null;
    if (trainer) trainer.src = scene.intro!.trainerUrl;
    /** segundos já passados da transformação; sem ela, começa pronta */
    let introTime = scene.intro ? 0 : INTRO_TIME;
    const fx = createArenaFx({ ultimateTitle: false });
    let shownMoves = arena.moves;
    setKit(arena.moves.map((move) => move.name));
    setNames(arena.team.map((member) => member.body.name));
    let shownNames = arena.team.map((member) => member.body.name).join();
    let shownForms = '';
    setForms([]);
    setStock(ITEMS.flatMap((item, i) => (arena.bag[item.id] > 0 ? [i] : [])));
    queuedForm.current = null;
    for (const member of arena.team) for (const form of member.forms) sheet(form.setup.look ?? '', shinyOf(member.body));
    const clock = newClock();
    for (const body of [...arena.team.map((one) => one.body), ...arena.foes.map((foe) => foe.body)]) sheet(body.look, shinyOf(body));
    let blasts: Blast[] = [];
    const pilot = newPilot();
    let ghosts: { x: number; y: number; age: number }[] = [];
    const caughtNow = new Set<Foe>();
    const held = new Set<string>();
    /** ponto clicado para onde andar (esquema MOBA), se o botão segue apertado e há quanto tempo não sai do lugar */
    let goal: { x: number; y: number } | null = null;
    let following = false;
    let stuck = 0;
    /** inimigo em que a mira assistida grudou */
    let locked: Fighter | null = null;
    let floaters: Floater[] = [];
    const kicks = new Map<Fighter, Kick>();
    /** posições do passo anterior, para desenhar entre um passo e outro */
    let previous = new Map<object, readonly [number, number]>();
    let hitNumber = 0;
    let tile = 1;
    let last = performance.now();
    let frameId = 0;
    queued.current = null;
    queuedSwap.current = null;
    queuedBall.current = null;
    queuedDodge.current = false;
    queuedItem.current = null;
    aiming.current = null;
    queuedUltimate.current = false;
    if (demo) {
      // A ultimate mira sozinha: de longe dá para ver o caminho dela.
      if (scene.demoUltimate) { arena.player.x = arena.target.x - 7; queuedUltimate.current = true; }
      else { stageDemo(arena); queued.current = 0; }
      if (scene.demoForm) queuedForm.current = scene.demoForm;
    }
    let shownUltimate = '';
    setUltimate(null);

    const stage = createStage(field, {
      width: ARENA.width,
      height: ARENA.height,
      calm: () => document.documentElement.hasAttribute('data-reduced-motion'),
      portrait: (fighter, toLeft) => {
        const image = sheet(fighter.look, shinyOf(fighter));
        if (!image.complete || !image.naturalWidth) return null;
        const width = image.naturalWidth / 4;
        const height = image.naturalHeight / 4;
        return frameTexture(image, 0, sheetRow(sheetRowsOf(fighter.look), toLeft ? 1 : 2) * height, width, height);
      },
    });
    const { director, layers } = stage;
    /** camada em que os desenhos abaixo caem agora */
    let context = layers.ground.context;
    /** tamanho da tela em pixels */
    const canvas = { width: 1, height: 1 };

    const measure = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      // A área visível do campo: a largura que cabe sem passar da altura.
      const wide = Math.min(field.clientWidth, field.clientHeight > 40 ? (field.clientHeight * ARENA.width) / ARENA.height : Infinity);
      canvas.width = Math.max(1, Math.round(wide * ratio));
      canvas.height = Math.max(1, Math.round((canvas.width * ARENA.height) / ARENA.width));
      tile = canvas.width / ARENA.width;
      stage.resize(canvas.width, canvas.height);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(field);

    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLSelectElement) return;
      // Digitando na busca, as teclas não comandam o Pokémon.
      if (event.target instanceof HTMLInputElement && event.target.type !== 'checkbox') return;
      const key = keyOf(event);
      if (pausedRef.current) return;
      // Dentro do jogo as teclas são da luta: não acionam os atalhos das telas.
      if (captureKeys) { event.stopImmediatePropagation(); if (key !== 'tab') event.preventDefault(); }
      if (introTime < INTRO_TIME && (key === 'enter' || key === ' ' || key === 'escape')) { introTime = INTRO_TIME; return; }
      const use = schemeRef.current;
      // Os golpes vêm primeiro: no MOBA o R é um golpe, não o recomeço da arena de teste.
      if (key in use.moveKeys) { event.preventDefault(); if (!event.repeat) aiming.current = use.moveKeys[key]!; return; }
      if (use.dodgeKeys.includes(key)) { event.preventDefault(); if (!event.repeat) queuedDodge.current = true; return; }
      if (key === use.ballKey) { event.preventDefault(); if (!event.repeat) throwRef.current(); return; }
      if (key === use.stopKey) { goal = null; following = false; return; }
      if (key === use.ultimateKey && currentUltimate(arena)) { event.preventDefault(); if (!event.repeat) queuedUltimate.current = true; return; }
      if (key === 'r') { restartRef.current?.(); return; }
      if (key === 'escape') { aiming.current = null; return; }
      const position = use.teamKeys.indexOf(key);
      if (position >= 0) { queuedSwap.current = position; return; }
      if (key in use.cycleKeys) {
        // Próximo (ou anterior) que ainda está de pé.
        const step = use.cycleKeys[key]! > 0 ? 1 : arena.team.length - 1;
        for (let i = 1; i < arena.team.length; i += 1) {
          const next = (arena.current + step * i) % arena.team.length;
          if (arena.team[next]!.body.hp > 0) { queuedSwap.current = next; break; }
        }
        return;
      }
      if (key === 'v') { if (!event.repeat) queuedForm.current = formsReady(arena)[0]?.name ?? null; return; }
      if (key === 'z' || key === 'x') { if (!event.repeat) queuedItem.current = key === 'z' ? 'auto-potion' : 'auto-cure'; return; }
      if (key === 'c') { if (!event.repeat) queuedItem.current = 'revive'; return; }
      if (key === 't') { if (!event.repeat) autoToggleRef.current(); return; }
      if (key === 'g') { nextBallRef.current(); return; }
      if (!(key in use.directions)) return;
      event.preventDefault();
      held.add(key);
    }
    function onKeyUp(event: KeyboardEvent) {
      const key = keyOf(event);
      const use = schemeRef.current;
      held.delete(key);
      if (key in use.moveKeys && aiming.current === use.moveKeys[key]) release.current(use.moveKeys[key]!);
    }
    const onBlur = () => { held.clear(); aiming.current = null; following = false; };
    // O golpe é desenhado acima dos pés: descontar isso faz ele passar por onde o ponteiro está.
    function onMouseMove(event: PointerEvent) {
      const box = field.querySelector('canvas')?.getBoundingClientRect();
      if (!box) return;
      // A câmera pode estar aproximada: o ponteiro vale no ponto do campo que está sob ele.
      const [x, y] = director.camera.toWorld(((event.clientX - box.left) / box.width) * ARENA.width, ((event.clientY - box.top) / box.height) * ARENA.height);
      mouse.current = [x, y + LIFT];
      if (following) goal = ground();
    }
    /** O ponto do chão sob o ponteiro (a mira fica acima dos pés). */
    const ground = () => (mouse.current ? { x: mouse.current[0], y: mouse.current[1] - LIFT } : null);
    function onButtonDown(event: MouseEvent) {
      const use = schemeRef.current;
      if (pausedRef.current || (use.walkButton === null && !(event.button in use.mouseMoves))) return;
      event.preventDefault();
      onMouseMove(event as PointerEvent);
      if (event.button === use.walkButton) { following = true; stuck = 0; goal = ground(); return; }
      const slot = use.mouseMoves[event.button];
      if (slot !== undefined) aiming.current = slot;
    }
    function onButtonUp(event: MouseEvent) {
      const use = schemeRef.current;
      if (event.button === use.walkButton) following = false;
      const slot = use.mouseMoves[event.button];
      if (slot === undefined || aiming.current !== slot) return;
      // Soltar fora do campo cancela.
      if (event.target instanceof HTMLCanvasElement && field.contains(event.target)) release.current(slot);
      else aiming.current = null;
    }
    /** Com o mouse nos controles, o botão direito não abre o menu do navegador. */
    function onContextMenu(event: MouseEvent) {
      if (schemeRef.current.id !== 'classic' && event.target instanceof Element && event.target.closest('.rt-arena')) event.preventDefault();
    }
    const onMouseLeave = () => { mouse.current = null; };
    field.addEventListener('pointermove', onMouseMove);
    field.addEventListener('pointerleave', onMouseLeave);
    field.addEventListener('mousedown', onButtonDown);
    window.addEventListener('mouseup', onButtonUp);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown, captureKeys);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const ready = (slot: number) => !arena.casting && !arena.dodge && canUse(arena.cooldowns, arena.moves[slot]?.name ?? '');

    // Soltar faz o golpe sair; se faltar muito para recarregar, o toque é ignorado.
    release.current = (slot) => {
      aiming.current = null;
      const move = arena.moves[slot];
      if (move && (arena.cooldowns.moves[move.name] ?? 0) <= 0.5) queued.current = slot;
    };

    function update(dt: number) {
      if (pausedRef.current) return;
      if (introTime < INTRO_TIME) { introTime += dt; return; }
      let dx = 0;
      let dy = 0;
      let slot: number | null = null;
      const use = schemeRef.current;
      for (const key of held) {
        const way = use.directions[key];
        if (!way) continue;
        dx += way[0];
        dy += way[1];
      }
      dx = Math.sign(dx);
      dy = Math.sign(dy);
      if (use.walkButton === null) goal = null;
      if (goal) {
        const way = walkToward(arena.walls, arena.player, goal);
        if (way) [dx, dy] = way;
        else goal = null;
      }
      locked = assistRef.current && mouse.current
        ? assistTarget(mouse.current, arena.foes.filter((foe) => foe.state === 'active').map((foe) => foe.body)) : null;
      const aim: readonly [number, number] | null = locked ? [locked.x, locked.y] : mouse.current;
      arena.pointer = aim;
      // Segurando um golpe, o Pokémon já vira para o mouse.
      if (aiming.current !== null && arena.pointer && !arena.player.moving) {
        const x = arena.pointer[0] - arena.player.x;
        const y = arena.pointer[1] - arena.player.y;
        arena.player.facing = Math.abs(x) >= Math.abs(y) ? (x < 0 ? 1 : 2) : (y < 0 ? 3 : 0);
      }
      // O golpe pedido fica guardado até poder sair.
      if (queued.current !== null && ready(queued.current)) { slot = queued.current; queued.current = null; }
      previous = new Map([arena.player, ...arena.foes.map((foe) => foe.body), ...arena.projectiles].map((body) => [body, [body.x, body.y] as const]));
      const swap = queuedSwap.current;
      const throwing = queuedBall.current;
      queuedSwap.current = null;
      queuedBall.current = null;
      const dodge = queuedDodge.current;
      queuedDodge.current = false;
      const item = queuedItem.current;
      queuedItem.current = null;
      const form = queuedForm.current;
      queuedForm.current = null;
      // Na demonstração G-Max a ultimate espera a transformação do passo anterior.
      const special = queuedUltimate.current && !form;
      if (!form) queuedUltimate.current = false;
      // No auto battle a IA completa o que o jogador não estiver comandando: as teclas têm a vez.
      const bot = autoRef.current && !demo ? autoCommand(arena, pilot, dt) : null;
      const walking = dx !== 0 || dy !== 0;
      if (bot?.pointer) arena.pointer = bot.pointer;
      if (aiming.current !== null) arena.pointer = aim;
      // O dash do MOBA vai para o ponteiro (não para o inimigo em que a mira grudou).
      const point = use.dodgeToMouse && dodge ? ground() : null;
      const before = { x: arena.player.x, y: arena.player.y };
      stepArena(arena, {
        dx: walking || !bot ? dx : bot.dx, dy: walking || !bot ? dy : bot.dy,
        dodgeTo: point ? [point.x - arena.player.x, point.y - arena.player.y] : null,
        slot: slot ?? (bot && aiming.current === null ? bot.slot : null),
        swap: swap ?? bot?.swap, ball: throwing, dodge: dodge || bot?.dodge, item: item ?? bot?.item, form: form ?? bot?.form,
        ultimate: special || bot?.ultimate,
      }, dt);
      // Clicou onde não dá para chegar: desiste em vez de ficar empurrando o obstáculo.
      stuck = goal && !following && Math.hypot(arena.player.x - before.x, arena.player.y - before.y) < 0.005 ? stuck + dt : 0;
      if (stuck > 0.6) { goal = null; stuck = 0; }
      // Rastro da esquiva.
      if (arena.dodge) ghosts.push({ x: arena.player.x, y: arena.player.y, age: 0 });
      for (const ghost of ghosts) ghost.age += dt;
      ghosts = ghosts.filter((ghost) => ghost.age < 0.25);
      for (const kick of kicks.values()) kick.age += dt;
      for (const blast of blasts) blast.age += dt;
      blasts = blasts.filter((blast) => blast.age < BLAST_TIME);
      for (const foe of arena.foes) {
        if (foe.state !== 'caught' || caughtNow.has(foe)) continue;
        caughtNow.add(foe);
        setCaught((list) => [...list, foe.body.name]);
      }

      for (const event of arena.events) {
        fx.react(arena, event);
        director.react(arena, event);
        // Os eventos guardam a posição: serve para achar qual dos inimigos foi.
        const at = (x: number, y: number) => [...arena.foes.map((foe) => foe.body)]
          .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]!;
        if (event.kind === 'cast' && event.move.shape.kind === 'melee') {
          const who = event.by === 'player' ? arena.player : at(event.x, event.y);
          kicks.set(who, { x: Math.cos(event.angle) * 0.4, y: Math.sin(event.angle) * 0.4, age: 0, flash: false });
        }
        if (event.kind === 'hit' && event.damage > 0) {
          const hurt = event.by === 'player' ? at(event.x, event.y) : arena.player;
          const from = event.by === 'player' ? arena.player : arena.target;
          const gap = Math.hypot(hurt.x - from.x, hurt.y - from.y) || 1;
          kicks.set(hurt, { x: ((hurt.x - from.x) / gap) * 0.3, y: ((hurt.y - from.y) / gap) * 0.3, age: 0, flash: true });
        }
        if (event.kind === 'strike') blasts.push({ x: event.x, y: event.y, radius: event.radius, type: event.type, age: 0 });
        if (event.kind === 'note') {
          floaters.push({
            x: event.x + ((hitNumber % 3) - 1) * 0.5, y: event.y - 1.6 - (hitNumber++ % 3) * 0.45, age: 0, text: event.text,
            color: event.tone === 'good' ? '#86efac' : event.tone === 'bad' ? '#fca5a5' : '#e2e8f0',
          });
        }
        if (event.kind === 'hit') {
          const label = event.effectiveness === 1 ? '' : ` ${effectivenessLabel(event.effectiveness)}`;
          floaters.push({
            // Alterna os lados para os números de acertos seguidos não se sobreporem.
            x: event.x + ((hitNumber % 3) - 1) * 0.7, y: event.y - 1.2 - (hitNumber++ % 3) * 0.5, age: 0, text: `${event.damage}${event.crit ? '!' : ''}${label}`,
            color: event.effectiveness > 1 ? '#ffd23f' : event.effectiveness < 1 ? '#b9c2cc' : '#fff',
          });
        }
      }
      const happened = arena.events;
      arena.events = [];
      // Quem usa a vista pode anotar avisos novos (XP, nível): entram no próximo passo.
      stepRef.current?.(arena, dt, happened);
      const open = formsReady(arena);
      const key = open.map((one) => one.name).join();
      if (key !== shownForms) { shownForms = key; setForms(open.map(({ name, label }) => ({ name, label }))); }
      const named = arena.team.map((member) => member.body.name).join();
      if (named !== shownNames) { shownNames = named; setNames(arena.team.map((member) => member.body.name)); }
      if (arena.moves !== shownMoves) {
        shownMoves = arena.moves;
        queued.current = null;
        aiming.current = null;
        setKit(arena.moves.map((move) => move.name));
      }
      fx.update(dt);
      for (const floater of floaters) floater.age += dt;
      floaters = floaters.filter((floater) => floater.age < 0.8);
    }

    function circle(x: number, y: number, radius: number) {
      context.beginPath();
      context.arc(x * tile, y * tile, radius * tile, 0, Math.PI * 2);
    }

    /** Inimigos que aparecem no campo agora. */
    const onField = () => arena.foes.filter((foe, i) => (foe.state === 'active' || foe.state === 'down') && !hidden(arena, i));

    function drawFighter(fighter: Fighter) {
      const image = sheet(fighter.look, shinyOf(fighter));
      const down = fighter.hp === 0;
      const scale = scaleOf(fighter);
      if (looks.get(fighter)?.shadow) {
        context.fillStyle = 'rgba(126, 58, 242, .4)';
        context.beginPath();
        context.ellipse(fighter.x * tile, fighter.y * tile, fighter.radius * tile * 1.7, fighter.radius * tile, 0, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = 'rgba(0, 0, 0, .25)';
      context.beginPath();
      context.ellipse(fighter.x * tile, fighter.y * tile, fighter.radius * tile, fighter.radius * tile * 0.55, 0, 0, Math.PI * 2);
      context.fill();

      const fit = spriteFit(fighter.look, false, fighter.facing);
      const size = fit.frame * tile * scale;
      // Trocando, o Pokémon vai sumindo em luz.
      const leaving = fighter === arena.player && arena.switching && fighter.hp > 0 ? arena.switching.left / arena.switching.total : 1;
      if (image.complete && image.naturalWidth) {
        const width = image.naturalWidth / 4;
        const height = image.naturalHeight / 4;
        const column = fighter.moving ? Math.floor(fighter.clock) % 4 : 0;
        const row = sheetRow(sheetRowsOf(fighter.look), fighter.facing);
        const kick = kicks.get(fighter);
        const swing = kick && kick.age < KICK_TIME ? Math.sin((kick.age / KICK_TIME) * Math.PI) : 0;
        context.save();
        context.translate((fighter.x + (kick?.x ?? 0) * swing) * tile, (fighter.y + (kick?.y ?? 0) * swing) * tile);
        if (kick?.flash && kick.age < 0.1) context.filter = 'brightness(2.4)';
        if (leaving < 1) { context.globalAlpha = 0.3 + leaving * 0.7; context.filter = `brightness(${1 + (1 - leaving) * 2})`; }
        if (down) { context.rotate(Math.PI / 2); context.globalAlpha = 0.65; }
        context.drawImage(image, column * width, row * height, width, height, -fit.centerX * size, -fit.feet * size, size, size);
        context.restore();
      } else {
        // Sem a pasta recursos/, um círculo no lugar do sprite.
        context.fillStyle = fighter === arena.player ? '#3b82f6' : '#ef4444';
        circle(fighter.x, fighter.y - fighter.radius, fighter.radius);
        context.fill();
      }
    }

    /** Barra de HP e efeitos, por cima dos sprites para nada ficar escondido. */
    function drawStatus(fighter: Fighter, label = '') {
      const fit = spriteFit(fighter.look, false, fighter.facing);
      const barWidth = tile * 1.8 * Math.min(2, scaleOf(fighter));
      const x = fighter.x * tile - barWidth / 2;
      // Perto do topo, a barra fica abaixo do nome da luta.
      const y = Math.max(scene.title ? tile * 1.4 : 2, (fighter.y - fit.size * scaleOf(fighter) - 0.35) * tile);
      context.fillStyle = '#1b2330';
      context.fillRect(x, y, barWidth, tile * 0.2);
      const share = fighter.hp / fighter.maxHp;
      context.fillStyle = share > 0.5 ? '#4ade80' : share > 0.2 ? '#facc15' : '#f87171';
      context.fillRect(x, y, barWidth * share, tile * 0.2);
      if (fighter === arena.player) {
        // Barrinha da esquiva: cheia e azul quando está pronta.
        const charge = 1 - arena.dodgeWait / DODGE_COOLDOWN;
        context.fillStyle = '#1b2330';
        context.fillRect(x, y + tile * 0.24, barWidth, tile * 0.09);
        context.fillStyle = charge >= 1 ? '#7dd3fc' : '#64748b';
        context.fillRect(x, y + tile * 0.24, barWidth * charge, tile * 0.09);
      }

      // Efeitos ativos com os segundos que faltam, em linhas acima da barra de HP.
      context.font = `700 ${tile * 0.45}px "Manrope Variable", sans-serif`;
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      const badges = badgesOf(fighter).map((badge) => ({ ...badge, text: badge.left > 0 ? `${badge.label} ${Math.ceil(badge.left)}` : badge.label }));
      const all = label ? [{ text: label, tone: 'leader' as const }, ...badges] : badges;
      for (let start = 0, line = 0; start < all.length; start += 3, line += 1) {
        const row = all.slice(start, start + 3);
        const widths = row.map((badge) => context.measureText(badge.text).width + tile * 0.2);
        let left = fighter.x * tile - (widths.reduce((sum, width) => sum + width, 0) + (row.length - 1) * 2) / 2;
        const top = y - (line + 1) * tile * 0.6;
        row.forEach((badge, i) => {
          context.fillStyle = badge.tone === 'good' ? '#166534' : badge.tone === 'leader' ? '#a16207' : '#991b1b';
          context.fillRect(left, top, widths[i]!, tile * 0.55);
          context.fillStyle = '#fff';
          context.fillText(badge.text, left + tile * 0.08, top + tile * 0.29);
          left += widths[i]! + 2;
        });
      }
      context.textBaseline = 'alphabetic';
    }

    /** Armadilhas no chão, com os segundos que faltam. Piscam perto de sumir. */
    function drawHazards() {
      for (const hazard of arena.hazards) {
        const color = hazardColors[hazard.kind];
        context.globalAlpha = hazard.left < 3 && Math.floor(hazard.left * 6) % 2 ? 0.35 : 1;
        context.strokeStyle = color;
        context.lineWidth = tile * 0.06;
        context.setLineDash([tile * 0.3, tile * 0.2]);
        circle(hazard.x, hazard.y, hazard.radius);
        context.stroke();
        context.setLineDash([]);
        context.fillStyle = color;
        for (let i = 0; i < 18; i += 1) {
          const angle = i * 2.4;
          const distance = Math.sqrt((i + 0.5) / 18) * hazard.radius * 0.9;
          const x = (hazard.x + Math.cos(angle) * distance) * tile;
          const y = (hazard.y + Math.sin(angle) * distance) * tile;
          context.beginPath();
          if (hazard.kind === 'sticky-web') {
            for (let k = 0; k < 3; k += 1) {
              const a = (k / 3) * Math.PI;
              context.moveTo(x - Math.cos(a) * tile * 0.25, y - Math.sin(a) * tile * 0.25);
              context.lineTo(x + Math.cos(a) * tile * 0.25, y + Math.sin(a) * tile * 0.25);
            }
            context.lineWidth = tile * 0.03;
            context.stroke();
          } else {
            context.moveTo(x - tile * 0.13, y + tile * 0.09);
            context.lineTo(x, y - tile * 0.2);
            context.lineTo(x + tile * 0.13, y + tile * 0.09);
            context.fill();
          }
        }
        context.font = `700 ${tile * 0.45}px "Manrope Variable", sans-serif`;
        context.textAlign = 'center';
        context.fillStyle = '#fff';
        context.fillText(String(Math.ceil(hazard.left)), hazard.x * tile, (hazard.y + hazard.radius - 0.15) * tile);
        context.globalAlpha = 1;
      }
    }

    /** Aviso de onde o golpe de um inimigo vai pegar. */
    function drawWarning({ mind, body: from }: Foe, offset: number) {
      const { casting } = mind;
      if (!casting) return;
      const progress = casting.move.windup > 0 ? Math.max(0, Math.min(1, 1 - (casting.left - offset) / casting.move.windup)) : 1;
      drawFootprint(context, tile, from, casting.move.shape, [casting.dx, casting.dy], '#ef4444', progress);
    }

    function drawCrosshair() {
      if (!mouse.current) return;
      const x = mouse.current[0] * tile;
      const y = (mouse.current[1] - LIFT) * tile;
      context.beginPath();
      context.arc(x, y, tile * 0.18, 0, Math.PI * 2);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        context.moveTo(x + dx * tile * 0.1, y + dy * tile * 0.1);
        context.lineTo(x + dx * tile * 0.3, y + dy * tile * 0.3);
      }
      context.strokeStyle = '#1b2330';
      context.lineWidth = tile * 0.09;
      context.stroke();
      context.strokeStyle = '#fff';
      context.lineWidth = tile * 0.04;
      context.stroke();
    }

    function draw(offset: number) {
      const [shakeX, shakeY] = fx.shake();
      stage.begin();
      context = layers.ground.context;
      if (scene.backdrop) context.drawImage(scene.backdrop, 0, 0, canvas.width, canvas.height);
      else {
        for (let row = 0; row < ARENA.height; row += 1) {
          for (let col = 0; col < ARENA.width; col += 1) {
            context.fillStyle = (row + col) % 2 ? '#6aaa55' : '#72b25c';
            context.fillRect(col * tile, row * tile, tile + 1, tile + 1);
          }
        }
      }
      for (const field of Object.values(arena.player.effects.fields)) {
        context.fillStyle = fieldTints[field.move]!;
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      drawHazards();
      drawStrikes(context, tile, arena);
      for (const [at, radius, color] of [[goal, 0.28, '#4ade80'], [locked, locked ? locked.radius + 0.25 : 0, '#f87171']] as const) {
        if (!at) continue;
        context.beginPath();
        context.ellipse(at.x * tile, at.y * tile, radius * tile, radius * tile * 0.6, 0, 0, Math.PI * 2);
        context.strokeStyle = color;
        context.lineWidth = tile * 0.07;
        context.stroke();
      }
      context = layers.mid.context;
      fx.drawGround(context, tile, arena, offset);
      if (aiming.current !== null && !arena.casting && arena.moves[aiming.current]) drawRange(context, tile, arena, aiming.current);
      const foes = onField();
      for (const foe of foes) drawWarning(foe, offset);
      for (const ghost of ghosts) {
        context.fillStyle = `rgba(190, 225, 255, ${0.5 * (1 - ghost.age / 0.25)})`;
        context.beginPath();
        context.ellipse(ghost.x * tile, (ghost.y - 0.5) * tile, arena.player.radius * tile, arena.player.radius * tile * 1.2, 0, 0, Math.PI * 2);
        context.fill();
      }
      context = layers.actors.context;
      const entering = introTime < INTRO_TIME;
      const bodies = entering ? foes.map((foe) => foe.body) : [arena.player, ...foes.map((foe) => foe.body)];
      for (const body of bodies.sort((a, b) => a.y - b.y)) drawFighter(body);
      if (entering) {
        drawTransform(context, tile, canvas.width, canvas.height, {
          time: introTime, x: arena.player.x, y: arena.player.y, trainer,
          caption: `${scene.intro!.trainerName} se transformou em ${arena.player.name}!`,
          pokemon: (filter, scale, alpha) => {
            const facing = arena.player.facing;
            arena.player.facing = 2;
            context.save();
            context.translate(arena.player.x * tile, arena.player.y * tile);
            context.scale(scale, scale);
            context.translate(-arena.player.x * tile, -arena.player.y * tile);
            context.filter = filter;
            context.globalAlpha = alpha;
            drawFighter(arena.player);
            context.restore();
            arena.player.facing = facing;
          },
        });
      }
      context = layers.effects.context;
      fx.drawOver(context, tile, arena, offset);
      drawBlasts(context, tile, blasts);
      drawBall(context, tile, arena);
      context = layers.hud.context;
      drawCrosshair();
      for (const foe of foes) if (foe.body.hp > 0) drawStatus(foe.body, foe.leader ? 'LÍDER' : '');
      if (!entering) drawStatus(arena.player);
      drawDowned(context, tile, arena);

      context.font = `700 ${tile * 0.62}px "Manrope Variable", sans-serif`;
      context.textAlign = 'center';
      context.lineWidth = tile * 0.1;
      context.strokeStyle = '#1b2330';
      for (const floater of floaters) {
        const y = (floater.y - floater.age) * tile;
        context.strokeText(floater.text, floater.x * tile, y);
        context.fillStyle = floater.color;
        context.fillText(floater.text, floater.x * tile, y);
      }
      context = layers.screen.context;

      arena.moves.forEach((move, slot) => {
        const total = cooldownFor(move, arena.player.baseSpeed);
        const left = Math.max(arena.cooldowns.moves[move.name] ?? 0, 0);
        const button = buttons.current[slot];
        button?.style.setProperty('--left', String(left / total));
        // Pronto mostra a recarga total; recarregando, quanto falta e o total.
        const clockText = button?.querySelector('[data-cd]');
        const text = left > 0 ? `⏱ ${seconds(left)} / ${seconds(total)}` : `⏱ ${seconds(total)}`;
        if (clockText && clockText.textContent !== text) clockText.textContent = text;
        if (button) button.dataset.ready = String(ready(slot) && !arena.switching && !blocked(arena.player, move.data));
      });
      const special = currentUltimate(arena);
      const specialKey = special?.name ?? '';
      if (specialKey !== shownUltimate) {
        shownUltimate = specialKey;
        setUltimate(special && { name: special.name, label: special.data.displayName, type: special.data.type, kind: special.ultimate!.kind });
      }
      const specialButton = ultimateButton.current;
      if (special && specialButton) {
        const left = Math.max(arena.cooldowns.moves[special.name] ?? 0, 0);
        specialButton.style.setProperty('--left', String(left / special.cooldown));
        const text = left > 0 ? `⏱ ${seconds(left)} / ${seconds(special.cooldown)}` : `⏱ ${seconds(special.cooldown)}`;
        const clockText = specialButton.querySelector('[data-cd]');
        if (clockText && clockText.textContent !== text) clockText.textContent = text;
        specialButton.dataset.ready = String(ultimateReady(arena));
      }
      const dodging = dodgeButton.current;
      if (dodging) {
        dodging.dataset.ready = String(arena.dodgeWait <= 0);
        const text = arena.dodgeWait > 0 ? `⇧ Esquiva ⏱ ${seconds(arena.dodgeWait)} / ${seconds(DODGE_COOLDOWN)}` : `⇧ Esquiva (${schemeRef.current.dodgeLabel}) ⏱ ${seconds(DODGE_COOLDOWN)}`;
        if (dodging.textContent !== text) dodging.textContent = text;
      }
      ITEMS.forEach((item, i) => {
        const button = itemButtons.current[i];
        if (!button) return;
        const left = arena.bag[item.id];
        const wait = arena.itemWait[item.kind];
        button.dataset.ready = String(left > 0 && wait <= 0);
        const text = `${item.label} ×${left}${wait > 0 ? ` ⏱ ${Math.ceil(wait)}` : ''}`;
        if (button.textContent !== text) button.textContent = text;
      });
      // A barra da equipe segue a ordem em que entraram na arena.
      arena.team.forEach(({ body }, i) => {
        const card = cards.current[i];
        if (!card) return;
        card.style.setProperty('--hp', String(body.hp / body.maxHp));
        card.dataset.state = body.hp <= 0 ? 'down' : i === arena.current ? 'active' : arena.switching?.to === i ? 'next' : 'bench';
      });
      if (autoRef.current && !demo) {
        context.font = `700 ${tile * 0.55}px "Manrope Variable", sans-serif`;
        context.textAlign = 'left';
        context.fillStyle = '#ffd23f';
        context.fillText('AUTO', tile * 0.3, tile * 0.8);
      }
      drawBoard(context, tile, canvas.width, canvas.height, arena, scene.title, endHint);
      stage.end(tile, shakeX, shakeY);
    }

    /** Desenha com as posições entre o passo anterior e o atual: o movimento fica liso em qualquer monitor. */
    function drawBetween(share: number) {
      const moved = [arena.player, ...arena.foes.map((foe) => foe.body), ...arena.projectiles].map((body) => [body, body.x, body.y] as const);
      for (const [body, x, y] of moved) {
        const from = previous.get(body);
        if (!from) continue;
        body.x = from[0] + (x - from[0]) * share;
        body.y = from[1] + (y - from[1]) * share;
      }
      draw((share - 1) * STEP);
      for (const [body, x, y] of moved) { body.x = x; body.y = y; }
    }

    function frame(now: number) {
      const passed = Math.min(0.1, (now - last) / 1000);
      // Pausa no impacto: a luta para por um instante e os efeitos seguem em câmera lenta.
      const frozen = director.hold(passed);
      if (!frozen) advance(clock, (now - last) / 1000, update);
      last = now;
      if (!pausedRef.current) director.update(frozen ? passed * 0.2 : passed, arena);
      drawBetween(Math.min(1, Math.max(0, clock.pending / STEP)));
      frameId = requestAnimationFrame(frame);
    }
    frameId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      field.removeEventListener('pointermove', onMouseMove);
      field.removeEventListener('pointerleave', onMouseLeave);
      field.removeEventListener('mousedown', onButtonDown);
      stage.destroy();
      window.removeEventListener('mouseup', onButtonUp);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown, captureKeys);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [setup, captureKeys, endHint]);

  return (
    <div className="rt-stage">
          <div className="rt-field" ref={fieldRef} />
          <div className="rt-team">
            {names.map((name, i) => (
              <button key={`${i}-${name}`} type="button" ref={(element) => { cards.current[i] = element; }}
                onClick={(event) => { queuedSwap.current = i; event.currentTarget.blur(); }}>
                <kbd>{scheme.teamKeys[i]}</kbd>
                <strong>{name}</strong>
                <i />
              </button>
            ))}
          </div>
          <div className="rt-moves">
            {kit.map((name, slot) => {
              const data = battleMoves.get(name)!;
              return (
                <button key={`${slot}-${name}`} type="button" ref={(element) => { buttons.current[slot] = element; }}
                  style={{ ['--type' as string]: palettes[data.type].mid }}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    aiming.current = slot;
                  }}
                  onPointerUp={(event) => {
                    event.currentTarget.blur();
                    if (aiming.current !== slot) return;
                    // Arrastar para fora do botão antes de soltar cancela.
                    const box = event.currentTarget.getBoundingClientRect();
                    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
                    if (inside) release.current(slot);
                    else aiming.current = null;
                  }}
                  onPointerCancel={() => { aiming.current = null; }}
                  onContextMenu={(event) => event.preventDefault()}
                  // Enter ou espaço com o botão em foco.
                  onClick={(event) => { if (event.detail === 0) release.current(slot); }}>
                  <kbd>{scheme.moveLabels[slot]}</kbd>
                  <strong>{data.displayName}</strong>
                  <span>{[TYPE_LABELS[data.type], powerLabel(name)].join(' · ')}</span>
                  <span className="rt-info"><em data-cd /><AreaMark name={name} /></span>
                </button>
              );
            })}
            {ultimate && (
              <button type="button" className="rt-ultimate" ref={ultimateButton}
                style={{ ['--type' as string]: palettes[ultimate.type as keyof typeof palettes].mid }}
                onClick={(event) => { queuedUltimate.current = true; event.currentTarget.blur(); }}>
                <kbd>{scheme.ultimateLabel}</kbd>
                <strong>{ultimate.label}</strong>
                <span>{ultimate.kind === 'gmax' ? 'G-Max' : 'Z-move'} · {TYPE_LABELS[ultimate.type as keyof typeof TYPE_LABELS]}</span>
                <span className="rt-info"><em data-cd /></span>
              </button>
            )}
          </div>
          <div className="rt-balls">
            <button type="button" className="rt-dodge" ref={dodgeButton} onClick={(event) => { queuedDodge.current = true; event.currentTarget.blur(); }} />
            {forms.map((form, i) => (
              <button key={form.name} type="button" className="rt-form" onClick={(event) => { queuedForm.current = form.name; event.currentTarget.blur(); }}>
                ✦ {form.label}{i === 0 ? ' (V)' : ''}
              </button>
            ))}
            {balls.length > 0 && (
              <>
                <button type="button" onClick={(event) => { throwRef.current(); event.currentTarget.blur(); }}>Lançar bola ({scheme.ballLabel})</button>
                {balls.map((one) => (
                  <button key={one.id} type="button" aria-pressed={ball === one.id} disabled={one.count === 0} onClick={(event) => { setBall(one.id); event.currentTarget.blur(); }}>
                    {one.label}{one.count === undefined ? '' : ` ×${one.count}`}
                  </button>
                ))}
                <span>G troca de bola{caught.length ? ` · Capturados: ${caught.join(', ')}` : ''}</span>
              </>
            )}
          </div>
          {stock.length > 0 && (
            <div className="rt-balls rt-items">
              <span>Z poção · X remédio · C reviver</span>
              {stock.map((i) => {
                const item = ITEMS[i]!;
                return (
                  <button key={item.id} type="button" ref={(element) => { itemButtons.current[i] = element; }}
                    title={item.kind === 'revive' ? `Levanta o primeiro caído do banco com ${item.share! * 100}% do HP`
                      : `${item.share ? `Cura ${item.share * 100}% do HP` : 'Tira o efeito'}${item.cures ? ` e protege por ${item.guard} s` : ''}`}
                    onClick={(event) => { queuedItem.current = item.id; event.currentTarget.blur(); }} />
                );
              })}
            </div>
          )}
          {children}
    </div>
  );
}
