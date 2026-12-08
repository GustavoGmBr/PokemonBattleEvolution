// Níveis dos líderes e o teto do jogador.
// Kanto vai até o nível 100 (os níveis do catálogo). As regiões seguintes continuam a subida, de 101 até 200
// no último Campeão. No Novo Jogo+ não há limite.
import challenges from '@pokesim-evolution/data/challenges';

/** Teto técnico do "sem limite" do Novo Jogo+: acima disso a experiência deixaria de ser um número inteiro seguro. */
export const LEVEL_LIMIT = 100_000;
/** Nível do último Campeão de Kanto e do último Campeão do jogo. */
export const KANTO_TOP = 100;
export const REGION_TOP = 200;

const circuits = challenges.regions.flatMap((region) => region.circuits);
const lineup = (circuit: (typeof circuits)[number]) => [...circuit.gyms, ...circuit.elite, circuit.champion];

const later = circuits.slice(1).flatMap(lineup);
const levels = new Map<string, number>([
  ...lineup(circuits[0]!).map((entry) => [entry.slug, entry.level] as const),
  ...later.map((entry, index) => [entry.slug, KANTO_TOP + Math.round(((index + 1) * (REGION_TOP - KANTO_TOP)) / later.length)] as const),
]);

/** Nível dos Pokémon deste líder, membro da Elite ou Campeão. */
export const leaderLevel = (slug: string) => levels.get(slug)!;

/**
 * Nível do próximo adversário da campanha: é o teto do jogador. Os ginásios podem ser vencidos em qualquer ordem,
 * então vale quantos já caíram. Em Kanto, as insígnias do cartão também contam.
 */
export function nextLeaderLevel(defeated: readonly string[], badges = 0) {
  const done = new Set(defeated);
  for (const [index, circuit] of circuits.entries()) {
    if (done.has(circuit.champion.slug)) continue;
    const count = (entries: readonly { slug: string }[]) => entries.filter(({ slug }) => done.has(slug)).length;
    const gyms = Math.max(count(circuit.gyms), index === 0 ? Math.min(badges, circuit.gyms.length) : 0);
    const next = circuit.gyms[gyms] ?? circuit.elite[count(circuit.elite)] ?? circuit.champion;
    return leaderLevel(next.slug);
  }
  return REGION_TOP;
}
