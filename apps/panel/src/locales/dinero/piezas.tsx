/**
 * Piezas del grupo «Dinero» (A7 Finanzas y A8 Entregas), sin estado: sirven en componentes
 * de servidor y de cliente. `nombrePersona` y `pesosConSigno` las usan también A9–A12 y TA3.
 */
import type { ReactNode } from "react";
import type { ClavePersona, EventoHistorial, Persona } from "@/datos/tipos/comun";
import { fecha, pesos } from "@/locales/formato";
import { Icono, type NombreIcono } from "@/locales/Icono";

/** Nombre de una persona del equipo («Camila Ríos»); fiscal.01 es «Usuario de la autoridad». */
export function nombrePersona(clave: ClavePersona | undefined, equipo: Persona[]): string {
  if (!clave) return "";
  if (clave === "fiscal.01") return "Usuario de la autoridad";
  return equipo.find((p) => p.clave === clave)?.nombre ?? clave;
}

/** Monto con signo explícito: «+ $ 150.000», «− $ 320.000», «$ 0». */
export function pesosConSigno(valor: number, moneda?: string): string {
  if (valor === 0) return pesos(0, moneda);
  return `${valor > 0 ? "+" : "−"} ${pesos(Math.abs(valor), moneda)}`;
}

/** «$ 4.009.500» sin partirse entre el signo y la cifra, para dentro de una frase. */
export const pesosJuntos = (v: number, moneda?: string) => pesos(v, moneda).replace(" ", String.fromCharCode(160));

/** Fecha sin hora («2026-12-07») a «07/12/2026», sin correrse un día. */
export function dia(f: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(f) ? fecha(`${f}T12:00:00-05:00`) : fecha(f);
}

/** «hoy» o «07/12/2026». `hoy` es el día de la historia, «2026-12-04». */
export const diaVisto = (f: string, hoy: string) => (dia(f) === dia(hoy) ? "hoy" : dia(f));

/** «hoy» o «07/12»: en la cola el año sobra. */
export const diaCorto = (f: string, hoy: string) => (dia(f) === dia(hoy) ? "hoy" : dia(f).slice(0, 5));

/** «Hogar Bogotá S.A.S.» → «Hogar Bogotá», para las filas de la cola. */
export const sinSigla = (empresa: string) => empresa.replace(/ S\.?\s?A\.?(\s?S\.?)?$/i, "");

/** Una frase cierra con un solo punto: «… a Hogar Bogotá S.A.S.» */
export const conPunto = (s: string) => (/[.!?…»]$/.test(s) ? s : `${s}.`);

/** El historial con el nombre de cada rifador o comprador en vez de su id. */
export function conNombres(eventos: EventoHistorial[], nombres: Record<string, string>): (EventoHistorial & { quien?: string })[] {
  return eventos.map((e) => {
    if (e.actor.tipo === "usuario" && nombres[e.actor.id]) return { ...e, quien: nombres[e.actor.id] as string };
    if (e.actor.tipo === "persona" && e.actor.clave === "fiscal.01") return { ...e, quien: "Usuario de la autoridad" };
    return e;
  });
}

export interface LineaCuenta {
  concepto: ReactNode;
  /** En gris, después del concepto: «1.000 × $ 25.000», «8 % de lo vendido». */
  nota?: ReactNode;
  monto: number;
  /** Lleva «−» delante. */
  resta?: boolean;
  /** En vez del monto: «—» mientras falte el dato. */
  sinMonto?: string;
}

/** Una cuenta: renglones con su monto a la derecha y el total grande tras una línea verde oscura. */
export function Cuenta({ lineas, total, etiqueta, moneda }: { lineas: LineaCuenta[]; total: { concepto: string; monto: number }; etiqueta: string; moneda?: string | undefined }) {
  return (
    <dl className="pn-cuenta" aria-label={etiqueta}>
      {lineas.map((l, i) => (
        <div key={i}>
          <dt>
            {l.concepto}
            {l.nota && <span> · {l.nota}</span>}
          </dt>
          <dd>{l.sinMonto ?? (l.resta && l.monto !== 0 ? `− ${pesos(Math.abs(l.monto), moneda)}` : pesos(l.monto, moneda))}</dd>
        </div>
      ))}
      <div className="pn-cuenta__total">
        <dt>{total.concepto}</dt>
        <dd>{pesos(total.monto, moneda)}</dd>
      </div>
    </dl>
  );
}

export interface PasoLinea {
  /** hecho: con chulo · ahora: en negro con su número · falta: en gris con su número · falla: con «×» en rojo. */
  estado: "hecho" | "ahora" | "falta" | "falla";
  titulo: ReactNode;
  detalle?: ReactNode;
}

const MARCA: Partial<Record<PasoLinea["estado"], NombreIcono>> = { hecho: "check", falla: "cerrar" };
const DICHO: Record<PasoLinea["estado"], string> = { hecho: "Hecho", ahora: "Sigue", falta: "Pendiente", falla: "Falló" };

/** Pasos en vertical: la doble aprobación y el seguimiento de una entrega. */
export function Pasos({ pasos, etiqueta }: { pasos: PasoLinea[]; etiqueta: string }) {
  return (
    <ol className="pn-linea" aria-label={etiqueta}>
      {pasos.map((x, i) => {
        const icono = MARCA[x.estado];
        return (
          <li key={i} className={`is-${x.estado}`}>
            <span className="pn-linea__marca" aria-hidden="true">
              {icono ? <Icono nombre={icono} tam={16} /> : i + 1}
            </span>
            <div>
              <span className="cl-oculto">{DICHO[x.estado]}: </span>
              <b>{x.titulo}</b>
              {x.detalle && <p>{x.detalle}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Nota gris con su ícono y, a la derecha, a dónde ir. */
export function Nota({ icono = "alerta", accion, rol = "note", children }: { icono?: NombreIcono; accion?: ReactNode; rol?: "note" | "alert"; children: ReactNode }) {
  return (
    <div className="pn-nota" role={rol}>
      <Icono nombre={icono} />
      <div>{children}</div>
      {accion}
    </div>
  );
}
