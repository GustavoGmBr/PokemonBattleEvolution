import drawnSheets from './drawn-form-sheets.json';
import hdSheets from './hd-form-sheets.json';

const hd = new Set<string>(hdSheets);
const drawn = new Set<string>(drawnSheets);

/**
 * Pasta de onde vem a folha. Viajam dentro do pacote do jogo as folhas desenhadas (public/overworld, listadas em
 * drawn-form-sheets.json) e as provisórias das formas que ainda não têm desenho (public/formas, listadas em
 * hd-form-sheets.json e geradas por scripts/gerar-formas.py). Todo o resto continua em recursos/.
 */
export function sheetPath(sprite: string, shiny: boolean) {
  const folder = drawn.has(sprite) ? 'overworld' : hd.has(sprite) ? 'formas' : 'recursos';
  return `${folder}/${shiny ? 'Shinys' : 'Pokemons'}/${encodeURIComponent(sprite)}.png`;
}
