// Contas do desenho em PixiJS, sem nada do Pixi: transformação, curvas viradas em pontos e tracejado.

/** [a, b, c, d, tx, ty], como no canvas 2D. */
export type Matrix = readonly [number, number, number, number, number, number];
export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export const multiply = ([a, b, c, d, tx, ty]: Matrix, [e, f, g, h, ux, uy]: Matrix): Matrix =>
  [a * e + c * f, b * e + d * f, a * g + c * h, b * g + d * h, a * ux + c * uy + tx, b * ux + d * uy + ty];

/** Quanto a matriz amplia (para a espessura das linhas). */
export const scaleOfMatrix = ([a, b, c, d]: Matrix) => Math.sqrt(Math.abs(a * d - b * c));

const TAU = Math.PI * 2;

/** Ângulo varrido por um arco, como o canvas calcula. */
export function sweep(start: number, end: number, counter = false): number {
  const raw = counter ? start - end : end - start;
  const turned = raw >= TAU ? TAU : ((raw % TAU) + TAU) % TAU;
  return counter ? -turned : turned;
}

/** Lados necessários para um arco de raio `radius` (em pixels) parecer redondo. */
export const arcSteps = (radius: number, angle: number) =>
  Math.max(2, Math.ceil((Math.abs(angle) / TAU) * Math.min(64, Math.max(10, radius * 0.9))));

/** Pedaços visíveis de uma linha tracejada. `points` é [x0, y0, x1, y1, …]. */
export function dashes(points: readonly number[], pattern: readonly number[]): number[][] {
  const out: number[][] = [];
  if (points.length < 4 || !pattern.some((part) => part > 0)) return [points.slice()];
  let index = 0;
  let left = pattern[0]!;
  let piece: number[] = [points[0]!, points[1]!];
  for (let i = 2; i < points.length; i += 2) {
    let x = points[i - 2]!;
    let y = points[i - 1]!;
    const endX = points[i]!;
    const endY = points[i + 1]!;
    let rest = Math.hypot(endX - x, endY - y);
    while (rest > left) {
      const share = left / rest;
      x += (endX - x) * share;
      y += (endY - y) * share;
      rest -= left;
      if (index % 2 === 0) { piece.push(x, y); out.push(piece); }
      index += 1;
      left = Math.max(0.5, pattern[index % pattern.length]!);
      piece = [x, y];
    }
    left -= rest;
    if (index % 2 === 0) piece.push(endX, endY);
  }
  if (index % 2 === 0 && piece.length >= 4) out.push(piece);
  return out;
}
