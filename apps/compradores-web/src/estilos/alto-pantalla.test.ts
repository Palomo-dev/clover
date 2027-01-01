/** En iPhone, `100vh` cuenta también lo que tapa la barra de Safari: bajo las bandejas queda una franja vacía. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('ninguna hoja mide el alto de la pantalla con 100vh', () => {
  const carpeta = join(process.cwd(), 'src/estilos');
  const malas = readdirSync(carpeta)
    .filter((a) => a.endsWith('.css'))
    .filter((a) => /\b100vh\b/.test(readFileSync(join(carpeta, a), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));
  expect(malas).toEqual([]);
});
