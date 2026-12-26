/** «Desde» y «hasta» de las barras de filtros: DD/MM/AAAA, con el error cuando van al revés. */
import { aDia, aIso } from "@/locales/dinero/control/filtros";
import { param, type Parametros } from "@/locales/cola";
import { Icono } from "@/locales/Icono";

export interface Rango {
  desde?: string;
  hasta?: string;
  alReves: boolean;
}

export function rangoDe(p: Parametros): Rango {
  const desde = aIso(param(p, "desde"));
  const hasta = aIso(param(p, "hasta"));
  return { ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}), alReves: !!desde && !!hasta && desde > hasta };
}

/** `de` es de qué es la fecha: «Sorteo», «Corte». Se oye completa y se ve corta. */
export function CamposRango({ p, rango, de }: { p: Parametros; rango: Rango; de: string }) {
  return (["desde", "hasta"] as const).map((nombre) => (
    <span key={nombre} className={`cl-entrada${rango.alReves ? " is-error" : ""}`}>
      <input
        name={nombre}
        inputMode="numeric"
        autoComplete="off"
        placeholder={`${nombre === "desde" ? "Desde" : "Hasta"} DD/MM/AAAA`}
        aria-label={`${de} ${nombre}, día, mes y año`}
        defaultValue={rango[nombre] ? aDia(rango[nombre]) : (param(p, nombre) ?? "")}
        {...(rango.alReves ? { "aria-invalid": true, "aria-describedby": "rg-error" } : {})}
      />
      <Icono nombre="fecha" tam={16} />
    </span>
  ));
}

export function ErrorRango({ rango }: { rango: Rango }) {
  return rango.alReves ? (
    <p className="cl-campo__error" id="rg-error" role="alert">
      La fecha final va después de la inicial.
    </p>
  ) : null;
}
