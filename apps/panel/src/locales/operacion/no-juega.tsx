/** El aviso de que la lotería no juega el día elegido. Lo ven quien pide el cambio y quien firma de segundo. */
import type { Fecha } from "@/datos/tipos/comun";
import { Icono } from "@/locales/Icono";
import { diaLargo } from "./fechas-sorteo";

export function NotaNoJuega({ loteria, fecha, antesDe }: { loteria: string; fecha: Fecha; antesDe: string }) {
  return (
    <p className="pn-nota is-mal" role="status">
      <Icono nombre="alerta" />
      <span>
        Según el calendario, la {loteria} no juega el {diaLargo(fecha)}. Revisa su aviso antes de {antesDe}.
      </span>
    </p>
  );
}
