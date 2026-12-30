/**
 * Un QR de verdad: se escanea y abre el respaldo (`goclover.app/rc/…`), la comprobación de un boleto (`goclover.app/v/…`)
 * o la página para seguir en el celular. El `QrMarcador` de `@clover/ui-web` es solo un dibujo.
 *
 * Solo lo que hace falta: modo byte y máscara 0; corrección M en las versiones 2 y 3 (hasta 42 caracteres) y L en
 * la 5 (hasta 106), que es la más grande con un solo bloque.
 */
const CAPACIDAD: Record<number, { datos: number; correccion: number; formato: string }> = {
  2: { datos: 28, correccion: 16, formato: '101010000010010' },
  3: { datos: 44, correccion: 26, formato: '101010000010010' },
  5: { datos: 108, correccion: 26, formato: '111011111000100' },
};

/** Tablas del campo GF(256) con el polinomio 0x11d. */
const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
const por = (a: number, b: number) => (a && b ? (EXP[((LOG[a] ?? 0) + (LOG[b] ?? 0)) % 255] ?? 0) : 0);

function reedSolomon(datos: number[], grado: number): number[] {
  let generador = [1];
  for (let i = 0; i < grado; i++) {
    const nuevo = new Array<number>(generador.length + 1).fill(0);
    generador.forEach((c, j) => {
      nuevo[j] = (nuevo[j] ?? 0) ^ c;
      nuevo[j + 1] = (nuevo[j + 1] ?? 0) ^ por(c, EXP[i] ?? 0);
    });
    generador = nuevo;
  }
  const resto = [...datos, ...new Array<number>(grado).fill(0)];
  datos.forEach((_, i) => {
    const factor = resto[i] ?? 0;
    if (factor) generador.forEach((c, j) => (resto[i + j] = (resto[i + j] ?? 0) ^ por(c, factor)));
  });
  return resto.slice(datos.length);
}

/** Los módulos negros (`true`) del QR de un texto corto; `null` si no cabe. */
export function modulosQr(texto: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(texto)];
  const version = [2, 3, 5].find((v) => bytes.length + 2 <= (CAPACIDAD[v]?.datos ?? 0));
  const cabe = version && CAPACIDAD[version];
  if (!version || !cabe) return null;

  // Datos: modo byte (4 bits), longitud (8 bits), los bytes, cierre y relleno.
  const bits = [0, 1, 0, 0];
  const agregar = (b: number) => {
    for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1);
  };
  agregar(bytes.length);
  bytes.forEach(agregar);
  bits.push(0, 0, 0, 0);
  const datos: number[] = [];
  for (let i = 0; i < bits.length; i += 8) datos.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; datos.length < cabe.datos; i++) datos.push(i % 2 ? 0x11 : 0xec);

  const lado = 17 + 4 * version;
  const m: (boolean | null)[][] = Array.from({ length: lado }, () => new Array<boolean | null>(lado).fill(null));
  const poner = (f: number, c: number, v: boolean) => {
    const fila = m[f];
    if (fila && c >= 0 && c < lado) fila[c] = v;
  };
  const esquina = (f0: number, c0: number) => {
    for (let f = -1; f <= 7; f++)
      for (let c = -1; c <= 7; c++) {
        const d = Math.max(Math.abs(f - 3), Math.abs(c - 3));
        poner(f0 + f, c0 + c, d !== 2 && d !== 4);
      }
  };
  esquina(0, 0);
  esquina(0, lado - 7);
  esquina(lado - 7, 0);
  const a = lado - 7;
  for (let f = -2; f <= 2; f++) for (let c = -2; c <= 2; c++) poner(a + f, a + c, Math.max(Math.abs(f), Math.abs(c)) !== 1);
  for (let i = 8; i < lado - 8; i++) {
    poner(6, i, i % 2 === 0);
    poner(i, 6, i % 2 === 0);
  }
  // Formato: la corrección de la versión con máscara 0.
  const { formato } = cabe;
  for (let i = 0; i < 15; i++) {
    const v = formato[i] === '1';
    if (i < 6) poner(8, i, v);
    else if (i < 8) poner(8, i + 1, v);
    else if (i === 8) poner(7, 8, v);
    else poner(14 - i, 8, v);
    if (i < 7) poner(lado - 1 - i, 8, v);
    else poner(8, lado - 15 + i, v);
  }
  poner(lado - 8, 8, true);

  // Los datos suben y bajan de a dos columnas, de derecha a izquierda.
  const todos = [...datos, ...reedSolomon(datos, cabe.correccion)].flatMap((b) => Array.from({ length: 8 }, (_, i) => (b >> (7 - i)) & 1));
  let k = 0;
  let sube = true;
  for (let col = lado - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < lado; i++) {
      const f = sube ? lado - 1 - i : i;
      for (const c of [col, col - 1]) {
        if (m[f]?.[c] !== null) continue;
        poner(f, c, ((todos[k++] ?? 0) === 1) !== ((f + c) % 2 === 0));
      }
    }
    sube = !sube;
  }
  return m.map((fila) => fila.map(Boolean));
}

/** El QR de un enlace. Si no cabe, no se pinta nada: al lado siempre va el enlace escrito. */
export function QrEnlace({ enlace, etiqueta }: { enlace: string; etiqueta: string }) {
  const modulos = modulosQr(enlace);
  if (!modulos) return null;
  const lado = modulos.length;
  const trazo = modulos.map((fila, y) => fila.map((v, x) => (v ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
  return (
    <svg className="cw-qr" viewBox={`-3 -3 ${lado + 6} ${lado + 6}`} role="img" aria-label={etiqueta} shapeRendering="crispEdges">
      <path d={trazo} />
    </svg>
  );
}
