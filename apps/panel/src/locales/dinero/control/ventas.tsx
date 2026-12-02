/**
 * A11 · A-14: interruptor general de ventas. Suspender es inmediato (con motivo);
 * reanudar se pide y lo aprueba otra persona con permiso (doble aprobación).
 * Componente de servidor sin estado.
 */
import Link from "next/link";
import type { Bloqueo, Configuracion } from "@/datos/tipos/dinero";
import { MOTIVOS_DINERO } from "@/datos/tipos/dinero";
import { Icono } from "@/locales/Icono";
import { fechaHora } from "@/locales/formato";

/** Texto de un motivo de A11 (lista de configuración o de suspender ventas). */
export function textoMotivoConfiguracion(codigo: string): string {
  return [...MOTIVOS_DINERO.suspender_ventas, ...MOTIVOS_DINERO.configuracion].find((m) => m.codigo === codigo)?.texto ?? codigo;
}

export function SeccionVentas({
  ventas,
  suspender,
  reanudar,
  quien,
  hrefSuspender,
  hrefReanudar,
}: {
  ventas: Configuracion["ventas"];
  suspender?: true | Bloqueo;
  reanudar?: true | Bloqueo;
  /** Nombre de quien hizo el último cambio. */
  quien?: string;
  hrefSuspender: string;
  hrefReanudar: string;
}) {
  const s = ventas.suspendidas;
  const estado = ventas.texto ?? (s ? "Ventas suspendidas" : "Ventas activas");
  const motivo = ventas.cambio?.motivo;
  return (
    <section className={`px-g2-tarjeta px-g2-ventas${s ? " is-suspendidas" : ""}`} aria-labelledby="t-ventas">
      <div className="px-g2-tarjeta__cabeza">
        <div>
          <h2 className="cl-h3" id="t-ventas">
            Ventas
          </h2>
          <p className="cl-cuerpo cl-texto-2">
            Interruptor general. Si se suspenden, nadie puede reservar ni pagar boletos en ninguna rifa. Suspender es inmediato; reanudar lo aprueban dos personas.
          </p>
        </div>
        <span className={`cl-etiqueta ${s ? "cl-etiqueta--alerta" : "cl-etiqueta--neutra"}`}>
          {s && <Icono nombre="alerta" tam={16} />}
          {estado}
        </span>
      </div>
      {s && (
        <div className="cl-aviso px-g2-aviso-suspendidas" role="status">
          <Icono nombre="alerta" />
          <p>Las ventas están suspendidas: reservar y pagar están bloqueados en todas las rifas hasta que se reanuden.</p>
        </div>
      )}
      {ventas.cambio && (
        <p className="px-g2-nota">
          Último cambio: {quien ?? ventas.cambio.quien} · <span className="cl-mono">{fechaHora(ventas.cambio.cuando)}</span>
          {motivo ? ` · Motivo: ${textoMotivoConfiguracion(motivo.codigo)}${motivo.detalle ? ` · ${motivo.detalle}` : ""}` : ""}
        </p>
      )}
      {ventas.referencia && <p className="px-g2-ids">{ventas.referencia}</p>}
      {!s && suspender === true && (
        <div className="cl-grupo-botones">
          <Link className="cl-btn cl-btn--secundario" href={hrefSuspender} scroll={false}>
            Suspender ventas
          </Link>
        </div>
      )}
      {s && ventas.pendiente && <p className="px-g2-nota">La reanudación espera la segunda aprobación.</p>}
      {s && !ventas.pendiente && reanudar === true && (
        <div className="cl-grupo-botones">
          <Link className="cl-btn" href={hrefReanudar} scroll={false}>
            Pedir la reanudación
          </Link>
        </div>
      )}
    </section>
  );
}
