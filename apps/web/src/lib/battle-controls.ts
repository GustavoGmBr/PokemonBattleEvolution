// Os três esquemas de controle da batalha em tempo real. Puro: a tela só lê daqui o que cada tecla faz.
import { detour, type Walls } from '@pokesim-evolution/engine';

export type ControlSchemeId = 'classic' | 'mouse' | 'moba';

type Point = { x: number; y: number };

export type ControlScheme = {
  id: ControlSchemeId;
  label: string;
  description: string;
  /** tecla -> golpe (0 a 3) */ moveKeys: Readonly<Record<string, number>>;
  /** botão do mouse -> golpe (0 = esquerdo, 2 = direito) */ mouseMoves: Readonly<Record<number, number>>;
  /** o que aparece em cada botão de golpe */ moveLabels: readonly string[];
  /** teclas de andar; vazio quando se anda pelo mouse */ directions: Readonly<Record<string, readonly [number, number]>>;
  /** botão do mouse que manda andar até o ponto */ walkButton: number | null;
  stopKey: string | null;
  teamKeys: readonly string[];
  /** teclas que passam para o Pokémon anterior (-1) ou o próximo (1) */ cycleKeys: Readonly<Record<string, number>>;
  dodgeKeys: readonly string[];
  dodgeLabel: string;
  /** a esquiva vai para o ponteiro (e não para onde se anda) */ dodgeToMouse: boolean;
  ballKey: string;
  ballLabel: string;
  ultimateKey: string;
  ultimateLabel: string;
  /** a mira assistida vale neste esquema */ assist: boolean;
  /** linhas da lista de teclas: ação e tecla */ rows: readonly (readonly [string, string])[];
  help: string;
};

const walkKeys: ControlScheme['directions'] = {
  w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0],
};
const numbers = ['1', '2', '3', '4', '5', '6'];
/** Iguais nos três esquemas. */
const shared: readonly (readonly [string, string])[] = [
  ['Poção, remédio, reviver', 'Z, X, C'], ['Trocar de bola', 'G'], ['Mega / G-Max', 'V'], ['Auto battle', 'T'],
];

export const controlSchemes: readonly ControlScheme[] = [
  {
    id: 'classic', label: 'Atual (teclado)', description: 'WASD anda e 1 a 4 atacam, na direção do mouse.',
    moveKeys: { '1': 0, '2': 1, '3': 2, '4': 3, j: 0, k: 1, l: 2, i: 3 }, mouseMoves: {}, moveLabels: ['1', '2', '3', '4'],
    directions: walkKeys, walkButton: null, stopKey: null,
    teamKeys: ['5', '6', '7', '8', '9', '0'], cycleKeys: { q: -1, e: 1 },
    dodgeKeys: ['shift'], dodgeLabel: 'Shift', dodgeToMouse: false, ballKey: 'f', ballLabel: 'F', ultimateKey: 'r', ultimateLabel: 'R', assist: false,
    rows: [['Andar', 'WASD ou setas'], ['Mirar', 'Mouse'], ['Golpes 1 a 4', '1 a 4 (ou J, K, L, I)'], ['Ultimate (Z-move / G-Max)', 'R'], ['Esquivar', 'Shift'], ['Trocar de Pokémon', 'Q, E ou 5 a 0'], ['Lançar bola', 'F'], ...shared],
    help: 'WASD ou setas andam; os golpes vão na direção do mouse; 1 a 4 atacam. R solta a ultimate. Shift esquiva. Q e E (ou 5 a 0) trocam de Pokémon. V transforma.',
  },
  {
    id: 'mouse', label: 'Mouse ataca', description: 'WASD anda; os golpes principais saem nos botões do mouse.',
    moveKeys: { q: 2, e: 3 }, mouseMoves: { 0: 0, 2: 1 }, moveLabels: ['Clique esq.', 'Clique dir.', 'Q', 'E'],
    directions: walkKeys, walkButton: null, stopKey: null,
    teamKeys: numbers, cycleKeys: {},
    dodgeKeys: [' ', 'shift'], dodgeLabel: 'Espaço', dodgeToMouse: false, ballKey: 'f', ballLabel: 'F', ultimateKey: 'r', ultimateLabel: 'R', assist: true,
    rows: [['Andar', 'WASD ou setas'], ['Mirar', 'Mouse'], ['Golpes 1 e 2', 'Botão esquerdo e direito'], ['Golpes 3 e 4', 'Q e E'], ['Ultimate (Z-move / G-Max)', 'R'], ['Esquivar', 'Espaço ou Shift'], ['Trocar de Pokémon', '1 a 6'], ['Lançar bola', 'F'], ...shared],
    help: 'WASD ou setas andam. Botão esquerdo e direito do mouse usam os golpes 1 e 2; Q e E, os golpes 3 e 4; R, a ultimate. Espaço esquiva. 1 a 6 trocam de Pokémon. V transforma.',
  },
  {
    id: 'moba', label: 'MOBA', description: 'O botão direito anda e Q, W, E, R atacam, como no LoL.',
    moveKeys: { q: 0, w: 1, e: 2, r: 3 }, mouseMoves: {}, moveLabels: ['Q', 'W', 'E', 'R'],
    directions: {}, walkButton: 2, stopKey: 's',
    teamKeys: numbers, cycleKeys: {},
    dodgeKeys: ['f'], dodgeLabel: 'F', dodgeToMouse: true, ballKey: ' ', ballLabel: 'Espaço', ultimateKey: 'd', ultimateLabel: 'D', assist: true,
    rows: [['Andar', 'Botão direito (segurar segue o mouse)'], ['Parar', 'S'], ['Golpes 1 a 4', 'Q, W, E, R'], ['Ultimate (Z-move / G-Max)', 'D'], ['Dash (na direção do mouse)', 'F'], ['Trocar de Pokémon', '1 a 6'], ['Lançar bola', 'Espaço'], ...shared],
    help: 'Botão direito anda (segurar segue o mouse) e S para. Q, W, E, R atacam na direção do mouse e D solta a ultimate. F dá o dash para o mouse. 1 a 6 trocam de Pokémon. V transforma.',
  },
];

export const schemeOf = (id: ControlSchemeId) => controlSchemes.find((scheme) => scheme.id === id) ?? controlSchemes[0]!;

/** Folga em volta do inimigo em que o ponteiro "gruda" nele. */
export const ASSIST_REACH = 1.2;

/** O inimigo em que a mira assistida gruda: o mais perto do ponteiro, se estiver perto o bastante. */
export function assistTarget<T extends Point & { radius: number }>(pointer: readonly [number, number], bodies: readonly T[]): T | null {
  let best: T | null = null;
  let least = Infinity;
  for (const body of bodies) {
    const gap = Math.hypot(body.x - pointer[0], body.y - pointer[1]) - body.radius;
    if (gap <= ASSIST_REACH && gap < least) { best = body; least = gap; }
  }
  return best;
}

/** Perto assim do ponto clicado já é chegar. */
const ARRIVED = 0.15;

/** Para onde andar até o ponto clicado, contornando obstáculos; `null` quando chegou. */
export function walkToward(walls: Walls | null, from: Point, to: Point): readonly [number, number] | null {
  const x = to.x - from.x;
  const y = to.y - from.y;
  const gap = Math.hypot(x, y);
  if (gap <= ARRIVED) return null;
  return detour(walls, from, to) ?? [x / gap, y / gap];
}
