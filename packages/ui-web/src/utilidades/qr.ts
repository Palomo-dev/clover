/* eslint-disable @typescript-eslint/no-non-null-assertion -- cada índice lo acota el propio tamaño del código */
/** Código QR de verdad (modo bytes, corrección M, versiones 1 a 6: hasta 106 bytes). Para enlaces cortos de Clover. */

/** Por versión: bytes de corrección por bloque, bloques y bytes de datos por bloque. */
const BLOQUES = [[10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27]] as const;

const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = x & 128 ? ((x << 1) ^ 285) & 255 : x << 1;
}
const por = (a: number, b: number) => (a && b ? EXP[(LOG[a]! + LOG[b]!) % 255]! : 0);

function correccion(datos: number[], n: number): number[] {
  let g = [1];
  for (let i = 0; i < n; i++) g = [...g, 0].map((c, j) => c ^ (j ? por(g[j - 1]!, EXP[i]!) : 0));
  const r = [...datos, ...Array<number>(n).fill(0)];
  for (let i = 0; i < datos.length; i++) {
    const f = r[i]!;
    if (f) g.forEach((c, j) => (r[i + j] = r[i + j]! ^ por(c, f)));
  }
  return r.slice(datos.length);
}

const MASCARAS: readonly ((y: number, x: number) => boolean)[] = [
  (y, x) => (y + x) % 2 === 0,
  (y) => y % 2 === 0,
  (_, x) => x % 3 === 0,
  (y, x) => (y + x) % 3 === 0,
  (y, x) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (y, x) => ((y * x) % 2) + ((y * x) % 3) === 0,
  (y, x) => (((y * x) % 2) + ((y * x) % 3)) % 2 === 0,
  (y, x) => (((y + x) % 2) + ((y * x) % 3)) % 2 === 0,
];

/** Qué tan difícil es de leer: rachas, cuadros, falsos marcadores y desequilibrio. */
function castigo(m: boolean[][]): number {
  const n = m.length;
  let p = 0;
  let oscuros = 0;
  for (const giro of [false, true]) {
    for (let a = 0; a < n; a++) {
      const linea = Array.from({ length: n }, (_, b) => ((giro ? m[b]![a] : m[a]![b]) ? '1' : '0')).join('');
      for (const racha of linea.match(/0{5,}|1{5,}/g) ?? []) p += racha.length - 2;
      for (let b = 0; b + 11 <= n; b++) if (linea.startsWith('10111010000', b) || linea.startsWith('00001011101', b)) p += 40;
      if (!giro) oscuros += linea.split('1').length - 1;
    }
  }
  for (let y = 0; y + 1 < n; y++) for (let x = 0; x + 1 < n; x++) if (m[y]![x] === m[y]![x + 1] && m[y]![x] === m[y + 1]![x] && m[y]![x] === m[y + 1]![x + 1]) p += 3;
  return p + Math.floor(Math.abs((oscuros * 100) / (n * n) - 50) / 5) * 10;
}

/** Los módulos del QR, fila por fila (`true` = oscuro). Lanza si el texto no cabe. */
export function crearQr(texto: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(texto)];
  const v = BLOQUES.findIndex(([, b, d]) => b * d >= bytes.length + 2);
  if (v < 0) throw new RangeError('El texto no cabe en el código QR.');
  const [ec, bloques, porBloque] = BLOQUES[v]!;
  const total = bloques * porBloque;
  let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join('') + '0000';
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
  const datos = (bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)).slice(0, total);
  for (let i = 0; datos.length < total; i++) datos.push(i % 2 ? 17 : 236);
  const d = Array.from({ length: bloques }, (_, i) => datos.slice(i * porBloque, (i + 1) * porBloque));
  const e = d.map((x) => correccion(x, ec));
  const salida: number[] = [];
  for (let i = 0; i < porBloque; i++) d.forEach((x) => salida.push(x[i]!));
  for (let i = 0; i < ec; i++) e.forEach((x) => salida.push(x[i]!));

  const n = 21 + v * 4;
  const m: (boolean | null)[][] = Array.from({ length: n }, () => Array<boolean | null>(n).fill(null));
  const poner = (y: number, x: number, o: boolean) => {
    if (y >= 0 && x >= 0 && y < n && x < n) m[y]![x] = o;
  };
  for (const [cy, cx] of [[3, 3], [3, n - 4], [n - 4, 3]] as const) {
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) poner(cy + y, cx + x, ![2, 4].includes(Math.max(Math.abs(y), Math.abs(x))));
  }
  if (v) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) poner(n - 7 + y, n - 7 + x, Math.max(Math.abs(y), Math.abs(x)) !== 1);
  for (let i = 8; i < n - 8; i++) m[6]![i] = m[i]![6] = i % 2 === 0;
  const formato = (mascara: number, destino: (boolean | null)[][]) => {
    let r = mascara << 10;
    for (let i = 14; i >= 10; i--) if (r & (1 << i)) r ^= 1335 << (i - 10);
    const f = ((mascara << 10) | r) ^ 21522;
    for (let i = 0; i < 15; i++) {
      const o = Boolean(f & (1 << i));
      destino[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i]![8] = o;
      destino[8]![i < 8 ? n - 1 - i : i === 8 ? 7 : 14 - i] = o;
    }
    destino[n - 8]![8] = true;
  };
  formato(0, m);

  const secuencia = salida.map((b) => b.toString(2).padStart(8, '0')).join('');
  const libres: [number, number][] = [];
  for (let col = n - 1, sube = true; col > 0; col -= 2, sube = !sube) {
    if (col === 6) col--;
    for (let k = 0; k < n; k++) for (const x of [col, col - 1]) if (m[sube ? n - 1 - k : k]![x] === null) libres.push([sube ? n - 1 - k : k, x]);
  }
  const candidatos = MASCARAS.map((mascara, i) => {
    const c = m.map((f) => [...f]);
    libres.forEach(([y, x], k) => (c[y]![x] = (secuencia[k] === '1') !== mascara(y, x)));
    formato(i, c);
    return c as boolean[][];
  });
  return candidatos.reduce((mejor, c) => (castigo(c) < castigo(mejor) ? c : mejor));
}
