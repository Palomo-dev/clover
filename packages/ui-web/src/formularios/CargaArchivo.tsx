import type { HTMLAttributes } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Boton } from "../base/Boton";
import { BotonIcono } from "../base/BotonIcono";
import { Icono } from "../base/Icono";

export type EstadoCarga = "vacio" | "cargando" | "listo" | "error";

export interface CargaArchivoProps extends HTMLAttributes<HTMLDivElement> {
  /** «Sube la cédula por ambas caras». */
  titulo: string;
  /** «JPG o PDF, máximo 10 MB». */
  ayuda?: string;
  estado?: EstadoCarga;
  /** Nombre del archivo subido (estado «listo»): «factura_yamaha_mt03.pdf». */
  nombreArchivo?: string;
  /** Datos del archivo en estado «listo», «1,2 MB · subido 28/11/2026». */
  detalleArchivo?: string;
  /** Qué falló y cómo arreglarlo (estado «error»). */
  error?: string;
  /** Ícono del documento: «cedula» (por defecto), «factura», «poliza», «documento». */
  icono?: NombreIcono;
  /** Texto del botón: «Tomar foto» (por defecto) o «Elegir archivo». */
  textoAccion?: string;
  /** Ícono del botón: «camara» (por defecto) o «subir». */
  iconoAccion?: NombreIcono;
  /** Abre la cámara o el selector de archivos (lo pone la app). */
  alElegir: () => void;
  /** En estado «listo», quita el archivo. */
  alEliminar?: () => void;
}

/** Carga de un documento (cl-carga vacía y cl-archivo cuando ya está subido). */
export function CargaArchivo({
  titulo,
  ayuda,
  estado = "vacio",
  nombreArchivo,
  detalleArchivo,
  error,
  icono = "cedula",
  textoAccion = "Tomar foto",
  iconoAccion = "camara",
  alElegir,
  alEliminar,
  className,
  ...resto
}: CargaArchivoProps) {
  if (estado === "listo" && nombreArchivo) {
    return (
      <div className={cx("cl-archivo", className)} {...resto}>
        <span className="cl-icono-caja cl-icono-caja--verde">
          <Icono nombre={icono === "cedula" ? "documento" : icono} />
        </span>
        <div style={{ minWidth: 0 }}>
          <p className="cl-archivo__nombre">{nombreArchivo}</p>
          {detalleArchivo && <p className="cl-compacto cl-texto-2">{detalleArchivo}</p>}
        </div>
        {alEliminar && <BotonIcono icono="eliminar" etiqueta={`Eliminar ${nombreArchivo}`} onClick={alEliminar} />}
      </div>
    );
  }
  const cargando = estado === "cargando";
  return (
    <div className={cx("cl-carga", className)} aria-busy={cargando || undefined} {...resto}>
      <span className="cl-icono-caja cl-icono-caja--verde">
        <Icono nombre={icono} />
      </span>
      <strong>{titulo}</strong>
      {ayuda && <span className="cl-compacto">{ayuda}</span>}
      {estado === "error" && error && (
        <span className="cl-campo__error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          {error}
        </span>
      )}
      <Boton variante="secundario" icono={iconoAccion} cargando={cargando} onClick={alElegir}>
        {cargando ? "Subiendo" : textoAccion}
      </Boton>
    </div>
  );
}
