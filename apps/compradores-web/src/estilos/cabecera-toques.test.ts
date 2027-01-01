/** Con la página ya abajo, la cabecera del celular sigue recibiendo los toques: atrás, ingresar y la campana. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

it('la cabecera del celular no se apaga cuando la barra de escritorio se recoge', () => {
  const estilo = document.createElement('style');
  const css = readFileSync(join(process.cwd(), 'src/estilos/marco.css'), 'utf8');
  estilo.textContent = (css.match(/^\.cw-cabeza-fija[^{]*\{[^}]*\}/gm) ?? []).join('\n');
  document.head.append(estilo);
  document.body.innerHTML =
    '<div class="cw-cabeza-fija"><header class="cw-sup is-bajo"></header><header class="cw-cabecera"><button type="button">Atrás</button></header></div>';
  // El hueco a los lados de la píldora deja pasar el clic a la página; lo que hay dentro, no.
  expect(getComputedStyle(document.querySelector('.cw-cabeza-fija')!).pointerEvents).toBe('none');
  expect(getComputedStyle(document.querySelector('.is-bajo')!).pointerEvents).toBe('auto');
  expect(getComputedStyle(document.querySelector('button')!).pointerEvents).toBe('auto');
});
