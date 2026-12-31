// Los títulos y las reglas que manda el servidor en la ficha: ninguno sale mitad en español y mitad traducido.
import { describe, expect, it } from 'vitest';
import { crearTraductor } from '@clover/ui-web';
import { EN } from './en';
import { PT } from './pt';

describe('ficha de la rifa en inglés y portugués', () => {
  const en = crearTraductor('en', EN);
  const pt = crearTraductor('pt', PT);
  it.each([
    ['Todos los premios', 'All the prizes', 'Todos os prêmios'],
    ['Ver en grande: Todos los premios', 'View larger: All the prizes', 'Ver em tamanho grande: Todos os prêmios'],
    ['Boletos no vendidos', 'Unsold tickets', 'Bilhetes não vendidos'],
    ['Un solo boleto gana los 3 premios. No se reparten entre varias personas.', 'A single ticket wins all 3 prizes. They aren’t split between several people.', 'Um único bilhete ganha os 3 prêmios. Eles não são divididos entre várias pessoas.'],
    ['3 premios', '3 prizes', '3 prêmios'],
  ])('%s', (es, ingles, portugues) => {
    expect([en(es), pt(es)]).toEqual([ingles, portugues]);
  });
});
