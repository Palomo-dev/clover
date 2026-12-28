/** Lo que el servidor leyó de un certificado frente a lo que escribió el rifador (A3 y A7). Ayuda a mirar; no decide. */
import { Datos, SeccionDetalle } from "@clover/ui-web";
import type { LineaLeida } from "@/datos/tipos/servidor";

const COMO: Record<LineaLeida["estado"], string> = { coincide: "Coincide", no_coincide: "No coincide", sin_leer: "No se leyó, míralo en el archivo" };

export function Lectura({ lineas }: { lineas: LineaLeida[] | undefined }) {
  if (!lineas) return null;
  return (
    <SeccionDetalle titulo="Lo que dice el papel">
      <Datos
        filas={lineas.map((l) => ({
          etiqueta: l.texto,
          valor: (
            <>
              {l.estado === "coincide" ? COMO.coincide : <b className={l.estado === "no_coincide" ? "pn-rojo" : undefined}>{COMO[l.estado]}</b>}
              {l.dice ? ` · ${l.dice}` : ""}
            </>
          ),
        }))}
      />
    </SeccionDetalle>
  );
}
