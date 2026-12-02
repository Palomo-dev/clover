/**
 * `?variante=` de las pantallas del flujo 5 (para revisar cada estado contra su mesa) y
 * siembra del borrador de ejemplo cuando una variante lo necesita.
 */
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import type { BorradorRifa, ReglasRifa } from "@clover/datos-rifadores";
import { useBorrador } from "@/estado/borrador";
import { sembrarEjemploF5 } from "./almacen";
import { borradorEjemplo } from "./datos";

export function useParametrosF5() {
  const p = useLocalSearchParams<{ variante?: string; desde?: string; modo?: string; rifa?: string; foco?: string }>();
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return { variante: uno(p.variante), desde: uno(p.desde), modo: uno(p.modo), rifa: uno(p.rifa), foco: uno(p.foco) };
}

interface ContextoSiembra {
  borrador: BorradorRifa;
  reglas: ReglasRifa;
  cambiar: (c: Partial<BorradorRifa>) => void;
  /** Llena el borrador y los archivos con el ejemplo completo de `f5.md`. */
  ejemplo: (cambios?: Partial<BorradorRifa>) => void;
}

/** Corre `sembrar` una sola vez, cuando el borrador y las reglas ya cargaron. */
export function useSembrar(variante: string | undefined, sembrar: (ctx: ContextoSiembra) => void) {
  const { borrador, reglas, cambiar } = useBorrador();
  const hecho = useRef<string | null>(null);
  const fn = useRef(sembrar);
  useEffect(() => {
    fn.current = sembrar;
  });
  useEffect(() => {
    if (!variante || !borrador || !reglas || hecho.current === variante) return;
    hecho.current = variante;
    const ejemplo = (cambios: Partial<BorradorRifa> = {}) => {
      // TR1: el ejemplo es con lotería; las variantes con número aleatorio lo piden en `cambios`.
      cambiar({ ...borradorEjemplo(reglas, { id: borrador.id, actualizado: borrador.actualizado }), tipoSorteo: undefined, horaSorteo: undefined, cierreVentas: undefined, ...cambios });
      sembrarEjemploF5();
    };
    fn.current({ borrador, reglas, cambiar, ejemplo });
  }, [variante, borrador, reglas, cambiar]);
}
