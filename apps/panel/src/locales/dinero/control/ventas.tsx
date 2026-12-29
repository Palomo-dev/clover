/**
 * A11 · A-14: interruptor general de ventas. Suspender es inmediato (con motivo);
 * reanudar se pide y lo aprueba otra persona con permiso (doble aprobación).
 * Componente de servidor sin estado.
 */
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { Bloqueo, Configuracion } from "@/datos/tipos/dinero";
import { MOTIVOS_DINERO } from "@/datos/tipos/dinero";
import { Icono } from "@/locales/Icono";
import { cuando, fecha, hora } from "@/locales/formato";
import { BotonEnlace } from "@/locales/marco";

/** Los motivos para pedir que se reanuden (lista `reanudar_ventas` del servidor). */
export const MOTIVOS_REANUDAR: OpcionMotivo[] = [
  { codigo: "falla_resuelta", texto: "La falla se resolvió" },
  { codigo: "autorizacion_autoridad", texto: "La autoridad lo permitió" },
  { codigo: "incidente_cerrado", texto: "El incidente se cerró" },
];

/** Texto de un motivo de A11 (configuración, suspender o reanudar las ventas). */
export function textoMotivoConfiguracion(codigo: string): string {
  return [...MOTIVOS_DINERO.suspender_ventas, ...MOTIVOS_DINERO.configuracion, ...MOTIVOS_REANUDAR].find((m) => m.codigo === codigo)?.texto ?? codigo;
}

/** «hoy a las 10:42», «ayer a las 18:10» o «el 01/12/2026 a las 09:00». */
function momento(iso: string, ahora: string): string {
  const dia = cuando(iso, ahora).split(" ")[0];
  return `${dia === "hoy" || dia === "ayer" ? dia : `el ${fecha(iso)}`} a las ${hora(iso)}`;
}

export function SeccionVentas({
  ventas,
  suspender,
  reanudar,
  quien,
  ahora,
  hrefSuspender,
  hrefReanudar,
}: {
  ventas: Configuracion["ventas"];
  suspender?: true | Bloqueo;
  reanudar?: true | Bloqueo;
  /** Nombre de quien hizo el último cambio. */
  quien?: string;
  ahora: string;
  hrefSuspender: string;
  hrefReanudar: string;
}) {
  const s = ventas.suspendidas;
  const c = ventas.cambio;
  const motivo = c?.motivo;
  const detalle = motivo?.detalle ? `: ${motivo.detalle.charAt(0).toLowerCase()}${motivo.detalle.slice(1)}` : "";
  const ultimo = c
    ? `Las ${s ? "suspendió" : "reanudó"} ${quien ?? c.quien} ${momento(c.cuando, ahora)}.${motivo ? ` ${textoMotivoConfiguracion(motivo.codigo)}${detalle}` : ""}`
    : "";
  return (
    <section className={`pn-tarjeta pn-ct-ventas${s ? " is-suspendidas" : ""}`} aria-labelledby="t-ventas">
      <span className="pn-ct-ventas__caja" aria-hidden="true">
        <Icono nombre={s ? "pausa" : "check"} tam={24} />
      </span>
      <div role={s ? "status" : undefined}>
        <h2 className="cl-h1" id="t-ventas">
          {ventas.texto ?? (s ? "Ventas suspendidas" : "Ventas activas")}
        </h2>
        <p>
          {s
            ? "Nadie puede reservar ni pagar boletos en ninguna rifa."
            : `Las personas pueden reservar y pagar en todas las rifas a la venta. ${ventas.sinInterruptor ? "Suspenderlas todas a la vez todavía no está disponible." : "Suspender es inmediato; reanudar lo aprueban dos personas."}`}
          {ultimo && ` ${ultimo}`}
        </p>
        {ventas.referencia && <p className="pn-pequeno">{ventas.referencia}</p>}
        {s && ventas.pendiente && <p className="pn-fuerte">La reanudación espera la segunda aprobación.</p>}
        {ventas.aviso && <p className="pn-fuerte">{ventas.aviso}</p>}
      </div>
      {!s && suspender === true && (
        <BotonEnlace tono="rechazar" icono="pausa" href={hrefSuspender}>
          Suspender ventas
        </BotonEnlace>
      )}
      {s && !ventas.pendiente && reanudar === true && (
        <BotonEnlace tono="negro" href={hrefReanudar}>
          Pedir que se reanuden
        </BotonEnlace>
      )}
    </section>
  );
}
