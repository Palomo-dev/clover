/**
 * Piezas de los cambios de Coljuegos en A2, A4, A5 y A6 (bloque a de docs/coljuegos/PLAN.md),
 * sin estado: sirven en componentes de servidor. Los plazos salen de `repo.parametros()`.
 */
import Link from "next/link";
import type { Parametros } from "@/datos/tipos/comun";
import type { CalendarioVenta, ConteoNumeros, PlazoMinimoSorteo, ReporteBoleteria, Reprogramacion } from "@/datos/tipos/operacion";
import { ESTADOS_NUMERO } from "@/datos/tipos/operacion";
import { fecha, fechaHora, NOMBRE_LOTERIA, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { NOMBRE_PERSONA } from "./piezas";

const textoDe = (p: Parametros, clave: string, def: string) => p[clave]?.texto ?? def;

/** A-01 y A-15: cuándo empieza y cuándo cierra la venta (filas de un `cl-datos`). */
export function FilasVenta({ venta, parametros }: { venta: CalendarioVenta; parametros: Parametros }) {
  const regla = textoDe(parametros, "cierre_ventas_regla", "El día hábil anterior al sorteo").toLowerCase();
  return (
    <>
      <div style={{ gridColumn: "1 / -1" }}>
        <dt>Inicio de la venta</dt>
        <dd>
          {venta.inicio ? (
            <>
              Empieza sola el <span className="cl-mono">{fechaHora(venta.inicio)}</span>
            </>
          ) : (
            <>Empieza sola cuando se cargue el acto de autorización</>
          )}
          <span className="cl-tabla__sub">
            La última entre la fecha pedida (<span className="cl-mono">{fechaHora(venta.inicioPedido)}</span>) y el cargue del acto
            {venta.acto ? (
              <>
                {" "}
                (<span className="cl-mono">{fechaHora(venta.acto)}</span>)
              </>
            ) : (
              " (todavía no llega)"
            )}
            . No hay que publicarla.
          </span>
        </dd>
      </div>
      <div style={{ gridColumn: "1 / -1" }}>
        <dt>Cierre de ventas</dt>
        <dd>
          <span className="cl-mono">{fechaHora(venta.cierre)}</span>
          <span className="cl-tabla__sub">{`${regla.charAt(0).toUpperCase()}${regla.slice(1)}, a la hora del sorteo. El día del sorteo no se vende.`}</span>
        </dd>
      </div>
    </>
  );
}

/** A-16: «Solicitud 04/12/2026 → sorteo 14/01/2027 = 41 días · mínimo 30». */
export function FilaPlazoMinimo({ plazo }: { plazo: PlazoMinimoSorteo }) {
  return (
    <div style={{ gridColumn: "1 / -1" }}>
      <dt>{plazo.desde === "radicacion" ? "Días desde la solicitud (radicación)" : "Días desde la solicitud"}</dt>
      <dd>
        <span className="cl-mono">
          {fecha(plazo.solicitud)} → {fecha(plazo.sorteo)} = {plazo.dias} días
        </span>{" "}
        · mínimo <span className="cl-mono">{plazo.minimo}</span>{" "}
        {plazo.cumple ? (
          <span className="px-cumple">
            <Icono nombre="check" /> Cumple
          </span>
        ) : (
          <span className="px-no-cumple">
            <Icono nombre="error-circulo" /> No cumple
          </span>
        )}
      </dd>
    </div>
  );
}

/**
 * A-10: números por estado con el vocabulario de la norma. Sin conteo (A4), explica que
 * se crean al autorizar la rifa, todos en «Autorizada».
 */
export function NumerosRifa({ conteo, total }: { conteo?: ConteoNumeros; total: number }) {
  const filas = ESTADOS_NUMERO.filter((e) => (conteo?.[e.estado] ?? 0) > 0);
  return (
    <section className="px-bloque" aria-labelledby="c-numeros">
      <h3 className="cl-cuerpo-fuerte" id="c-numeros">
        Estado de los números
      </h3>
      {filas.length === 0 ? (
        <p className="cl-cuerpo cl-texto-2">
          Se crean al autorizar la rifa: los <span className="cl-mono">{numero(total)}</span> quedan en «Autorizada» (A) y pasan solos a
          «Disponible» (D) cuando empieza la venta.
        </p>
      ) : (
        <ul className="px-numeros-g1" aria-label="Números por estado">
          {filas.map((e) => (
            <li key={e.estado}>
              <span className="px-numeros-g1__codigo cl-mono" aria-hidden="true">
                {e.codigo}
              </span>
              <span>{e.texto}</span>
              <span className="cl-mono">{numero(conteo?.[e.estado] ?? 0)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="cl-pie cl-texto-2">Autorizada, disponible, reservada, vendida, no vendida y ganadora, como los nombra Coljuegos.</p>
    </section>
  );
}

/** A-22: reporte de boletería al cierre, descargable. */
export function Boleteria({ reporte, href }: { reporte: ReporteBoleteria; href: string }) {
  return (
    <section className="px-bloque" aria-labelledby="c-boleteria">
      <div className="px-bloque__titulo">
        <h3 className="cl-cuerpo-fuerte" id="c-boleteria">
          Reporte de boletería al cierre
        </h3>
        <span className="cl-pie cl-mono cl-texto-2">{fechaHora(reporte.generado)}</span>
      </div>
      <dl className="cl-datos">
        <div>
          <dt>Vendidas</dt>
          <dd className="cl-dato">{numero(reporte.vendidas.length)}</dd>
        </div>
        <div>
          <dt>No vendidas</dt>
          <dd className="cl-dato">{numero(reporte.noVendidas.length)}</dd>
        </div>
        <div>
          <dt>Anuladas</dt>
          <dd className="cl-dato">{numero(reporte.anuladas.length)}</dd>
        </div>
      </dl>
      {reporte.noVendidas.length > 0 && reporte.noVendidas.length <= 40 && (
        <p className="cl-pie cl-texto-2">
          No vendidas: <span className="cl-mono">{reporte.noVendidas.join(" · ")}</span>
        </p>
      )}
      <div className="cl-fila" style={{ gap: 16 }}>
        <a className="px-boton-enlace" href={href} download>
          Descargar CSV (con la lista de números)
        </a>
        {reporte.pdf && (
          <a className="px-boton-enlace" href={reporte.pdf} download>
            Descargar PDF
          </a>
        )}
      </div>
    </section>
  );
}

/** A-20: el ganador no se vendió: «Próximo a reprogramar» y el trámite ante el operador. */
export function BloqueReprogramacion({ r, numeroGanador }: { r: Reprogramacion; numeroGanador: string }) {
  return (
    <section className="px-bloque" aria-labelledby="c-reprogramar">
      <div className="px-bloque__titulo">
        <h3 className="cl-cuerpo-fuerte" id="c-reprogramar">
          Próximo a reprogramar
        </h3>
        <span className={`cl-etiqueta cl-etiqueta--${r.respuesta?.tipo === "negada" ? "alerta" : r.respuesta ? "exito" : "pendiente"}`}>
          {r.respuesta ? (r.respuesta.tipo === "aprobada" ? "Reprogramación aprobada" : "Reprogramación negada") : "Esperando al operador"}
        </span>
      </div>
      <p className="cl-cuerpo">
        El boleto ganador, N.º <span className="cl-mono">{numeroGanador}</span>, no se vendió. No hay ganador todavía: la rifa se juega de nuevo
        en la fecha que apruebe el operador.
      </p>
      <dl className="cl-datos">
        <div>
          <dt>Solicitud al operador</dt>
          <dd>
            <span className="cl-mono">{fechaHora(r.solicitada.cuando)}</span>
            <span className="cl-tabla__sub">{NOMBRE_PERSONA[r.solicitada.quien]}</span>
          </dd>
        </div>
        <div>
          <dt>Nueva fecha pedida</dt>
          <dd>
            <span className="cl-mono">{fechaHora(r.nuevaFecha)}</span>
            <span className="cl-tabla__sub">{NOMBRE_LOTERIA[r.loteria]}</span>
          </dd>
        </div>
        <div style={{ gridColumn: "1 / -1" }}>
          <dt>Respuesta del operador</dt>
          <dd>
            {r.respuesta ? (
              <>
                {r.respuesta.tipo === "aprobada" ? "Aprobada" : "Negada"} · <span className="cl-mono">{fechaHora(r.respuesta.cuando)}</span>
                {r.respuesta.detalle && <span className="cl-tabla__sub">{r.respuesta.detalle}</span>}
              </>
            ) : (
              "Sin respuesta todavía"
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}

/** A-14: aviso del tablero cuando las ventas están suspendidas en toda la plataforma. */
export function AvisoVentasSuspendidas({ parametros }: { parametros: Parametros }) {
  const p = parametros.ventas_suspendidas;
  if (!p || p.valor !== true) return null;
  const c = p.cambio;
  return (
    <div className="px-aviso-suspension" role="alert">
      <Icono nombre="alerta" tam={24} />
      <div>
        <p className="px-aviso-suspension__titulo">Ventas suspendidas en toda la plataforma</p>
        <p className="cl-cuerpo">
          Nadie puede reservar ni pagar boletos.
          {c ? (
            <>
              {" "}
              Las suspendió {NOMBRE_PERSONA[c.quien] ?? c.quien} el <span className="cl-mono">{fechaHora(c.cuando)}</span>
              {c.motivo ? `: ${c.motivo.detalle ?? c.motivo.codigo}` : ""}.
            </>
          ) : null}
        </p>
      </div>
      <Link className="cl-btn cl-btn--secundario" href="/configuracion">
        Ver en Configuración
      </Link>
    </div>
  );
}
