"use client";
/**
 * Diálogo modal de escritorio (540 px; `ancho` lo cambia) sobre <dialog> nativo:
 * atrapa el foco, cierra con Escape y devuelve el foco al cerrar. Se abre por
 * estado o por URL (`?accion=…`); al cerrar, vuelve a `hrefCerrar` si se da.
 */
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Icono } from "./Icono";

export function Dialogo({
  titulo,
  abierto,
  alCerrar,
  hrefCerrar,
  detalle,
  ancho,
  children,
}: {
  titulo: string;
  abierto: boolean;
  alCerrar?: () => void;
  hrefCerrar?: string;
  /** Una frase bajo el título: qué pasa al confirmar. */
  detalle?: ReactNode;
  /** Ancho en px. Por defecto 540. */
  ancho?: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const idTitulo = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) {
      d.showModal();
      // El foco va al diálogo (lo anuncia el lector con su título), no a la «×».
      d.focus();
    }
    if (!abierto && d.open) d.close();
  }, [abierto]);

  const cerrar = () => {
    alCerrar?.();
    if (hrefCerrar) router.replace(hrefCerrar, { scroll: false });
  };

  return (
    <dialog
      ref={ref}
      className="pn-dialogo"
      style={ancho ? { width: ancho } : undefined}
      aria-labelledby={idTitulo}
      tabIndex={-1}
      onCancel={(e) => {
        // Cerrar el buscador de archivos sin elegir también avisa «cancel», y sube hasta aquí: no cierra el diálogo.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        cerrar();
      }}
    >
      {abierto && (
        <>
          <div className="pn-dialogo__cabeza">
            <h2 className="pn-dialogo__titulo" id={idTitulo}>
              {titulo}
            </h2>
            <button type="button" className="cl-btn-icono" aria-label="Cerrar" onClick={cerrar}>
              <Icono nombre="cerrar" />
            </button>
          </div>
          {detalle && <p className="pn-dialogo__detalle">{detalle}</p>}
          {children}
        </>
      )}
    </dialog>
  );
}

/** Botón «Cancelar» que cierra el diálogo que lo contiene. */
export function BotonCancelar({ hrefCerrar, alCerrar, texto = "Cancelar" }: { hrefCerrar?: string; alCerrar?: () => void; texto?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="cl-btn cl-btn--secundario"
      onClick={() => {
        alCerrar?.();
        if (hrefCerrar) router.replace(hrefCerrar, { scroll: false });
      }}
    >
      {texto}
    </button>
  );
}

export type TonoBoton = "negro" | "aprobar" | "rechazar";

const CLASE_BOTON: Record<TonoBoton, string> = {
  negro: "cl-btn",
  aprobar: "cl-btn cl-btn--compra",
  rechazar: "cl-btn cl-btn--alerta",
};

/** Pie del diálogo: «Cancelar» y el botón que confirma, a la derecha y tras una línea. */
export function PieDialogo({
  hrefCerrar,
  alCerrar,
  texto,
  tono = "negro",
  enviando = false,
  bloqueado = false,
  cancelar = "Cancelar",
  children,
}: {
  hrefCerrar?: string;
  alCerrar?: () => void;
  /** Texto del botón que envía el formulario. Sin él, solo queda cerrar. */
  texto?: string;
  tono?: TonoBoton;
  enviando?: boolean;
  bloqueado?: boolean;
  cancelar?: string;
  /** Otros botones, entre «Cancelar» y el que confirma. */
  children?: ReactNode;
}) {
  return (
    <div className="pn-dialogo__pie">
      <BotonCancelar texto={cancelar} {...(hrefCerrar ? { hrefCerrar } : {})} {...(alCerrar ? { alCerrar } : {})} />
      {children}
      {texto && (
        <button type="submit" className={CLASE_BOTON[tono]} disabled={enviando || bloqueado} aria-busy={enviando}>
          {enviando ? "Guardando…" : texto}
        </button>
      )}
    </div>
  );
}
