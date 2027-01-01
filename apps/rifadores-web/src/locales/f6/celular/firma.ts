/** La firma con el dedo: cuándo cuenta y cómo se acomoda al papel que recibe el servidor (576×220). */

const numerosDe = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

/** Los puntos de cada trazo. */
const puntosDe = (d: string): [number, number][] => {
  const n = numerosDe(d);
  return n.flatMap((x, i): [number, number][] => (i % 2 === 0 && n[i + 1] !== undefined ? [[x, n[i + 1] as number]] : []));
};

/** ¿Hay una firma de verdad? Un toque o una rayita no cuentan. */
export function firmaSirve(trazos: readonly string[]): boolean {
  const largo = trazos.reduce((s, d) => {
    const p = puntosDe(d);
    return s + p.slice(1).reduce((r, [x, y], i) => r + Math.hypot(x - (p[i]?.[0] ?? x), y - (p[i]?.[1] ?? y)), 0);
  }, 0);
  return largo >= 60;
}

function caja(trazos: readonly string[]) {
  const p = trazos.flatMap(puntosDe);
  if (!p.length) return null;
  const [xs, ys] = [p.map(([x]) => x), p.map(([, y]) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, ancho: Math.max(...xs) - x, alto: Math.max(...ys) - y };
}

/** El recuadro que ocupa la firma, con aire alrededor, para que se vea grande en su tarjeta. */
export function recuadro(trazos: readonly string[]): string {
  const c = caja(trazos);
  return c ? `${c.x - 6} ${c.y - 6} ${c.ancho + 12} ${c.alto + 12}` : '0 0 1 1';
}

/** Los trazos del papel del celular, centrados en la caja de 576×220 sin deformarlos. */
export function ajustarTrazos(trazos: readonly string[], ancho = 576, alto = 220, margen = 20): string[] {
  const c = caja(trazos);
  if (!c) return [...trazos];
  const k = Math.min((ancho - margen * 2) / Math.max(1, c.ancho), (alto - margen * 2) / Math.max(1, c.alto));
  const [dx, dy] = [(ancho - c.ancho * k) / 2, (alto - c.alto * k) / 2];
  return trazos.map((d) => puntosDe(d).map(([x, y], i) => `${i ? 'L' : 'M'}${((x - c.x) * k + dx).toFixed(1)} ${((y - c.y) * k + dy).toFixed(1)}`).join(' '));
}
