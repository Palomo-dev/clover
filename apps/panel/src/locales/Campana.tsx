"use client";
/** Campana de la cabecera: las alertas abiertas del tablero, en vidrio, desde cualquier pantalla. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Alerta } from "@/datos/tipos/operacion";
import { hora } from "./formato";
import { Icono } from "./Icono";

const Contexto = createContext<Alerta[] | null>(null);

/** Lo pone el marco del panel. Sin él (la autoridad, o quien no ve el tablero) no hay campana. */
export function ProveedorAlertas({ alertas, children }: { alertas: Alerta[] | null; children: ReactNode }) {
  return <Contexto value={alertas}>{children}</Contexto>;
}

export function Campana() {
  const alertas = useContext(Contexto);
  const ruta = usePathname();
  const [abiertaEn, setAbiertaEn] = useState<string | null>(null);
  const caja = useRef<HTMLSpanElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const id = useId();
  // Al cambiar de pantalla queda cerrada: se abrió «en» otra ruta.
  const abierta = abiertaEn !== null && abiertaEn === ruta;

  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbiertaEn(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAbiertaEn(null);
      boton.current?.focus();
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", escape);
    };
  }, [abierta]);

  if (!alertas) return null;
  const n = alertas.length;
  return (
    <span className="cl-panel-campana" ref={caja}>
      <button
        ref={boton}
        type="button"
        className="cl-btn-icono cl-btn-icono--relleno"
        aria-label={n ? `Alertas, ${n} ${n === 1 ? "abierta" : "abiertas"}` : "Alertas"}
        aria-expanded={abierta}
        aria-controls={id}
        onClick={() => setAbiertaEn(abierta ? null : ruta)}
      >
        <Icono nombre="notificaciones" />
      </button>
      {n > 0 && (
        <span className="cl-panel-campana__cuenta" aria-hidden="true">
          {n}
        </span>
      )}
      {abierta && (
        <div className="pn-campana cl-vidrio cl-vidrio--claro" role="dialog" aria-label="Alertas" id={id}>
          <div className="pn-campana__cabeza">
            <h2 className="cl-h3">Alertas</h2>
            <span>
              {n} {n === 1 ? "abierta" : "abiertas"}
            </span>
          </div>
          {n === 0 ? (
            <p className="pn-campana__vacia">No hay alertas abiertas. Te avisamos aquí apenas haya una.</p>
          ) : (
            <ListaAlertas alertas={alertas} alIr={() => setAbiertaEn(null)} />
          )}
        </div>
      )}
    </span>
  );
}

/** `descartar`: adónde lleva «Descartar»; sin él, al diálogo del tablero. */
export function ListaAlertas({ alertas, alIr }: { alertas: (Alerta & { descartar?: string })[]; alIr?: () => void }) {
  return (
    <ul className="pn-alertas">
      {alertas.map((a) => (
        <li key={a.id}>
          <time dateTime={a.cuando}>{hora(a.cuando)}</time>
          <div>
            <p>{a.texto}</p>
            {a.sugerencia && <p className="pn-alertas__quien">Detectado por el asistente · confianza {a.sugerencia.confianza} %</p>}
            <p className="pn-alertas__enlaces">
              <Link className="cl-enlace" href={a.enlace.ruta} onClick={alIr}>
                {a.enlace.texto}
              </Link>
              {!a.fija && (
                <Link href={a.descartar ?? `/tablero?accion=descartar&alerta=${a.id}`} scroll={false} onClick={alIr} aria-label={`Descartar la alerta de las ${hora(a.cuando)}`}>
                  Descartar
                </Link>
              )}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
