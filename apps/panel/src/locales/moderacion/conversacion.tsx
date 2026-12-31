/**
 * Mensajes y personas dentro del detalle: lo que alguien escribió (con su avatar), una
 * conversación en burbujas y el dato que Clover ocultó. Sin estado: sirve en servidor y cliente.
 * Lo usan Reclamos y fraude (A9) y Sanciones (A15).
 */
import type { ReactNode } from "react";
import { Avatar } from "@clover/ui-web";
import type { FragmentoMensaje, Hilo, MensajeHilo } from "@/datos/tipos/moderacion";
import { cuando, fecha, fechaCorta, fechaHora, hora } from "../formato";
import { Icono } from "../Icono";

/** «hoy 19:20» o «05/12/2026 21:30»: cuándo vence o se cerró lo que está abierto en el detalle. */
export function plazo(iso: string, ahora: string): string {
  return fecha(iso) === fecha(ahora) ? cuando(iso, ahora) : fechaHora(iso);
}

/** «k.hoyos22» → «KH»: las iniciales de un alias, que no trae espacios. Un nombre ya las saca solo. */
export function inicialesDe(alias: string): string | undefined {
  if (alias.includes(" ")) return undefined;
  const partes = alias.split(/[._-]+/).filter((x) => /^[a-záéíóúñ]/i.test(x));
  return ((partes[0]?.[0] ?? alias[0] ?? "") + (partes[1]?.[0] ?? partes[0]?.[1] ?? "")).toUpperCase();
}

/** Dónde está su foto en el panel. Sin foto, el avatar se queda con las iniciales. Solo personas (`US-…`), no el equipo. */
export const fotoDe = (codigo: string | undefined): { imagen?: string } => (codigo?.startsWith("US-") ? { imagen: `/perfiles/${codigo}/foto` } : {});

/** La foto de una persona, o sus iniciales: chica en las listas y grande junto al título del detalle. */
export function FotoPersona({ id, nombre, grande = false }: { id: string | undefined; nombre: string | null | undefined; grande?: boolean }) {
  const iniciales = nombre ? inicialesDe(nombre) : "?";
  return <Avatar decorativo nombre={nombre ?? ""} {...(grande ? { className: "pn-avatar" } : {})} {...(iniciales ? { iniciales } : {})} {...fotoDe(id)} />;
}

/** «@juanca88»; una empresa se escribe con su nombre. */
export const conArroba = (alias: string) => (alias.includes(" ") ? alias : `@${alias}`);

/** Lo que escribió una persona: avatar, nombre, cuándo y el texto. */
export function MensajeDe({ nombre, codigo, cuando: iso, nota, children }: { nombre: string; /** `US-…`, para su foto. */ codigo?: string | undefined; cuando?: string | undefined; nota?: string; children: ReactNode }) {
  const iniciales = inicialesDe(nombre);
  return (
    <div className="pn-mensaje">
      <Avatar nombre={nombre} decorativo {...fotoDe(codigo)} {...(iniciales ? { iniciales } : {})} />
      <div>
        <p>
          <b>{nombre}</b>{" "}
          <span className="pn-pequeno pn-tenue">
            {iso && <time dateTime={iso}>{fechaHora(iso)}</time>}
            {nota ? `${iso ? " · " : ""}${nota}` : ""}
          </span>
        </p>
        <p className="pn-cuerpo">{children}</p>
      </div>
    </div>
  );
}

/** Un dato que Clover no deja ver: «teléfono bloqueado»; en rojo mientras falte decidir. El dato completo nunca llega al panel. */
export function DatoBloqueado({ rojo = false, children }: { rojo?: boolean; children: ReactNode }) {
  return (
    <span className={`pn-dato-bloqueado${rojo ? " is-rojo" : ""}`} title="El panel no muestra datos personales completos.">
      <Icono nombre="bloquear" tam={16} />
      {children}
    </span>
  );
}

export interface MensajeEnBurbuja {
  clave: string;
  /** `propia`: a la derecha, en Menta. `aviso`: una línea de Clover, sin burbuja. */
  lado: "ajena" | "propia" | "aviso";
  /** «juanca88 · ganador». */
  autor?: ReactNode;
  cuando: string;
  /** Después de la hora: «sancionado», «oculto». */
  marcas?: string[];
  contenido: ReactNode;
}

/** Conversación en burbujas. El primer mensaje de cada día lleva la fecha; los demás, la hora. */
export function Conversacion({ mensajes }: { mensajes: MensajeEnBurbuja[] }) {
  return (
    <ol className="pn-chat">
      {mensajes.map((m, i) => {
        const antes = mensajes[i - 1];
        const cuandoFue = <time dateTime={m.cuando}>{antes && fecha(antes.cuando) === fecha(m.cuando) ? hora(m.cuando) : fechaCorta(m.cuando)}</time>;
        if (m.lado === "aviso") {
          return (
            <li key={m.clave} className="pn-chat__aviso">
              <Icono nombre="candado" tam={16} />
              <span>
                {m.contenido} {cuandoFue}
              </span>
            </li>
          );
        }
        return (
          <li key={m.clave} className={m.lado === "propia" ? "is-propia" : undefined}>
            <p className="pn-pequeno pn-tenue">
              {m.autor} · {cuandoFue}
              {m.marcas?.map((x) => (
                <span key={x}>
                  {" · "}
                  <b className="pn-fuerte">{x}</b>
                </span>
              ))}
            </p>
            <div className="pn-chat__burbuja">{m.contenido}</div>
          </li>
        );
      })}
    </ol>
  );
}

const DATO: Record<Extract<FragmentoMensaje, { tipo: "enmascarado" }>["clase"], string> = {
  telefono: "teléfono",
  telefono_letras: "teléfono en letras",
  correo: "correo",
  enlace_pago: "enlace de pago",
  tarjeta: "tarjeta",
};

const MARCA: Record<NonNullable<MensajeHilo["resaltado"]>, string> = { reportado: "reportado", sancionado: "sancionado", en_revision: "en revisión" };

/** El hilo de moderación como burbujas: la persona revisada a la izquierda, los demás a la derecha. */
export function burbujasDe(hilo: Hilo): MensajeEnBurbuja[] {
  return hilo.mensajes.map((m) => ({
    clave: m.id,
    lado: m.autor.tipo === "sistema" ? "aviso" : m.lado === "derecha" ? "propia" : "ajena",
    autor:
      m.autor.tipo === "asistente" ? "Asistente (inteligencia artificial)" : m.autor.tipo === "respuesta_automatica" ? `${m.autor.alias} · respuesta automática` : m.autor.tipo === "usuario" ? m.autor.alias : "",
    cuando: m.cuando,
    marcas: [...(m.resaltado ? [MARCA[m.resaltado]] : []), ...(m.oculto ? ["oculto"] : []), ...(m.borrado ? [`borrado el ${fechaCorta(m.borrado)}`] : [])],
    contenido: m.fragmentos.map((f, i) =>
      f.tipo === "enmascarado" ? (
        <DatoBloqueado key={i}>
          {/* Escrito en letras, lo que queda visible no se entiende: basta con decir qué era. */}
          {f.clase === "telefono_letras" ? DATO[f.clase] : `${DATO[f.clase]} ${f.texto}`}
        </DatoBloqueado>
      ) : (
        <span key={i}>{f.texto}</span>
      ),
    ),
  }));
}
