/**
 * A8 · lo que el servidor agrega a una entrega: los premios de un combo (cada uno con su plazo y su acta),
 * los pasos de una vivienda, lo que el sistema leyó en el acta y las decisiones de la persona a cargo.
 */
import { BarraPasos, ListaReglas, SeccionDetalle } from "@clover/ui-web";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { DetalleEntrega } from "@/datos/tipos/dinero";
import { aprobarGanador, pausarEntrega, prorrogarEntrega, reanudarEntrega, rechazarGanador } from "@/acciones/servidor";
import { fecha, fechaHora, pesos } from "@/locales/formato";
import { EnlaceTexto } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { dia, Nota, Pasos } from "../piezas";

export function PremiosDelCombo({ d, href }: { d: DetalleEntrega; href: (premio: string) => string }) {
  const c = d.combo;
  if (!c) return null;
  return (
    <SeccionDetalle titulo="Premios de esta rifa" accion={<span className="pn-tenue">{`${c.entregados} de ${c.total} entregados`}</span>}>
      <BarraPasos actual={Math.min(c.total, c.entregados + 1)} total={c.total} titulo={c.texto} nota="" />
      <ul className="pn-premios">
        {c.premios.map((p) => (
          <li key={p.id}>
            <div>
              <b>{p.nombre}</b>
              <p>{`${pesos(p.valor, d.rifa.moneda)}${p.vence ? ` · ${p.vencida ? "venció" : "vence"} el ${dia(p.vence)}` : ""}`}</p>
            </div>
            <div className="pn-premios__lado">
              <Etiq texto={p.estado} tono={p.validado ? "exito" : p.vencida ? "activa" : "neutra"} {...(p.validado ? { icono: "check" as const } : {})} />
              {p.id === d.cual?.id ? <span className="pn-tenue">Lo estás viendo</span> : <EnlaceTexto href={href(p.id)}>Ver</EnlaceTexto>}
            </div>
          </li>
        ))}
      </ul>
      {c.ayuda && <p className="pn-pequeno pn-tenue">{c.ayuda}</p>}
    </SeccionDetalle>
  );
}

export function PasosVivienda({ d }: { d: DetalleEntrega }) {
  const v = d.vivienda;
  if (!v) return null;
  return (
    <SeccionDetalle titulo="Escritura y registro">
      <Pasos etiqueta="Pasos de la vivienda" pasos={v.pasos.map((p) => ({ estado: p.estado, titulo: p.texto, ...(p.detalle ? { detalle: p.detalle } : {}) }))} />
      {v.prorrogas.map((p, i) => (
        <p key={i} className="pn-pequeno pn-tenue">
          {[`Se dieron ${p.dias} días más`, p.motivo, p.por].filter(Boolean).join(" · ")}
        </p>
      ))}
      {v.prorroga?.razon && <p className="pn-pequeno pn-tenue">{v.prorroga.razon}</p>}
    </SeccionDetalle>
  );
}

export function LoQueLeyo({ d }: { d: DetalleEntrega }) {
  if (!d.comprobaciones) return null;
  return (
    <SeccionDetalle titulo="Lo que leyó el sistema" accion={<span className="pn-tenue">Decide una persona</span>}>
      <ListaReglas reglas={d.comprobaciones.map((c, i) => ({ clave: String(i), texto: c.texto, estado: c.cumple ? ("cumple" as const) : ("no-cumple" as const) }))} />
    </SeccionDetalle>
  );
}

/** Enlaces quietos bajo el detalle: detener, reanudar o dar más plazo no son la decisión principal. */
export function OtrasAcciones({ d, con }: { d: DetalleEntrega; con: (a: string) => string }) {
  const { pausar, reanudar, darPlazo } = d.acciones;
  if (!pausar && !reanudar && !darPlazo) return null;
  return (
    <SeccionDetalle>
      <p className="pn-enlaces">
        {darPlazo && <EnlaceTexto href={con("plazo")}>Dar más plazo</EnlaceTexto>}
        {darPlazo && (pausar || reanudar) && " · "}
        {pausar && <EnlaceTexto href={con("pausar")}>Poner en pausa</EnlaceTexto>}
        {reanudar && <EnlaceTexto href={con("reanudar")}>Reanudar la entrega</EnlaceTexto>}
      </p>
    </SeccionDetalle>
  );
}

export function AvisoPausa({ d }: { d: DetalleEntrega }) {
  if (!d.pausa || d.alerta) return null;
  return (
    <SeccionDetalle>
      <Nota>
        <b>La entrega está en pausa{d.pausa.desde ? ` desde el ${fechaHora(d.pausa.desde)}` : ""}.</b> {d.pausa.motivo}
      </Nota>
    </SeccionDetalle>
  );
}

export function DialogosPorPremio({ d, volver, accion, motivos }: { d: DetalleEntrega; volver: string; accion?: string; motivos: { plazo: OpcionMotivo[]; ganador: OpcionMotivo[] } }) {
  const comun = { hrefCerrar: volver, ocultos: { rifa: d.rifa.id, ...(d.cual ? { premio: d.cual.id } : {}) } };
  const pr = d.vivienda?.prorroga;
  return (
    <>
      {d.acciones.darPlazo && pr && (
        <DialogoServidor
          {...comun}
          titulo={`¿Dar ${pr.dias} días más?`}
          abierto={accion === "plazo"}
          accion={prorrogarEntrega}
          textoBoton="Dar más plazo"
          detalle={`La escritura ya está radicada.${pr.venceNuevo ? ` Vence el ${fecha(pr.venceNuevo)}.` : ""} Les avisamos al rifador y a quien ganó.`}
          motivo={{ opciones: motivos.plazo }}
        />
      )}
      {d.acciones.pausar && (
        <DialogoServidor
          {...comun}
          titulo="¿Poner la entrega en pausa?"
          abierto={accion === "pausar"}
          accion={pausarEntrega}
          textoBoton="Poner en pausa"
          detalle={d.combo ? "Se detienen todos los premios que faltan por entregar." : "Nadie puede cerrarla ni agendarla mientras esté en pausa."}
          campos={[{ tipo: "area", nombre: "texto", etiqueta: "Por qué", minimo: 10, ayuda: "Queda en la bitácora." }]}
        />
      )}
      {d.acciones.reanudar && (
        <DialogoServidor
          {...comun}
          titulo="¿Reanudar la entrega?"
          abierto={accion === "reanudar"}
          accion={reanudarEntrega}
          textoBoton="Reanudar"
          campos={[{ tipo: "area", nombre: "texto", etiqueta: "Qué cambió", minimo: 10, ayuda: "Queda en la bitácora." }]}
        />
      )}
      {d.acciones.decidirGanador === true && (
        <>
          <DialogoServidor
            {...comun}
            titulo="¿Es la misma persona?"
            abierto={accion === "ganador-si"}
            accion={aprobarGanador}
            textoBoton="Sí, es quien ganó"
            tono="aprobar"
            detalle="Queda verificada y ya puede recibir el premio."
            campos={[{ tipo: "area", nombre: "texto", etiqueta: "Qué revisaste", opcional: true }]}
          />
          <DialogoServidor
            {...comun}
            titulo="¿Rechazar esta verificación?"
            abierto={accion === "ganador-no"}
            accion={rechazarGanador}
            textoBoton="Rechazar"
            tono="rechazar"
            detalle="Le pedimos que lo intente de nuevo. No pierde el premio."
            motivo={{ opciones: motivos.ganador }}
          />
        </>
      )}
    </>
  );
}
