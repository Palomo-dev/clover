/** A7 · los pagos que salen solos: cuándo salen, por qué, y cómo frenarlos. Todo llega del servidor. */
import type { ReactNode } from "react";
import { Cifra, Datos, Detalle, ListaReglas, SeccionDetalle } from "@clover/ui-web";
import type { PagoSolo, PagosSolos } from "@/datos/tipos/servidor";
import { apagarPagosSolos, frenarPagoSolo } from "@/acciones/servidor";
import { urlCon, type Parametros } from "@/locales/cola";
import { cuando, fechaHora, pesos } from "@/locales/formato";
import { BarraDecision, BotonEnlace, EnlaceTexto, Fila } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { Nota } from "../piezas";
import { RUTA } from "./util";

const LINEA: Record<PagoSolo["estado"], string> = { programado: "Sale solo", frenado: "Frenado", pagado: "Pagado", devuelto: "El banco lo devolvió" };

export function FilasSolos({ filas, elegido, href, ahora }: { filas: PagoSolo[]; elegido?: string; href: (id: string) => string; ahora: string }): ReactNode {
  return filas.map((f) => (
    <Fila
      key={f.rifa.id}
      href={href(f.rifa.id)}
      elegida={f.rifa.id === elegido}
      titulo={f.rifa.nombre}
      detalle={`${f.rifa.id} · ${f.rifa.rifador}`}
      dato={pesos(f.valor, f.rifa.moneda)}
      datoDetalle={f.estado === "programado" && f.sale ? `Sale ${cuando(f.sale, ahora)}` : LINEA[f.estado]}
      vencida={f.estado === "devuelto"}
    />
  ));
}

/** Bajo las pestañas: si están encendidos, hasta cuánto y quién los puede apagar. */
export function AvisoSolos({ s, p }: { s: PagosSolos; p: Parametros }) {
  return s.encendido ? (
    <Nota icono="reloj" {...(s.puedeFrenar ? { accion: <EnlaceTexto href={urlCon(RUTA, p, { accion: "apagar-solos" })}>Apagarlos</EnlaceTexto> } : {})}>
      Los pagos que cumplen todo salen solos a las {s.horaSalida}, hasta {pesos(s.tope)}. Puedes frenarlos hasta las {s.horaLimite}.
    </Nota>
  ) : (
    <Nota>
      <b>Los pagos que salen solos están apagados.</b> Cada pago lo aprueba una persona. Para encenderlos, dos personas lo aprueban en Configuración.
    </Nota>
  );
}

export function DetallePagoSolo({ d, s, p, ahora }: { d: PagoSolo; s: PagosSolos; p: Parametros; ahora: string }) {
  const programado = d.estado === "programado";
  const aTiempo = programado && (!d.frenaHasta || d.frenaHasta > ahora);
  return (
    <Detalle
      titulo={d.rifa.nombre}
      referencia={[d.movimiento, d.rifa.id, d.rifa.rifador].filter(Boolean).join(" · ")}
      estado={
        d.estado === "pagado" ? (
          <Etiq texto="Pagado" tono="exito" icono="check" />
        ) : d.estado === "devuelto" ? (
          <Etiq texto="El banco lo devolvió" tono="alerta" />
        ) : d.estado === "frenado" ? (
          <Etiq texto="Frenado" tono="activa" icono="pausa" />
        ) : (
          <Etiq texto="Aprobado por el sistema" tono="exito" icono="check" />
        )
      }
      {...(d.sale ? { vence: { etiqueta: d.estado === "pagado" ? "Salió" : "Sale", valor: cuando(d.sale, ahora) } } : {})}
      acciones={
        programado && s.puedeFrenar ? (
          <BarraDecision responsable={aTiempo ? (d.frenaHasta ? `Puedes frenarlo hasta el ${fechaHora(d.frenaHasta)}.` : undefined) : "Ya pasó la hora para frenarlo."}>
            {aTiempo && (
              <BotonEnlace tono="rechazar" href={urlCon(RUTA, p, { accion: "frenar-solo" })}>
                Frenar el pago
              </BotonEnlace>
            )}
          </BarraDecision>
        ) : (
          <BarraDecision>
            <BotonEnlace href={`${RUTA}?id=${d.rifa.id}`}>Ver el desglose</BotonEnlace>
          </BarraDecision>
        )
      }
    >
      <SeccionDetalle>
        <Cifra etiqueta="Recibe el rifador" valor={pesos(d.valor, d.rifa.moneda)} detalle={d.texto} />
      </SeccionDetalle>
      {d.frenado && (
        <SeccionDetalle titulo="Quién lo frenó">
          <Datos
            filas={[
              ...(d.frenado.quien ? [{ etiqueta: "Persona", valor: d.frenado.quien, ...(d.frenado.cuando ? { nota: fechaHora(d.frenado.cuando) } : {}) }] : []),
              ...(d.frenado.motivo ? [{ etiqueta: "Motivo", valor: d.frenado.motivo }] : []),
            ]}
          />
        </SeccionDetalle>
      )}
      {d.chequeos.length > 0 && (
        <SeccionDetalle titulo={d.estado === "frenado" ? "Qué cumplía" : "Por qué sale solo"}>
          <ListaReglas reglas={d.chequeos.map((c) => ({ clave: c.codigo, texto: c.texto, estado: c.cumple ? ("cumple" as const) : ("no-cumple" as const) }))} />
        </SeccionDetalle>
      )}
    </Detalle>
  );
}

export function DialogosSolos({ d, s, volver, accion }: { d?: PagoSolo; s: PagosSolos; volver: string; accion?: string }) {
  if (!s.puedeFrenar) return null;
  return (
    <>
      {d?.estado === "programado" && (
        <DialogoServidor
          titulo="¿Frenar este pago?"
          abierto={accion === "frenar-solo"}
          hrefCerrar={volver}
          accion={frenarPagoSolo}
          ocultos={{ rifa: d.rifa.id }}
          textoBoton="Frenar el pago"
          tono="rechazar"
          detalle={`Los ${pesos(d.valor, d.rifa.moneda)} no salen. Después lo aprueba una persona, como los demás.`}
          campos={[{ tipo: "area", nombre: "texto", etiqueta: "Por qué", minimo: 10, ayuda: "Queda en la bitácora." }]}
        />
      )}
      {s.encendido && (
        <DialogoServidor
          titulo="¿Apagar los pagos que salen solos?"
          abierto={accion === "apagar-solos"}
          hrefCerrar={volver}
          accion={apagarPagosSolos}
          ocultos={{}}
          textoBoton="Apagarlos"
          tono="rechazar"
          detalle="Se apagan ya. Desde ahora cada pago lo aprueba una persona. Para encenderlos otra vez hacen falta dos."
          campos={[{ tipo: "area", nombre: "texto", etiqueta: "Por qué", minimo: 10, ayuda: "Queda en la bitácora." }]}
        />
      )}
    </>
  );
}
