/**
 * El semáforo de la revisión automática dentro de un detalle: el color, las razones escritas y con
 * qué reglas se revisó. Quien decide sigue siendo una persona; si el sistema lo frenó, aprobar pide
 * explicar por qué.
 */
import { ListaReglas, SeccionDetalle } from "@clover/ui-web";
import type { ColorRevision, RevisionAutomatica } from "@/datos/tipos/automatica";
import { fechaHora } from "@/locales/formato";
import { EnlaceTexto } from "@/locales/marco";

const TEXTO = { verde: "Todo claro", amarillo: "Hay una duda", rojo: "Se frenó" } as const;

/** La luz del semáforo con su palabra: verde, amarilla o roja; sin color, todavía no se ha revisado. */
export function EtiquetaColor({ color, texto }: { color: ColorRevision | null; texto?: string }) {
  return <span className={`cl-etiqueta pn-luz${color ? ` is-${color}` : ""}`}>{texto ?? (color ? TEXTO[color] : "Sin revisar")}</span>;
}

const LUZ = { verde: "Todo claro", amarillo: "Con duda", rojo: "Frenado" } as const;

/** El color en una fila de la lista: un punto y su palabra. */
export function Luz({ revision }: { revision?: RevisionAutomatica | undefined }) {
  const color = revision?.color;
  return <span className={`pn-luz${color ? ` is-${color}` : ""}`}>{color ? LUZ[color] : "Sin revisar"}</span>;
}

/** Por qué un caso no tiene color. */
export const sinColor = (porRevisar: boolean) => (porRevisar ? "El sistema todavía no lo ha mirado." : "Se decidió sin la revisión automática.");

export function SemaforoRevision({ revision, enlace = false, titulo = "Revisión automática", vacio }: { revision?: RevisionAutomatica; /** Con permiso, lleva a la revisión completa. */ enlace?: boolean; titulo?: string; /** Qué decir cuando no hay revisión; sin esto, no se pinta nada. */ vacio?: string }) {
  if (!revision) {
    if (!vacio) return null;
    return (
      <SeccionDetalle titulo={titulo}>
        <p className="pn-semaforo">
          <EtiquetaColor color={null} />
          <span className="pn-tenue">{vacio}</span>
        </p>
      </SeccionDetalle>
    );
  }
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
