/** Piezas que comparten A4 y A5: línea de pasos, nivel de la rifa y el diálogo que abre un documento. */
import type { ReactNode } from "react";
import { InsigniaVerificado } from "@clover/ui-web";
import type { Archivo, NivelRifa } from "@/datos/tipos/operacion";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { Icono } from "@/locales/Icono";

export interface PasoLinea {
  titulo: ReactNode;
  detalle?: ReactNode;
  estado: "hecho" | "ahora" | "falta" | "falla";
}

/** Pasos en vertical (`pn-linea`): hecho, el de ahora en negro y lo que falta en gris. */
export function Linea({ pasos, etiqueta }: { pasos: PasoLinea[]; etiqueta: string }) {
  return (
    <ol className="pn-linea" aria-label={etiqueta}>
      {pasos.map((p, i) => (
        <li key={i} className={`is-${p.estado}`} aria-current={p.estado === "ahora" ? "step" : undefined}>
          <span className="pn-linea__marca">
            {p.estado === "hecho" ? <Icono nombre="check" tam={16} /> : p.estado === "falla" ? <Icono nombre="cerrar" tam={16} /> : i + 1}
          </span>
          <div>
            <b>
              {p.titulo}
              {p.estado === "hecho" && <span className="cl-oculto"> (hecho)</span>}
            </b>
            {p.detalle && <p>{p.detalle}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** «5 garantías» o «Verificada por Clover». */
export function EtiquetaNivel({ nivel = "autorizada" }: { nivel?: NivelRifa }) {
  return nivel === "verificada" ? (
    <span className="cl-etiqueta cl-etiqueta--exito">
      <InsigniaVerificado tamano={16} tono="pino" decorativo />
      Verificada por Clover
    </span>
  ) : (
    <span className="cl-etiqueta pn-etiqueta-pino">
      <Icono nombre="poliza" tam={16} />5 garantías
    </span>
  );
}

/** Lo que se sabe de un documento sin salir del caso. El archivo mismo se abre aparte; nunca se dibuja uno. */
export function DialogoArchivo({
  abierto,
  hrefCerrar,
  archivo,
  detalle,
  children,
}: {
  abierto: boolean;
  hrefCerrar: string;
  archivo: Pick<Archivo, "nombre" | "legible">;
  /** «220 KB · lo envió Sergio Patiño». */
  detalle?: ReactNode;
  /** Los datos del movimiento o del radicado. */
  children?: ReactNode;
}) {
  return (
    <Dialogo titulo={archivo.nombre} abierto={abierto} hrefCerrar={hrefCerrar} ancho={560} {...(detalle ? { detalle } : {})}>
      <div className="pn-documento">
        {children ?? <p role="status">{archivo.legible === false ? "No pudimos leer este PDF." : "Este archivo no está guardado. No se puede abrir."}</p>}
      </div>
      <PieDialogo hrefCerrar={hrefCerrar} cancelar="Cerrar" />
    </Dialogo>
  );
}
