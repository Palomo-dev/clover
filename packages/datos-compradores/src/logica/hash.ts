/**
 * Hash SHA-256 del boleto (norma de Coljuegos, plan A-09). Lógica pura, sin `crypto` (sirve igual en la
 * web, en la app móvil y en Node): el repositorio de ejemplo lo usa para simular el hash que la API calcula.
 *
 * El contenido es un JSON canónico (claves ordenadas, UTF-8) con los datos del boleto que pide la norma.
 */
import type { Boleto, Rifa } from '../tipos';

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
  0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
  0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
  0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
]);

const rotar = (x: number, n: number) => (x >>> n) | (x << (32 - n));

/** Bytes UTF-8 de un texto (sin depender de `TextEncoder`). */
function utf8(texto: string): number[] {
  const bytes: number[] = [];
  for (const caracter of texto) {
    const c = caracter.codePointAt(0) ?? 0;
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return bytes;
}

/** SHA-256 de un texto (UTF-8), en hexadecimal de 64 caracteres. */
export function sha256Hex(texto: string): string {
  return bytesAHex(sha256Bytes(utf8(texto)));
}

/** Bytes → hexadecimal en minúsculas. */
export function bytesAHex(bytes: ArrayLike<number>): string {
  let salida = '';
  for (let i = 0; i < bytes.length; i++) salida += (bytes[i] ?? 0).toString(16).padStart(2, '0');
  return salida;
}

/** Hexadecimal (con o sin «0x», par de caracteres) → bytes. `null` si no es hexadecimal válido. */
export function hexABytes(hex: string): Uint8Array | null {
  const limpio = hex.trim().replace(/^0x/i, '');
  if (limpio.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(limpio)) return null;
  const bytes = new Uint8Array(limpio.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(limpio.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

/** SHA-256 de unos bytes (el árbol de Merkle del sello trabaja con bytes, no con texto). */
export function sha256Bytes(bytes: ArrayLike<number>): Uint8Array {
  const datos = Array.from({ length: bytes.length }, (_, i) => (bytes[i] ?? 0) & 255);
  const bits = datos.length * 8;
  datos.push(0x80);
  while (datos.length % 64 !== 56) datos.push(0);
  const alto = Math.floor(bits / 2 ** 32);
  for (const parte of [alto, bits >>> 0]) datos.push((parte >>> 24) & 255, (parte >>> 16) & 255, (parte >>> 8) & 255, parte & 255);

  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let i = 0; i < datos.length; i += 64) {
    for (let t = 0; t < 16; t++) {
      const j = i + t * 4;
      w[t] = ((datos[j] ?? 0) << 24) | ((datos[j + 1] ?? 0) << 16) | ((datos[j + 2] ?? 0) << 8) | (datos[j + 3] ?? 0);
    }
    for (let t = 16; t < 64; t++) {
      const a = w[t - 15] ?? 0;
      const b = w[t - 2] ?? 0;
      const s0 = rotar(a, 7) ^ rotar(a, 18) ^ (a >>> 3);
      const s1 = rotar(b, 17) ^ rotar(b, 19) ^ (b >>> 10);
      w[t] = ((w[t - 16] ?? 0) + s0 + (w[t - 7] ?? 0) + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = [h[0] ?? 0, h[1] ?? 0, h[2] ?? 0, h[3] ?? 0, h[4] ?? 0, h[5] ?? 0, h[6] ?? 0, h[7] ?? 0];
    for (let t = 0; t < 64; t++) {
      const S1 = rotar(e, 6) ^ rotar(e, 11) ^ rotar(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + (K[t] ?? 0) + (w[t] ?? 0)) >>> 0;
      const S0 = rotar(a, 2) ^ rotar(a, 13) ^ rotar(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    const suma = [a, b, c, d, e, f, g, hh];
    for (let k = 0; k < 8; k++) h[k] = ((h[k] ?? 0) + (suma[k] ?? 0)) >>> 0;
  }
  const salida = new Uint8Array(32);
  for (let k = 0; k < 8; k++) {
    const x = h[k] ?? 0;
    salida[k * 4] = (x >>> 24) & 255;
    salida[k * 4 + 1] = (x >>> 16) & 255;
    salida[k * 4 + 2] = (x >>> 8) & 255;
    salida[k * 4 + 3] = x & 255;
  }
  return salida;
}

/** JSON canónico: claves ordenadas en todos los niveles, sin espacios. */
export function jsonCanonico(valor: unknown): string {
  if (valor === null || typeof valor !== 'object') return JSON.stringify(valor ?? null);
  if (Array.isArray(valor)) return `[${valor.map(jsonCanonico).join(',')}]`;
  const objeto = valor as Record<string, unknown>;
  const claves = Object.keys(objeto)
    .filter((k) => objeto[k] !== undefined)
    .sort();
  return `{${claves.map((k) => `${JSON.stringify(k)}:${jsonCanonico(objeto[k])}`).join(',')}}`;
}

/** Contenido del hash de un boleto (A-09): rifa, número, titular, fecha de venta, valor y sorteo. */
export function contenidoHashBoleto(
  boleto: Pick<Boleto, 'rifaId' | 'numero' | 'titular' | 'compradoEn' | 'valor'>,
  rifa?: Pick<Rifa, 'loteria' | 'fechaSorteo'> & { autorizacion?: string },
): Record<string, unknown> {
  return {
    version: 1,
    rifa: boleto.rifaId,
    numero: boleto.numero,
    titular: boleto.titular,
    vendido_en: boleto.compradoEn,
    valor: boleto.valor,
    ...(rifa ? { sorteo: { loteria: rifa.loteria, fecha: rifa.fechaSorteo }, acto: rifa.autorizacion ?? null } : {}),
  };
}

/** SHA-256 del boleto (determinista: los mismos datos dan siempre el mismo hash). */
export function hashBoleto(
  boleto: Pick<Boleto, 'rifaId' | 'numero' | 'titular' | 'compradoEn' | 'valor'>,
  rifa?: Pick<Rifa, 'loteria' | 'fechaSorteo'> & { autorizacion?: string },
): string {
  return sha256Hex(jsonCanonico(contenidoHashBoleto(boleto, rifa)));
}
