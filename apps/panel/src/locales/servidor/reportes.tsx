/** Reportes con el servidor: la pregunta reportada, ocultarla o volverla a mostrar, y leer la conversación completa. */
import { SeccionDetalle } from "@clover/ui-web";
import type { OpcionMotivo, Resultado } from "@/datos/tipos/comun";
import type { DetalleReporte, Hilo, PreguntaReportada } from "@/datos/tipos/moderacion";
import { mostrarPregunta, ocultarPregunta } from "@/acciones/servidor";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { BotonEnlace, EnlaceTexto } from "@/locales/marco";
import { burbujasDe, Conversacion, MensajeDe } from "@/locales/moderacion/conversacion";
import { DialogoServidor } from "./DialogoServidor";

export function SeccionPregunta({ d, p, puede, con }: { d: DetalleReporte; p: PreguntaReportada; puede: boolean; con: (accion: string) => string }) {
  return (
    <SeccionDetalle
      titulo="La pregunta"
      {...(puede
        ? {
            accion: (
              <BotonEnlace compacto href={con(p.oculta ? "mostrar-pregunta" : "ocultar-pregunta")} scroll={false}>
                {p.oculta ? "Volver a mostrarla" : "Ocultarla"}
              </BotonEnlace>
            ),
          }
        : {})}
    >
      <MensajeDe nombre={d.objetivo.usuario.alias} codigo={d.objetivo.usuario.id} cuando={d.recibido} nota={p.rifa ? `En ${p.rifa}` : p.codigo}>
        {p.texto}
      </MensajeDe>
      <p className="pn-tenue">
        {p.respuesta ? `El rifador respondió: «${p.respuesta}»` : "El rifador no la ha respondido."}
        {p.oculta && " Está oculta en la rifa."}
      </p>
    </SeccionDetalle>
  );
}

export function DialogosPregunta({ p, accion, volver, motivos, puede }: { p: PreguntaReportada; accion: string | undefined; volver: string; motivos: OpcionMotivo[]; puede: boolean }) {
  return (
    <>
      <DialogoServidor
        titulo="¿Ocultar esta pregunta?"
        detalle="Deja de verse en la rifa. Quien la hizo no recibe una sanción; el reporte sigue abierto hasta que decidas."
        abierto={accion === "ocultar-pregunta" && puede && !p.oculta}
        hrefCerrar={volver}
        accion={ocultarPregunta}
        ocultos={{ id: p.codigo, pregunta: p.codigo }}
        textoBoton="Ocultar"
        tono="rechazar"
        motivo={{ opciones: motivos }}
      />
      <DialogoServidor
        titulo="¿Volver a mostrar la pregunta?"
        detalle="Todas las personas la ven otra vez en la rifa."
        abierto={accion === "mostrar-pregunta" && puede && p.oculta}
        hrefCerrar={volver}
        accion={mostrarPregunta}
        ocultos={{ id: p.codigo, pregunta: p.codigo }}
        textoBoton="Mostrar"
      />
    </>
  );
}

/** Los mensajes de alrededor. Abrirlo queda en la bitácora con el nombre de quien lee. */
export function DialogoConversacion({ r, volver, hrefAnteriores }: { r: Resultado<{ nombre: string; hilo?: Hilo; anteriores?: string }>; volver: string; hrefAnteriores: (cursor: string) => string }) {
  const c = r.ok ? r.valor : undefined;
  return (
    <Dialogo titulo={c?.nombre || "La conversación"} detalle="Queda registrado que la leíste." abierto hrefCerrar={volver} ancho={640}>
      {!r.ok ? (
        <p className="pn-tenue">{r.mensaje}</p>
      ) : (
        <div className="pn-dialogo__forma">
          {c?.anteriores && (
            <p className="pn-enlaces">
              <EnlaceTexto href={hrefAnteriores(c.anteriores)}>Ver los anteriores</EnlaceTexto>
            </p>
          )}
          {c?.hilo ? <Conversacion mensajes={burbujasDe(c.hilo)} /> : <p className="pn-tenue">No hay más mensajes.</p>}
        </div>
      )}
      <PieDialogo hrefCerrar={volver} cancelar="Cerrar" />
    </Dialogo>
  );
}
