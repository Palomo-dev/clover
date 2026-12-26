"use client";
/** A14 · Sancionar, descartar o pasar un reporte. El título y el botón dicen siempre lo que va a pasar. */
import { useId, useState } from "react";
import type { BorradorDecision, DiasSuspension, TipoSancion } from "@/datos/tipos/moderacion";
import { MOTIVOS_DESCARTE, MOTIVOS_SANCION } from "@/datos/tipos/moderacion";
import { descartarReporte, pasarReporteAReclamos, sancionarReporte } from "@/acciones/moderacion";
import { CampoMotivo, Rotulo } from "@/locales/CampoMotivo";
import { DialogoModeracion, botonSancion, finSuspension, type SancionElegida, type TipoElegido } from "./formularios";

interface Base {
  abierto: boolean;
  hrefCerrar: string;
  hrefDespues: string;
  id: string;
}

const TIPO: Record<TipoElegido, string> = { ninguna: "Ninguna", advertencia: "Advertencia", suspension: "Suspensión", expulsion: "Expulsión" };

/** Una opción entre pocas, en píldora. */
function Opciones<T extends string | number>({ etiqueta, visible = false, opciones, valor, alCambiar }: {
  etiqueta: string;
  /** La etiqueta se ve encima; si no, solo la oye el lector de pantalla. */
  visible?: boolean;
  opciones: { valor: T; texto: string }[];
  valor: T;
  alCambiar: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="cl-campo">
      <span className={visible ? "cl-campo__etiqueta" : "cl-oculto"} id={id}>
        {etiqueta}
      </span>
      <div className="cl-segmentado" role="radiogroup" aria-labelledby={id}>
        {opciones.map((o) => (
          <button key={o.valor} type="button" role="radio" aria-checked={o.valor === valor} onClick={() => alCambiar(o.valor)}>
            {o.texto}
          </button>
        ))}
      </div>
    </div>
  );
}

function Marcar({ name, children, marcada = true, alCambiar }: { name: string; children: string; marcada?: boolean; alCambiar?: (v: boolean) => void }) {
  return (
    <label className="cl-casilla">
      <input type="checkbox" name={name} {...(alCambiar ? { checked: marcada, onChange: (e) => alCambiar(e.target.checked) } : { defaultChecked: marcada })} />
      <span className="cl-casilla__texto">{children}</span>
    </label>
  );
}

/** Lo que cambia para la persona, en una frase. */
function efecto(s: SancionElegida, ahora: string): string {
  switch (s.tipo) {
    case "advertencia":
      return "Recibe un aviso. No cambia lo que puede hacer y queda en su historial 180 días.";
    case "suspension":
      return `No podrá comprar, escribir, publicar ni entrar a grupos hasta el ${finSuspension(ahora, s.dias)}. Conserva sus boletos y ve sus sorteos. Puede apelar una vez en 15 días.`;
    case "expulsion":
      return "Pide doble aprobación. La tuya queda como 1 de 2 y la cuenta queda suspendida mientras tanto.";
    case "ninguna":
      return "No se pone una sanción nueva.";
  }
}

export function DialogoSancionar({
  alias, reportes, ahora, grupo, expulsionEnCurso, borrador, ...b
}: Base & {
  alias: string;
  reportes: number;
  ahora: string;
  grupo?: { nombre: string; miembros: number };
  expulsionEnCurso?: string;
  borrador?: BorradorDecision & { sancion?: { tipo: TipoSancion; dias?: DiasSuspension } };
}) {
  // Sin propuesta del asistente se empieza por lo más leve.
  const [s, setS] = useState<SancionElegida>(
    borrador?.sancion ? { tipo: borrador.sancion.tipo, dias: borrador.sancion.dias ?? 30 } : { tipo: grupo ? "ninguna" : "advertencia", dias: 30 },
  );
  const [cerrar, setCerrar] = useState(Boolean(grupo));
  const cierraGrupo = Boolean(grupo) && cerrar;
  const titulo = cierraGrupo
    ? `¿Cerrar el grupo ${grupo?.nombre}?`
    : s.tipo === "advertencia"
      ? `¿Advertir a ${alias}?`
      : s.tipo === "expulsion"
        ? `¿Pedir la expulsión de ${alias}?`
        : s.tipo === "suspension"
          ? `¿Suspender ${s.dias} días a ${alias}?`
          : "¿Cerrar el caso sin sanción nueva?";
  const detalle = cierraGrupo
    ? `Nadie puede escribir ni entrar. Los ${grupo?.miembros} miembros reciben un aviso.${s.tipo === "ninguna" ? "" : ` A ${alias}: ${efecto(s, ahora).replace(/^./, (c) => c.toLowerCase())}`}`
    : efecto(s, ahora);
  const tipos: TipoElegido[] = [...(grupo ? (["ninguna"] as const) : []), "advertencia", "suspension", ...(expulsionEnCurso ? [] : (["expulsion"] as const))];
  return (
    <DialogoModeracion
      titulo={titulo}
      detalle={<span aria-live="polite">{`${detalle}${reportes > 1 ? ` Cierra los ${reportes} reportes del caso.` : ""}`}</span>}
      tono={cierraGrupo || s.tipo === "suspension" || s.tipo === "expulsion" ? "rechazar" : "negro"}
      abierto={b.abierto}
      hrefCerrar={b.hrefCerrar}
      hrefDespues={b.hrefDespues}
      accion={sancionarReporte}
      ocultos={{ id: b.id, sancion: s.tipo === "ninguna" ? "" : s.tipo, dias: String(s.dias) }}
      textoBoton={cierraGrupo ? (s.tipo === "ninguna" ? "Cerrar el grupo" : "Cerrar y sancionar") : botonSancion(s)}
    >
      <Opciones
        etiqueta={grupo ? `Sanción para ${alias}, que lo creó` : "Sanción"}
        visible={Boolean(grupo)}
        opciones={tipos.map((t) => ({ valor: t, texto: TIPO[t] }))}
        valor={s.tipo}
        alCambiar={(tipo) => setS({ ...s, tipo })}
      />
      {s.tipo === "suspension" && (
        <Opciones etiqueta="Duración" opciones={([7, 30, 90] as const).map((d) => ({ valor: d, texto: `${d} días` }))} valor={s.dias} alCambiar={(dias) => setS({ ...s, dias })} />
      )}
      <CampoMotivo
        id="a14s"
        opciones={MOTIVOS_SANCION}
        etiquetaDetalle={cierraGrupo && s.tipo === "ninguna" ? "Aviso para los miembros (lo ven tal cual)" : `Lo que verá ${alias} (tal cual)`}
        ayuda="Queda también en la bitácora."
        {...(borrador?.motivos?.[0] ? { valorCodigo: borrador.motivos[0] } : {})}
        {...(borrador?.textoUsuario ? { valorDetalle: borrador.textoUsuario } : {})}
      />
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="a14s-interna">
          <Rotulo texto="Nota interna (opcional)" />
        </label>
        <span className="cl-entrada">
          <input id="a14s-interna" name="nota_interna" defaultValue={borrador?.notaInterna ?? ""} maxLength={500} />
        </span>
      </div>
      <div className="pn-marcas">
        {grupo && (
          <Marcar name="cerrar_grupo" marcada={cerrar} alCambiar={setCerrar}>
            Cerrar el grupo
          </Marcar>
        )}
        {expulsionEnCurso && <Marcar name="sumar_expulsion">{`Sumar este caso a la expulsión en curso de ${alias} (${expulsionEnCurso})`}</Marcar>}
        <Marcar name="ocultar">Ocultar los mensajes reportados</Marcar>
        <Marcar name="avisar">Avisar a quienes reportaron</Marcar>
      </div>
    </DialogoModeracion>
  );
}

export function DialogoDescartar({ reportes, ...b }: Base & { reportes: number }) {
  return (
    <DialogoModeracion
      titulo={reportes > 1 ? `¿Descartar estos ${reportes} reportes?` : "¿Descartar este reporte?"}
      detalle="Se cierra sin sanción. Quienes reportaron reciben un aviso de que lo revisamos y no encontramos una falta."
      ancho={480}
      tono="negro"
      abierto={b.abierto}
      hrefCerrar={b.hrefCerrar}
      hrefDespues={b.hrefDespues}
      accion={descartarReporte}
      ocultos={{ id: b.id }}
      textoBoton="Descartar"
    >
      <CampoMotivo id="a14d" opciones={MOTIVOS_DESCARTE} />
    </DialogoModeracion>
  );
}

export function DialogoReclamos(b: Base) {
  return (
    <DialogoModeracion
      titulo="¿Pasar a Reclamos y fraude?"
      detalle="Se crea un caso con este reporte y su contexto. El reporte sigue aquí hasta que lo sanciones o lo descartes."
      ancho={480}
      tono="negro"
      abierto={b.abierto}
      hrefCerrar={b.hrefCerrar}
      hrefDespues={b.hrefDespues}
      accion={pasarReporteAReclamos}
      ocultos={{ id: b.id }}
      textoBoton="Crear el caso"
    />
  );
}
