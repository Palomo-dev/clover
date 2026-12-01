/**
 * «Desde» y «Hasta» en DD/MM/AAAA, Mono y con ícono de fecha (A10 y A12).
 * Sin estado: sirve en los filtros (servidor) y en los diálogos de exportar (cliente).
 */
import { Icono } from "@/locales/Icono";
import { aDia } from "./filtros";

export function CamposFechas({
  desde,
  hasta,
  idBase = "fechas",
  idError,
}: {
  desde: string;
  hasta: string;
  idBase?: string;
  /** Id del mensaje de error del rango, si lo hay. */
  idError?: string;
}) {
  return (
    <div className="px-comparar">
      {(
        [
          ["desde", "Desde", desde],
          ["hasta", "Hasta", hasta],
        ] as const
      ).map(([nombre, texto, valor]) => (
        <label key={nombre} className={`cl-campo${idError ? " is-error" : ""}`} htmlFor={`${idBase}-${nombre}`}>
          <span className="cl-campo__ayuda">{texto}</span>
          <span className="cl-entrada cl-entrada--mono">
            <Icono nombre="fecha" />
            <input
              id={`${idBase}-${nombre}`}
              name={nombre}
              defaultValue={aDia(valor)}
              inputMode="numeric"
              placeholder="DD/MM/AAAA"
              autoComplete="off"
              aria-invalid={idError ? true : undefined}
              aria-describedby={idError}
            />
          </span>
        </label>
      ))}
    </div>
  );
}
