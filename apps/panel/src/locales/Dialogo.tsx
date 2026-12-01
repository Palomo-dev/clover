"use client";
/**
 * Diálogo modal de escritorio (480 px; `ancho` 560 px) sobre <dialog> nativo:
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
  ancho = false,
  children,
}: {
  titulo: string;
  abierto: boolean;
  alCerrar?: () => void;
  hrefCerrar?: string;
  ancho?: boolean;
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
      className={`px-dialogo px-dialogo-nativo${ancho ? " px-dialogo--ancho" : ""}`}
      aria-labelledby={idTitulo}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
    >
      {abierto && (
        <>
          <div className="px-dialogo__cabeza">
            <h2 className="cl-h3" id={idTitulo}>
              {titulo}
            </h2>
            <button type="button" className="cl-btn-icono" aria-label="Cerrar" style={{ margin: "-12px -12px 0 0" }} onClick={cerrar}>
              <Icono nombre="cerrar" />
            </button>
          </div>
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
