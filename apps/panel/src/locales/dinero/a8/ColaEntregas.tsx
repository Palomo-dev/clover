/** A8 · filas de la cola: rifa y ganador, cuándo vence y lo más urgente. */
import type { ReactNode } from "react";
import type { FilaEntrega } from "@/datos/tipos/dinero";
import { Fila } from "@/locales/marco";
import { claveEntrega, fechaFila, lineaEstado, lineaRifa } from "./util";

export function FilasEntregas({ filas, elegida, href, hoy }: { filas: FilaEntrega[]; elegida?: string; href: (id: string, premio?: string) => string; hoy: string }): ReactNode {
  return filas.map((f) => (
    <Fila
      key={claveEntrega(f)}
      href={href(f.rifa.id, f.cual?.id)}
      elegida={claveEntrega(f) === elegida || f.rifa.id === elegida}
      titulo={f.cual ? f.cual.nombre : f.rifa.nombre}
      detalle={f.cual ? `${lineaRifa(f)} · premio ${f.cual.orden} de ${f.cual.de}` : lineaRifa(f)}
      dato={fechaFila(f, hoy)}
      datoDetalle={lineaEstado(f, hoy)}
      vencida={f.estado === "vencida"}
    />
  ));
}
