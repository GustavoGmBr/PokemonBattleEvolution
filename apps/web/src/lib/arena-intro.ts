// Entrada na batalha: o treinador brilha, vira luz e a luz toma a forma do primeiro Pokémon da equipe.
type Context = CanvasRenderingContext2D;

export const INTRO_TIME = 2.4;

/** Folha do treinador: 4×4, como as de Pokémon; a linha 2 olha para a direita. */
const TRAINER_ROW = 2;
/** Largura do desenho do treinador, em tiles, como no mapa (o quadro é 2:3). */
const TRAINER_WIDTH = 1.5;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** Quanto do trecho [from, to] já passou. */
const part = (time: number, from: number, to: number) => clamp((time - from) / (to - from));

export type Morph = {
  time: number;
  /** pés de quem se transforma, em tiles */
  x: number; y: number;
  trainer: HTMLImageElement | null;
  /** desenha o Pokémon parado nesse lugar; `filter` pinta a silhueta */
  pokemon: (filter: string, scale: number, alpha: number) => void;
  caption: string;
};

export function drawTransform(g: Context, tile: number, width: number, height: number, morph: Morph) {
  const { time, x, y, trainer } = morph;
  const cx = x * tile;
  const cy = (y - 0.9) * tile;
  const glow = part(time, 0.35, 1) * (1 - part(time, 1.9, 2.3));

  // Escurece em volta para a luz aparecer.
  g.fillStyle = `rgba(8, 12, 24, ${0.45 * part(time, 0.1, 0.5) * (1 - part(time, 1.9, INTRO_TIME))})`;
  g.fillRect(0, 0, width, height);

  if (glow > 0) {
    const gradient = g.createRadialGradient(cx, cy, 0, cx, cy, tile * 3);
    gradient.addColorStop(0, `rgba(255, 255, 255, ${0.9 * glow})`);
    gradient.addColorStop(0.35, `rgba(125, 211, 252, ${0.55 * glow})`);
    gradient.addColorStop(1, 'rgba(125, 211, 252, 0)');
    g.fillStyle = gradient;
    g.fillRect(cx - tile * 3, cy - tile * 3, tile * 6, tile * 6);
  }

  // O treinador clareia até virar silhueta e se recolhe.
  const leaving = part(time, 0.9, 1.25);
  if (trainer?.complete && trainer.naturalWidth && leaving < 1) {
    const frameWidth = trainer.naturalWidth / 4;
    const frameHeight = trainer.naturalHeight / 4;
    const wide = TRAINER_WIDTH * tile * (1 - leaving * 0.75);
    const tall = wide * frameHeight / frameWidth;
    const bright = part(time, 0.4, 0.9);
    g.save();
    g.globalAlpha = 1 - leaving * 0.6;
    if (bright > 0) g.filter = `brightness(${1 + bright * 9}) saturate(${1 - bright})`;
    g.drawImage(trainer, 0, TRAINER_ROW * frameHeight, frameWidth, frameHeight, cx - wide / 2, y * tile - tall * 0.92 - leaving * tile * 0.6, wide, tall);
    g.restore();
  }

  // Anéis e faíscas girando em volta.
  const swirl = part(time, 0.5, 1.9);
  if (swirl > 0 && swirl < 1) {
    for (let i = 0; i < 18; i += 1) {
      const angle = i * 1.4 + time * 7;
      const radius = tile * (2.2 - swirl * 1.6 + (i % 3) * 0.25);
      g.fillStyle = i % 2 ? '#ffffff' : '#7dd3fc';
      g.beginPath();
      g.arc(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius * 0.65, tile * 0.1 * (1 - swirl * 0.5), 0, Math.PI * 2);
      g.fill();
    }
  }

  // A silhueta cresce e depois ganha cor.
  const growing = part(time, 1.1, 1.6);
  if (growing > 0) {
    const color = part(time, 1.6, 2.1);
    const filter = color < 1 ? `brightness(${1 + (1 - color) * 9}) saturate(${color})` : 'none';
    morph.pokemon(filter, 0.35 + growing * 0.65 + Math.sin(color * Math.PI) * 0.12, 1);
  }

  const burst = part(time, 1.6, 2.2);
  if (burst > 0 && burst < 1) {
    g.strokeStyle = `rgba(255, 255, 255, ${1 - burst})`;
    g.lineWidth = tile * 0.2 * (1 - burst);
    g.beginPath();
    g.ellipse(cx, y * tile, tile * (0.5 + burst * 3.5), tile * (0.25 + burst * 1.6), 0, 0, Math.PI * 2);
    g.stroke();
  }

  if (time > 1.5) {
    g.font = `700 ${tile * 0.75}px "Manrope Variable", sans-serif`;
    g.textAlign = 'center';
    g.lineWidth = tile * 0.14;
    g.strokeStyle = '#1b2330';
    g.strokeText(morph.caption, width / 2, height - tile * 1.4);
    g.fillStyle = '#fff';
    g.fillText(morph.caption, width / 2, height - tile * 1.4);
  }
}
