"use client";
/** A15 · Diálogos de Sanciones. Se abren por URL (`?accion=`); el servidor valida cada decisión. */
import { useState } from "react";
import type { BorradorDecision, DiasSuspension, TipoSancion } from "@/datos/tipos/moderacion";
import { MOTIVOS_CONFIRMAR_SANCION, MOTIVOS_LEVANTAR_SANCION, MOTIVOS_RECHAZAR_EXPULSION, MOTIVOS_SANCION } from "@/datos/tipos/moderacion";
import { cambiarSancionApelada, confirmarSancionApelada, confirmarSegundaAprobacion, levantarSancion, rechazarSegundaAprobacion } from "@/acciones/moderacion";
import { CampoMotivo } from "@/locales/CampoMotivo";
import { Dialogo } from "@/locales/Dialogo";
import { fechaHora } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonEnlace } from "@/locales/marco";
import { DialogoModeracion, finSuspension } from "../formularios";
import { SANCION_MINUSCULA } from "../textos";

interface Base {
  abierto: boolean;
  hrefCerrar: string;
  hrefDespues: string;
  id: string;
  alias: string;
}

const comun = ({ abierto, hrefCerrar, hrefDespues }: Base) => ({ abierto, hrefCerrar, hrefDespues });

function Respuesta({ id, alias, opciones, borrador }: { id: string; alias: string; opciones: typeof MOTIVOS_LEVANTAR_SANCION; borrador?: BorradorDecision }) {
  return (
    <CampoMotivo
      id={id}
      opciones={opciones}
      etiquetaDetalle={`Respuesta para ${alias} (la ve tal cual)`}
      ayuda="Queda también en la bitácora."
      filas={4}
      {...(borrador?.motivos?.[0] ? { valorCodigo: borrador.motivos[0] } : {})}
      {...(borrador?.textoUsuario ? { valorDetalle: borrador.textoUsuario } : {})}
    />
  );
}

/** La apelación no cambia nada: la sanción sigue. */
export function DialogoConfirmar({ tipo, hasta, borrador, ...b }: Base & { tipo: TipoSancion; hasta?: string; borrador?: BorradorDecision }) {
  return (
    <DialogoModeracion
      {...comun(b)}
      titulo={`¿Confirmar la ${SANCION_MINUSCULA[tipo]} de ${b.alias}?`}
      detalle={`${hasta ? `Sigue hasta el ${fechaHora(hasta)}. ` : ""}Le llega tu respuesta y no puede apelar otra vez.`}
      accion={confirmarSancionApelada}
      ocultos={{ id: b.id }}
      textoBoton="Confirmar"
    >
      <Respuesta id="a15c" alias={b.alias} opciones={MOTIVOS_CONFIRMAR_SANCION} {...(borrador ? { borrador } : {})} />
    </DialogoModeracion>
  );
}

/** Levanta una advertencia o una suspensión, o la sanción apelada. */
export function DialogoLevantar({ tipo, ...b }: Base & { tipo: TipoSancion }) {
  return (
    <DialogoModeracion
      {...comun(b)}
      titulo={`¿Levantar la ${SANCION_MINUSCULA[tipo]} de ${b.alias}?`}
      detalle={`${tipo === "advertencia" ? "Deja de contar" : "Vuelve a tener su cuenta completa"} ahora mismo. En su historial queda como levantada.`}
      accion={levantarSancion}
      ocultos={{ id: b.id }}
      textoBoton="Levantarla"
    >
      <Respuesta id="a15l" alias={b.alias} opciones={MOTIVOS_LEVANTAR_SANCION} />
    </DialogoModeracion>
  );
}

/** Una expulsión no se levanta de una vez: se pide, y otra persona la confirma. */
export function DialogoPedirLevantar(b: Base) {
  return (
    <DialogoModeracion
      {...comun(b)}
      titulo="¿Pedir que se levante la expulsión?"
      detalle={`Pide doble aprobación. La tuya queda como 1 de 2 y la cuenta de ${b.alias} sigue cerrada hasta que otra persona confirme.`}
      accion={levantarSancion}
      ocultos={{ id: b.id }}
      textoBoton="Pedirlo"
    >
      <CampoMotivo id="a15p" opciones={MOTIVOS_LEVANTAR_SANCION} />
    </DialogoModeracion>
  );
}

type Opcion = { clave: string; texto: string; tipo: TipoSancion; dias?: DiasSuspension };
const NUEVAS: Opcion[] = [
  { clave: "advertencia", texto: "Advertencia", tipo: "advertencia" },
  { clave: "s7", texto: "7 días", tipo: "suspension", dias: 7 },
  { clave: "s30", texto: "30 días", tipo: "suspension", dias: 30 },
];

/** Cambia la sanción apelada por una más leve. */
export function DialogoCambiar({ actual, desde, ahora, ...b }: Base & { actual: { tipo: TipoSancion; dias?: DiasSuspension }; desde: string; ahora: string }) {
  const esActual = (o: Opcion) => o.tipo === actual.tipo && o.dias === actual.dias;
  const [clave, setClave] = useState(NUEVAS.find((o) => !esActual(o))?.clave ?? "advertencia");
  const o = NUEVAS.find((x) => x.clave === clave);
  const termina = o?.dias ? finSuspension(desde, o.dias) : null;
  const yaCumplida = o?.dias ? new Date(desde).getTime() + o.dias * 86_400_000 <= new Date(ahora).getTime() : false;
  const queda = !termina
    ? "Queda solo el aviso: su cuenta vuelve a estar completa ahora mismo."
    : yaCumplida
      ? `Terminaría el ${termina}: su cuenta queda completa ahora mismo.`
      : `Terminaría el ${termina}.`;
  return (
    <DialogoModeracion
      {...comun(b)}
      titulo={`¿Cambiar la sanción de ${b.alias}?`}
      detalle={`La nueva reemplaza a la actual y cuenta desde el ${fechaHora(desde)}.`}
      accion={cambiarSancionApelada}
      ocultos={{ id: b.id, sancion: o?.tipo ?? "advertencia", dias: String(o?.dias ?? "") }}
      textoBoton="Cambiarla"
    >
      <fieldset className="pn-opciones">
        <legend className="cl-oculto">Nueva sanción</legend>
        {NUEVAS.map((x) => (
          <label key={x.clave}>
            <input type="radio" name="nueva" value={x.clave} checked={clave === x.clave} disabled={esActual(x)} onChange={() => setClave(x.clave)} />
            <span>
              {x.texto}
              {esActual(x) ? " (la actual)" : ""}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="pn-nota" role="status">
        <Icono nombre="info" />
        <div>{queda}</div>
      </div>
      <Respuesta id="a15k" alias={b.alias} opciones={MOTIVOS_LEVANTAR_SANCION} />
    </DialogoModeracion>
  );
}

type Pedido = "expulsion" | "levantamiento" | "advertencia";

/** La segunda aprobación: cierra la cuenta, o la devuelve. */
export function DialogoSegunda({ pedido, borrador, ...b }: Base & { pedido: Pedido; borrador?: BorradorDecision }) {
  const expulsion = pedido === "expulsion";
  const advertencia = pedido === "advertencia";
  return (
    <DialogoModeracion
      {...comun(b)}
      titulo={expulsion ? `¿Expulsar a ${b.alias}?` : advertencia ? `¿Advertir a ${b.alias}?` : `¿Levantar la expulsión de ${b.alias}?`}
      detalle={
        expulsion
          ? "Eres la segunda aprobación. La cuenta se cierra de inmediato, sus mensajes quedan ocultos y sus grupos pasan a revisión. Puede apelar una vez en 15 días."
          : advertencia
            ? "Eres la segunda aprobación. Recibe un aviso ahora mismo y puede apelar. Queda en su historial 180 días."
            : "Eres la segunda aprobación. Recupera su cuenta ahora mismo y recibe un aviso. En su historial queda como levantada."
      }
      accion={confirmarSegundaAprobacion}
      ocultos={{ id: b.id }}
      textoBoton={expulsion ? "Expulsar" : advertencia ? "Advertir" : "Levantarla"}
      tono={expulsion ? "rechazar" : "aprobar"}
    >
      <CampoMotivo
        id="a15e"
        opciones={expulsion || advertencia ? MOTIVOS_SANCION : MOTIVOS_LEVANTAR_SANCION}
        {...(borrador?.motivos?.[0] ? { valorCodigo: borrador.motivos[0] } : {})}
        {...(borrador?.explicacion ? { valorDetalle: borrador.explicacion } : {})}
      />
    </DialogoModeracion>
  );
}

export function DialogoRechazar({ pedido, primera, ...b }: Base & { pedido: Pedido; /** Quien la pidió. */ primera: string }) {
  const expulsion = pedido === "expulsion";
  const advertencia = pedido === "advertencia";
  return (
    <DialogoModeracion
      {...comun(b)}
      titulo={expulsion ? "¿Rechazar la expulsión?" : advertencia ? "¿Rechazar la advertencia?" : "¿Rechazar que se levante la expulsión?"}
      detalle={`${expulsion ? `La suspensión preventiva termina ya y ${b.alias} recupera su cuenta.` : advertencia ? `${b.alias} no recibe nada.` : `La expulsión de ${b.alias} sigue vigente.`} ${primera} recibe tu motivo.`}
      accion={rechazarSegundaAprobacion}
      ocultos={{ id: b.id }}
      textoBoton="Rechazar"
    >
      <CampoMotivo id="a15r" opciones={MOTIVOS_RECHAZAR_EXPULSION} />
    </DialogoModeracion>
  );
}

const SIGNIFICADO: [string, string][] = [
  ["Advertencia", "La persona recibe un aviso. No cambia lo que puede hacer. Queda en su historial 180 días."],
  [
    "Suspensión",
    "7, 30 o 90 días. No compra, no escribe, no publica ni crea rifas o grupos. Conserva sus boletos, ve sus sorteos y puede reclamar premios. Si tiene rifas en venta, se revisan aparte en Revisión de rifas.",
  ],
  ["Expulsión", "Cierra la cuenta. Pide doble aprobación. Sus boletos vigentes siguen siendo válidos para el sorteo."],
];

export function DialogoSignificado({ abierto, hrefCerrar }: { abierto: boolean; hrefCerrar: string }) {
  return (
    <Dialogo
      titulo="Qué significa cada sanción"
      abierto={abierto}
      hrefCerrar={hrefCerrar}
      detalle="Cada apelación se responde en 72 horas. Quien puso una sanción no resuelve su apelación ni da la segunda aprobación."
    >
      <dl className="pn-significado">
        {SIGNIFICADO.map(([que, texto]) => (
          <div key={que}>
            <dt>{que}</dt>
            <dd>{texto}</dd>
          </div>
        ))}
      </dl>
      <div className="pn-dialogo__pie">
        <BotonEnlace tono="negro" href={hrefCerrar} replace>
          Cerrar
        </BotonEnlace>
      </div>
    </Dialogo>
  );
}
