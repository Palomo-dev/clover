/** El en vivo en inglés y portugués: la página se traduce entera y lo que escribe la gente queda igual. */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { frasesEn } from '@clover/datos-compradores/frases';
import { ProveedorIdioma } from '@clover/ui-web';
import { EN } from '@/idiomas/en';
import { PT } from '@/idiomas/pt';
import { traducida } from '@/idiomas';
import { ListaComentarios } from './comentarios';

const CATALOGOS = { en: { ...frasesEn('en'), ...EN }, pt: { ...frasesEn('pt'), ...PT } };
const FIJO = '\u00A0';
afterEach(cleanup);

const enIdioma = (idioma: 'en' | 'pt', texto: string) => {
  render(
    <ProveedorIdioma idioma={idioma} catalogos={CATALOGOS} pagina>
      <p data-testid="t">{texto}</p>
    </ProveedorIdioma>,
  );
  const salio = screen.getByTestId('t').textContent?.replace(/\u00A0/g, ' ');
  cleanup();
  return salio;
};

describe('en vivo traducido', () => {
  it('la ruta cuenta como traducida', () => expect(traducida('/rifas/RF-00142/en-vivo')).toBe(true));
  it.each([
    [`Sale en vivo el sábado a las 7:00${FIJO}p.${FIJO}m.`, 'Live on Saturday at 7:00 PM', 'Ao vivo · sábado às 7:00 PM'],
    ['Verificada por Clover · +18 · Juega con responsabilidad', 'Verified by Clover · 18+ · Play responsibly', 'Verificada pela Clover · +18 · Jogue com responsabilidade'],
    ['2 de enero · 38 minutos', 'January 2 · 38 minutes', '2 de janeiro · 38 minutos'],
    ['Reconectando…', 'Reconnecting…', 'Reconectando…'],
    ['360 disponibles', '360 available', '360 disponíveis'],
  ])('%s', (es, en, pt) => {
    expect(enIdioma('en', es)).toBe(en);
    expect(enIdioma('pt', es)).toBe(pt);
  });
  it('un comentario no se traduce; la insignia sí', () => {
    render(
      <ProveedorIdioma idioma="en" catalogos={CATALOGOS} pagina>
        <ListaComentarios comentarios={[{ clave: '1', id: '1', autor: 'rifador', alias: 'Comentarios', texto: 'Me gusta', en: '2027-01-09T19:00:00-05:00' }]} />
      </ProveedorIdioma>,
    );
    expect(screen.getByText('Me gusta')).toBeTruthy();
    expect(screen.getByText('Comentarios')).toBeTruthy();
    expect(screen.getByText('Host')).toBeTruthy();
  });
});
