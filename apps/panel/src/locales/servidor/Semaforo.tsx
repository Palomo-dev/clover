/**
 * El semáforo de la revisión automática dentro de un detalle: el color, las razones escritas y con
 * qué reglas se revisó. Quien decide sigue siendo una persona; si el sistema lo frenó, aprobar pide
 * explicar por qué.
 */
import { ListaReglas, SeccionDetalle } from "@clover/ui-web";
import type { ColorRevision, RevisionAutomatica } from "@/datos/tipos/automatica";
import { fechaHora } from "@/locales/formato";
import { EnlaceTexto } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";

export function EtiquetaColor({ color, texto }: { color: ColorRevision | null; texto?: string }) {
  if (color === "verde") return <Etiq texto={texto ?? "Todo claro"} tono="exito" icono="check" />;
  if (color === "amarillo") return <Etiq texto={texto ?? "Hay una duda"} tono="alerta" />;
  if (color === "rojo") return <Etiq texto={texto ?? "Se frenó"} tono="activa" />;
  return <Etiq texto={texto ?? "Sin revisar"} tono="base" />;
}

export function SemaforoRevision({ revision, enlace = false, titulo = "Revisión automática" }: { revision?: RevisionAutomatica; /** Con permiso, lleva a la revisión completa. */ enlace?: boolean; titulo?: string }) {
  if (!revision) return null;
  const { razones } = revision;
  return (
    <SeccionDetalle titulo={titulo} {...(enlace && revision.codigo ? { accion: <EnlaceTexto href={`/automatica?pestana=casos&id=${revision.codigo}`}>Ver las condiciones</EnlaceTexto> } : {})}>
      <p className="pn-semaforo">
        <EtiquetaColor color={revision.color} texto={revision.texto} />
        {revision.enObservacion && <span className="pn-tenue">Solo anota: esta área está en observación.</span>}
      </p>
      {razones.length > 0 && (
        <ListaReglas
          reglas={razones.map((x) => ({ clave: x.clave, texto: x.titulo, detalle: x.detalle, estado: x.color === "rojo" ? ("no-cumple" as const) : ("falta" as const), ...(x.color === "rojo" ? {} : { dice: "Duda" }) }))}
        />
      )}
      {(revision.version || revision.revisada) && (
        <p className="pn-pequeno pn-tenue">
          {[revision.version && `Reglas ${revision.version}`, revision.revisada && fechaHora(revision.revisada)].filter(Boolean).join(" · ")}
        </p>
      )}
    </SeccionDetalle>
  );
}
