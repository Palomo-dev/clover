/** Piezas de los cambios de Coljuegos que comparten varias pantallas, sin estado. Las de A6 viven en `sorteos.tsx`. */
import Link from "next/link";
import type { Parametros } from "@/datos/tipos/comun";
import { fechaHora } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { NOMBRE_PERSONA } from "./piezas";

/** A-14: aviso del tablero cuando las ventas están suspendidas en toda la plataforma. */
export function AvisoVentasSuspendidas({ parametros }: { parametros: Parametros }) {
  const p = parametros.ventas_suspendidas;
  if (!p || p.valor !== true) return null;
  const c = p.cambio;
  return (
    <div className="pn-franja is-alerta" role="alert">
      <Icono nombre="pausa" />
      <p>
        <b>Ventas suspendidas en toda la plataforma.</b> Nadie puede reservar ni pagar boletos.
        {c ? ` Las suspendió ${NOMBRE_PERSONA[c.quien] ?? c.quien} el ${fechaHora(c.cuando)}${c.motivo ? `: ${(c.motivo.detalle ?? c.motivo.codigo ?? "").replace(/\.$/, "")}` : ""}.` : ""}
      </p>
      <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href="/configuracion">
        Ver en Configuración
      </Link>
    </div>
  );
}
