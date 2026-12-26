/** De qué día a qué día va el informe. `hoy` («2026-12-26») lo manda la página, que ya tiene la hora del servidor. */
export type PeriodoInforme = "mes" | "trimestre" | "ano";

export function periodoInforme(periodo: string | null, hoy: string | null): { desde: string; hasta: string } {
  const dia = hoy && /^\d{4}-\d{2}-\d{2}$/.test(hoy) ? hoy : new Date().toISOString().slice(0, 10);
  const ano = Number(dia.slice(0, 4));
  const mes = Number(dia.slice(5, 7));
  if (periodo === "ano") return { desde: `${ano}-01-01`, hasta: dia };
  // El trimestre: este mes y los dos anteriores.
  const atras = periodo === "trimestre" ? 2 : 0;
  const total = ano * 12 + (mes - 1) - atras;
  return { desde: `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`, hasta: dia };
}
