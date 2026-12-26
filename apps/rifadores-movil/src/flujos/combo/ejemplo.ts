/** Borradores de combo de los tableros, para las `?variante=` de cada pantalla. */
import { escenaCombo, type BorradorRifa } from "@clover/datos-rifadores";

const LUGAR = { tipo: "departamento" as const, codigos: ["05"], lugares: [{ codigo: "05", nombre: "Antioquia", departamento: "Antioquia" }] };

/** `BR-COMBO`, o una de sus formas: vacio, uno, cinco, corto, listo, chico. */
export function comboEjemplo(forma?: "vacio" | "uno" | "cinco" | "corto" | "listo" | "chico"): Partial<BorradorRifa> {
  const id = forma ? `BR-COMBO-${forma}` : "BR-COMBO";
  const combo = escenaCombo(id);
  const chico = forma === "chico";
  return {
    id,
    combo,
    premio: { nombre: combo?.nombre ?? "", valor: combo?.suma ?? 0, categoria: combo?.premios[0]?.categoria ?? "Vivienda", descripcion: "", fotos: 4, tieneVideo: false },
    evidencias: [],
    boletos: chico ? 1_000 : 10_000,
    precio: chico ? 80_000 : 50_000,
    lugar: LUGAR,
    fechaSorteo: "2027-02-26",
    poliza: undefined,
  };
}
