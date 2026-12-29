import { expect, it } from 'vitest';
import { crearQr } from './qr';

/** Por versión: bytes de corrección, bloques y bytes de datos de cada bloque (nivel M). */
const BLOQUES: [number, number, number][] = [
  [10, 1, 16],
  [16, 1, 28],
  [26, 1, 44],
  [18, 2, 32],
  [24, 2, 43],
  [16, 4, 27],
];

const MASCARAS: ((y: number, x: number) => number)[] = [
  (y, x) => (y + x) % 2,
  (y) => y % 2,
  (_, x) => x % 3,
  (y, x) => (y + x) % 3,
  (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2,
  (y, x) => ((y * x) % 2) + ((y * x) % 3),
  (y, x) => (((y * x) % 2) + ((y * x) % 3)) % 2,
  (y, x) => (((y + x) % 2) + ((y * x) % 3)) % 2,
];

/** Lector mínimo: quita la máscara, desentrelaza, comprueba la corrección (síndromes en cero) y lee los bytes. */
function leer(m: boolean[][]): string {
  const n = m.length;
  const v = (n - 17) / 4;
  const en = (y: number, x: number) => Number(m[y]![x]!);

  // Las dos copias del formato dicen lo mismo: nivel M y la máscara.
  let f = 0;
  for (let i = 0; i < 8; i++) f |= en(8, n - 1 - i) << i;
  for (let i = 8; i < 15; i++) f |= en(n - 15 + i, 8) << i;
  let g = 0;
  for (let i = 0; i < 6; i++) g |= en(i, 8) << i;
  g |= (en(7, 8) << 6) | (en(8, 8) << 7) | (en(8, 7) << 8);
  for (let i = 9; i < 15; i++) g |= en(8, 14 - i) << i;
  expect(g).toBe(f);
  f ^= 21522;
  expect(f >> 13).toBe(0);
  const mascara = MASCARAS[(f >> 10) & 7]!;

  const fija = (y: number, x: number) =>
    (y < 9 && x < 9) || (y < 9 && x >= n - 8) || (y >= n - 8 && x < 9) || y === 6 || x === 6 || (v > 1 && Math.abs(y - (n - 7)) <= 2 && Math.abs(x - (n - 7)) <= 2);
  let s = '';
  let sube = true;
  for (let c = n - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let i = 0; i < n; i++) {
      const y = sube ? n - 1 - i : i;
      for (const x of [c, c - 1]) if (!fija(y, x)) s += Number(Boolean(en(y, x)) !== (mascara(y, x) === 0));
    }
    sube = !sube;
  }

  const bytes = s.match(/.{8}/g)!.map((b) => parseInt(b, 2));
  const [correccion, bloques, datos] = BLOQUES[v - 1]!;
  const partes = Array.from({ length: bloques }, (_, i) => [
    ...Array.from({ length: datos }, (_, j) => bytes[j * bloques + i]!),
    ...Array.from({ length: correccion }, (_, j) => bytes[bloques * datos + j * bloques + i]!),
  ]);
  const exp: number[] = [];
  const log: number[] = [];
  for (let i = 0, x = 1; i < 255; i++) {
    exp[i] = x;
    log[x] = i;
    x = x & 128 ? ((x << 1) ^ 285) & 255 : x << 1;
  }
  for (const p of partes) for (let i = 0; i < correccion; i++) expect(p.reduce((a, c) => (a ? exp[(log[a]! + i) % 255]! : 0) ^ c, 0)).toBe(0);

  const bits = partes.flatMap((p) => p.slice(0, datos)).map((x) => x.toString(2).padStart(8, '0')).join('');
  expect(bits.slice(0, 4)).toBe('0100');
  const largo = parseInt(bits.slice(4, 12), 2);
  return new TextDecoder().decode(new Uint8Array(Array.from({ length: largo }, (_, i) => parseInt(bits.slice(12 + i * 8, 20 + i * 8), 2))));
}

it.each(['a', 'https://clover.co/rc/00142', 'https://clover.co/rc/00142?x=ñandú', 'x'.repeat(60), 'y'.repeat(84), 'z'.repeat(106)])('se lee igual: %s', (texto) => {
  expect(leer(crearQr(texto))).toBe(texto);
});
