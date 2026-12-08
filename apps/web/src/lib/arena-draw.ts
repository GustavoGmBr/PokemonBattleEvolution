// Desenhos da arena que não são golpes: bolas, desmaiados, círculos dos chefes e o placar.
import {
  BALL_FLIGHT, BALL_SETTLE, BALL_SHAKE, ballTarget, type Arena,
} from '@pokesim-evolution/engine';
import { ballColumn, ballRows, ballSheet, ballSheetUrl } from './ball-fx';
import { palettes } from './battle-fx/glyphs';

type Context = CanvasRenderingContext2D;

let ballImage: HTMLImageElement | null = null;
function balls() {
  if (!ballImage) { ballImage = new Image(); ballImage.src = ballSheetUrl; }
  return ballImage;
}

const font = (g: Context, tile: number, size: number) => { g.font = `700 ${tile * size}px "Manrope Variable", sans-serif`; };

function outlined(g: Context, tile: number, text: string, x: number, y: number, color = '#fff') {
  g.textAlign = 'center';
  g.lineWidth = tile * 0.1;
  g.strokeStyle = '#1b2330';
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
}

/** A bola está engolindo ou já guardou este inimigo: ele não é desenhado. */
export function hidden(arena: Arena, index: number): boolean {
  const thrown = arena.ball;
  if (!thrown || thrown.foe !== arena.foes[index]) return false;
  return thrown.time > BALL_FLIGHT + BALL_SHAKE * 0.5 && (thrown.caught || thrown.time < thrown.total - BALL_SETTLE);
}

export function drawBall(g: Context, tile: number, arena: Arena) {
  const thrown = arena.ball;
  if (!thrown) return;
  const { foe, from, time, total, caught, ball } = thrown;
  let x = foe.body.x;
  let y = foe.body.y - 0.4;
  let row: number = ballRows.closed;
  let tilt = 0;
  const frame = (rows: readonly number[], share: number) => rows[Math.min(rows.length - 1, Math.max(0, Math.floor(share * rows.length)))]!;
  if (time < BALL_FLIGHT) {
    const q = time / BALL_FLIGHT;
    x = from[0] + (foe.body.x - from[0]) * q;
    y = from[1] - 0.8 + (foe.body.y - from[1] + 0.4) * q - Math.sin(q * Math.PI) * 2.5;
    row = ballRows.spin[Math.floor(time * 20) % ballRows.spin.length]!;
  } else if (time < BALL_FLIGHT + BALL_SHAKE) row = frame(ballRows.open, (time - BALL_FLIGHT) / BALL_SHAKE);
  else if (time < total - BALL_SETTLE) tilt = Math.sin(((time - BALL_FLIGHT) / BALL_SHAKE) * Math.PI * 2) * 0.45;
  else row = frame(caught ? ballRows.caught : ballRows.release, (time - total + BALL_SETTLE) / BALL_SETTLE);

  const image = balls();
  const size = tile * 3.4;
  g.save();
  g.translate(x * tile, y * tile);
  g.rotate(tilt);
  if (image.complete && image.naturalWidth) {
    const { cell } = ballSheet;
    g.drawImage(image, ballColumn(ball) * cell, row * cell, cell, cell, -size / 2, -size / 2, size, size);
  } else {
    // Sem a pasta recursos/, um círculo no lugar da bola.
    g.fillStyle = '#ef4444';
    g.beginPath();
    g.arc(0, 0, tile * 0.35, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** Sobre quem está desmaiado: tentativas que restam e qual a bola vai pegar. */
export function drawDowned(g: Context, tile: number, arena: Arena) {
  if (arena.mode !== 'wild') return;
  const aimed = ballTarget(arena);
  for (const foe of arena.foes) {
    if (foe.state !== 'down' || arena.ball?.foe === foe) continue;
    const { x, y, radius } = foe.body;
    if (foe === aimed && !arena.ball) {
      g.strokeStyle = '#ffd23f';
      g.lineWidth = tile * 0.09;
      g.setLineDash([tile * 0.3, tile * 0.18]);
      g.beginPath();
      g.arc(x * tile, y * tile, (radius + 0.5) * tile, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }
    font(g, tile, 0.6);
    outlined(g, tile, '●'.repeat(foe.attempts), x * tile, (y - 2) * tile);
  }
}

/** Círculos avisados: enchem até a hora de explodir. */
export function drawStrikes(g: Context, tile: number, arena: Arena) {
  for (const strike of arena.strikes) {
    const share = 1 - strike.left / strike.total;
    const color = palettes[strike.type as keyof typeof palettes]?.mid ?? '#ef4444';
    g.beginPath();
    g.arc(strike.x * tile, strike.y * tile, strike.radius * tile, 0, Math.PI * 2);
    g.globalAlpha = 0.18;
    g.fillStyle = '#ef4444';
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = '#ef4444';
    g.lineWidth = tile * 0.08;
    g.stroke();
    g.beginPath();
    g.arc(strike.x * tile, strike.y * tile, strike.radius * share * tile, 0, Math.PI * 2);
    g.globalAlpha = 0.45;
    g.fillStyle = color;
    g.fill();
    g.globalAlpha = 1;
  }
}

export type Blast = { x: number; y: number; radius: number; type: string; age: number };
export const BLAST_TIME = 0.35;

export function drawBlasts(g: Context, tile: number, blasts: readonly Blast[]) {
  for (const blast of blasts) {
    const q = blast.age / BLAST_TIME;
    const pal = palettes[blast.type as keyof typeof palettes] ?? palettes.normal;
    g.globalAlpha = 1 - q;
    g.fillStyle = pal.mid;
    for (let i = 0; i < 9; i += 1) {
      const angle = i * 2.4;
      const distance = blast.radius * (0.2 + q * 0.8) * (i % 3 ? 1 : 0.5);
      g.beginPath();
      g.arc((blast.x + Math.cos(angle) * distance) * tile, (blast.y + Math.sin(angle) * distance - q) * tile, tile * 0.35 * (1 - q * 0.5), 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
}

/** Nome da luta no alto, os Pokémon que o líder ainda tem e o resultado. */
export function drawBoard(g: Context, tile: number, width: number, height: number, arena: Arena, title: string, hint: string | null) {
  if (title) {
    const left = arena.mode === 'trainer' && arena.foes.length > 1
      ? ` ${arena.foes.map((foe) => (foe.state === 'gone' ? '○' : '●')).join('')}` : '';
    const phase = arena.boss && arena.boss.phase > 1 ? ` · Fase ${arena.boss.phase}` : '';
    font(g, tile, 0.7);
    outlined(g, tile, `${title}${left}${phase}`, width / 2, tile * 0.9);
  }
  if (!arena.outcome || hint === null) return;
  const caught = arena.foes.filter((foe) => foe.state === 'caught').length;
  const text = arena.outcome === 'win' ? 'Vitória!' : arena.outcome === 'loss' ? 'Sua equipe caiu'
    : caught ? `Fim do encontro: ${caught} capturado${caught > 1 ? 's' : ''}` : 'Fim do encontro';
  g.fillStyle = 'rgba(10, 14, 20, .55)';
  g.fillRect(0, height / 2 - tile * 1.8, width, tile * 3.6);
  font(g, tile, 1.4);
  outlined(g, tile, text, width / 2, height / 2, arena.outcome === 'loss' ? '#fca5a5' : '#ffd23f');
  font(g, tile, 0.6);
  outlined(g, tile, hint, width / 2, height / 2 + tile * 1.1);
}
