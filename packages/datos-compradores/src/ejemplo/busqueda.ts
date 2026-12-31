/** El buscador con los datos de ejemplo: se comporta como `GET /buscar`, con una letra mal y las parecidas. */
import { buscarEn, palabrasDe, type Hallazgo, type RifadorHallado, type RifaHallada } from '../logica/busqueda';

/** Letras que cambian, sobran o faltan. */
function distancia(a: string, b: string): number {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  [...a].forEach((x, i) => {
    const nueva = [i + 1];
    [...b].forEach((y, j) => nueva.push(Math.min((fila[j + 1] ?? 0) + 1, (nueva[j] ?? 0) + 1, (fila[j] ?? 0) + (x === y ? 0 : 1))));
    fila = nueva;
  });
  return fila[b.length] ?? 0;
}

interface Pedido {
  solo?: 'rifas' | 'rifadores' | undefined;
  exacto?: boolean | undefined;
  pagina: number;
  porPagina: number;
}

export function buscarEnEjemplo(q: string, rifas: RifaHallada[], rifadores: RifadorHallado[], { solo, exacto, pagina, porPagina }: Pedido): Hallazgo {
  const hay = (h: Hallazgo) => h.rifas.total + h.rifadores.total > 0;
  const hallado = buscarEn(q, rifas, rifadores);
  const { palabras } = hallado;
  if (!palabras.length) return hallado;

  let final = hallado;
  if (!hay(hallado) && !exacto) {
    const conocidas = [...new Set(palabrasDe([...rifas.map((r) => r.nombre), ...rifadores.map((r) => r.nombre)].join(' ')))].filter((p) => p.length > 3);
    const corregido = palabras.map((p) => (p.length < 4 ? p : (conocidas.find((c) => distancia(p, c) <= (p.length < 8 ? 1 : 2)) ?? p))).join(' ');
    const otro = buscarEn(corregido, rifas, rifadores);
    if (corregido !== palabras.join(' ') && hay(otro)) final = { ...otro, corregido };
  }

  const cortar = <T>(lista: { items: T[]; total: number }, va: boolean) => ({
    items: va ? lista.items.slice((pagina - 1) * porPagina, pagina * porPagina) : [],
    total: lista.total,
    ...(va && pagina * porPagina < lista.total ? { siguiente: pagina + 1 } : {}),
  });
  return {
    ...final,
    rifas: cortar(final.rifas, solo !== 'rifadores'),
    rifadores: cortar(final.rifadores, solo !== 'rifas'),
    ...(final.rifas.total === 0 && !solo ? { parecidas: { son: 'otras' as const, rifas: rifas.slice(0, 3), rifadores: [] } } : {}),
  };
}
