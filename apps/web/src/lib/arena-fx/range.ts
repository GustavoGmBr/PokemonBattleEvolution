// Prévia do alcance: o desenho segue as mesmas medidas que o motor usa para acertar.
import { aimOf, coveredFoes, type Arena, type Fighter, type MoveShape } from '@pokesim-evolution/engine';

const TAU = Math.PI * 2;

export function drawFootprint(g: CanvasRenderingContext2D, tile: number, player: Fighter, shape: MoveShape,
  [fx, fy]: readonly [number, number], color: string, progress = 0) {
  const angle = Math.atan2(fy, fx);
  const paint = (path: () => void, fill = 0.22) => {
    g.beginPath();
    path();
    g.globalAlpha = fill * (0.7 + progress * 0.8);
    g.fill();
    g.globalAlpha = 0.9;
    g.stroke();
  };
  const circle = (x: number, y: number, radius: number) => g.arc(x * tile, y * tile, radius * tile, 0, TAU);
  /** faixa reta à frente do jogador */
  const lane = (length: number, half: number) => {
    const point = (ahead: number, aside: number) => [(player.x + fx * ahead - fy * aside) * tile, (player.y + fy * ahead + fx * aside) * tile] as const;
    g.moveTo(...point(0, -half));
    g.lineTo(...point(length, -half));
    g.lineTo(...point(length, half));
    g.lineTo(...point(0, half));
    g.closePath();
  };

  g.save();
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineWidth = tile * 0.07;
  if (shape.kind === 'melee') paint(() => lane(shape.range, 0.4));
  else if (shape.kind === 'dash') paint(() => lane(shape.distance, player.radius));
  else if (shape.kind === 'projectile') {
    paint(() => lane(shape.range, 0.25));
    if (shape.splash) {
      g.setLineDash([tile * 0.25, tile * 0.18]);
      paint(() => circle(player.x + fx * shape.range, player.y + fy * shape.range, shape.splash!), 0.14);
    }
  } else if (shape.kind === 'cone') {
    const half = (shape.angle * Math.PI) / 360;
    paint(() => {
      g.moveTo(player.x * tile, player.y * tile);
      g.arc(player.x * tile, player.y * tile, shape.range * tile, angle - half, angle + half);
      g.closePath();
    });
  } else if (shape.kind === 'area') paint(() => circle(player.x, player.y, shape.radius));
  else paint(() => circle(player.x, player.y, player.radius + 0.3));

  g.restore();
}

export function drawRange(g: CanvasRenderingContext2D, tile: number, arena: Arena, slot: number, offset = 0) {
  const move = arena.moves[slot]!;
  const covered = coveredFoes(arena, slot);
  const color = covered.length ? '#ffd23f' : '#ffffff';
  const progress = arena.casting && move.windup > 0 ? Math.max(0, Math.min(1, 1 - (arena.casting.left - offset) / move.windup)) : 0;
  drawFootprint(g, tile, arena.player, move.shape, aimOf(arena, slot), color, progress);
  g.save();
  g.strokeStyle = color;
  g.lineWidth = tile * 0.07;
  if (covered.length) {
    g.setLineDash([]);
    g.globalAlpha = 1;
    for (const { body } of covered) {
      g.beginPath();
      g.arc(body.x * tile, body.y * tile, (body.radius + 0.15) * tile, 0, TAU);
      g.stroke();
    }
  }
  g.restore();
}
