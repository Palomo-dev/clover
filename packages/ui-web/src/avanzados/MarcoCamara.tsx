"use client";

import { useId, useRef, type HTMLAttributes, type ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { cx } from "../utilidades/cx";

export type ModoCamara = "qr" | "documento" | "rostro";
export type EstadoCamara = "pidiendo-permiso" | "denegado" | "listo" | "leyendo" | "error";

export interface MarcoCamaraProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  modo: ModoCamara;
  estado: EstadoCamara;
  /** Qué hacer, en una frase: «Apunta al QR del talón del boleto». Se lee en voz alta al cambiar. */
  instruccion: string;
  /** La vista de la cámara (un `<video>`), que pone la app. El marco y la guía van encima. */
  children?: ReactNode;
  /** Botón «Permitir la cámara» en el estado `pidiendo-permiso`. */
  alPermitir?: () => void;
  /** Botón «Intentar de nuevo» en `denegado` y `error`. */
  alReintentar?: () => void;
  /** Alternativa siempre visible: subir un archivo. Recibe el archivo elegido. */
  alUsarArchivo?: (archivo: File) => void;
  /** Detalle del error, por ejemplo «El QR está borroso». */
  mensajeError?: string;
  /** Acción extra junto a «Subir un archivo», por ejemplo «Escribir el código». */
  accionAlterna?: ReactNode;
}

const NOMBRE_MODO: Record<ModoCamara, string> = { qr: "el QR", documento: "el documento", rostro: "tu cara" };
const ICONO_MODO: Record<ModoCamara, NombreIcono> = { qr: "escanear", documento: "cedula", rostro: "prueba-vida" };
const ACEPTA: Record<ModoCamara, string> = { qr: "image/*", documento: "image/*,application/pdf", rostro: "image/*" };
const PARA_QUE: Record<ModoCamara, string> = {
  qr: "La usamos solo para leer el QR del boleto. No guardamos video.",
  documento: "La usamos para tomar la foto de tu documento. Solo la ven quienes verifican tu identidad.",
  rostro: "La usamos para comprobar que eres tú. No publicamos tu foto.",
};

/**
 * Marco de cámara (escáner de QR, foto de documento, selfie): guía con la esquina ganadora,
 * instrucción en texto, estados de permiso, lectura y error, y siempre la opción de subir un archivo.
 */
export function MarcoCamara({
  modo,
  estado,
  instruccion,
  children,
  alPermitir,
  alReintentar,
  alUsarArchivo,
  mensajeError,
  accionAlterna,
  className,
  ...resto
}: MarcoCamaraProps) {
  const id = useId();
  const archivo = useRef<HTMLInputElement>(null);
  const conVista = estado === "listo" || estado === "leyendo";

  const subir = alUsarArchivo && (
    <>
      <input
        ref={archivo}
        id={`${id}-archivo`}
        type="file"
        accept={ACEPTA[modo]}
        className="cl-solo-lector"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) alUsarArchivo(f);
          e.target.value = "";
        }}
      />
      <button type="button" className="cl-btn cl-btn--texto" onClick={() => archivo.current?.click()}>
        <Icono nombre="subir" />
        Subir un archivo
      </button>
    </>
  );

  return (
    <section
      aria-label={`Cámara para ${NOMBRE_MODO[modo]}`}
      aria-busy={estado === "leyendo" || undefined}
      className={cx("cl-camara", "cl-negativo", `cl-camara--${modo}`, `is-${estado}`, className)}
      {...resto}
    >
      <div className="cl-camara__visor">
        {conVista && <div className="cl-camara__vista">{children}</div>}

        {conVista && (
          <div className="cl-camara__guia" aria-hidden="true">
            {modo === "rostro" ? (
              <span className="cl-camara__ovalo" />
            ) : (
              <>
                <span className="cl-camara__esquina is-arriba-izquierda" />
                <span className="cl-camara__esquina is-arriba-derecha" />
                <span className="cl-camara__esquina is-abajo-izquierda" />
                <span className="cl-camara__esquina is-abajo-derecha" />
              </>
            )}
            {estado === "leyendo" && <span className="cl-camara__barrido" />}
          </div>
        )}

        {!conVista && (
          <div className="cl-camara__estado">
            <span className="cl-icono-caja cl-icono-caja--l">
              <Icono nombre={estado === "error" ? "error-circulo" : estado === "denegado" ? "candado" : ICONO_MODO[modo]} tamano={32} />
            </span>
            {estado === "pidiendo-permiso" && (
              <>
                <h3 className="cl-h3">Necesitamos tu cámara</h3>
                <p className="cl-cuerpo cl-texto-2">{PARA_QUE[modo]}</p>
                {alPermitir && (
                  <button type="button" className="cl-btn" onClick={alPermitir}>
                    <Icono nombre="camara" />
                    Permitir la cámara
                  </button>
                )}
              </>
            )}
            {estado === "denegado" && (
              <>
                <h3 className="cl-h3">La cámara está bloqueada</h3>
                <p className="cl-cuerpo cl-texto-2">Actívala en los ajustes de tu navegador y vuelve a intentarlo, o sube un archivo.</p>
                {alReintentar && (
                  <button type="button" className="cl-btn" onClick={alReintentar}>
                    Intentar de nuevo
                  </button>
                )}
              </>
            )}
            {estado === "error" && (
              <>
                <h3 className="cl-h3">No pudimos leer {NOMBRE_MODO[modo]}</h3>
                <p className="cl-cuerpo cl-texto-2">{mensajeError ?? "Revisa la luz y que no haya reflejos."}</p>
                {alReintentar && (
                  <button type="button" className="cl-btn" onClick={alReintentar}>
                    Intentar de nuevo
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <p className="cl-camara__instruccion" role="status">
        {estado === "leyendo" ? (
          <>
            <span className="cl-camara__leyendo">Leyendo…</span> {instruccion}
          </>
        ) : conVista ? (
          instruccion
        ) : (
          <span className="cl-solo-lector">{instruccion}</span>
        )}
      </p>

      {(subir || accionAlterna) && (
        <div className="cl-camara__alternativas">
          {subir}
          {accionAlterna}
        </div>
      )}
    </section>
  );
}
