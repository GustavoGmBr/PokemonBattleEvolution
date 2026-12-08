// Câmera da arena: aproxima no impacto, segue a ultimate e nunca mostra além da borda do campo.
export type Aim = { zoom: number; x: number; y: number };

export function createCamera(width: number, height: number) {
  let zoom = 1;
  let x = width / 2;
  let y = height / 2;
  let punch = 0;
  let at: [number, number] = [x, y];
  const clamp = (value: number, size: number, scale: number) => Math.min(size - size / (2 * scale), Math.max(size / (2 * scale), value));
  return {
    /** Tranco de aproximação em direção ao ponto (em tiles). */
    punch(strength: number, px: number, py: number) {
      if (strength <= punch) return;
      punch = strength;
      at = [px, py];
    },
    /** `aim` manda na câmera (cena de ultimate); sem ele, o campo inteiro com os trancos. */
    update(dt: number, aim: Aim | null) {
      punch = Math.max(0, punch - dt * (0.15 + punch * 5));
      const target = aim ?? { zoom: 1 + punch, x: width / 2 + (at[0] - width / 2) * Math.min(1, punch * 8), y: height / 2 + (at[1] - height / 2) * Math.min(1, punch * 8) };
      const ease = 1 - Math.exp(-dt * (aim ? 9 : 16));
      zoom += (target.zoom - zoom) * ease;
      x += (target.x - x) * ease;
      y += (target.y - y) * ease;
    },
    /** Onde o mundo fica na tela: escala e canto, em tiles. */
    view() {
      const cx = clamp(x, width, zoom);
      const cy = clamp(y, height, zoom);
      return { zoom, left: width / 2 - cx * zoom, top: height / 2 - cy * zoom };
    },
    /** Do ponto na tela (em tiles de tela) para o ponto no campo. */
    toWorld(sx: number, sy: number): [number, number] {
      const { zoom: scale, left, top } = this.view();
      return [(sx - left) / scale, (sy - top) / scale];
    },
  };
}
