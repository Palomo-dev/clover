/** Estados que se repiten en todas las pantallas: cola vacía, detalle sin elegir, cargando, error y páginas de aviso. */
import type { ReactNode } from "react";
import { Icono, type NombreIcono } from "./Icono";
import { param, urlCon, type Parametros } from "./cola";
import { BotonEnlace, EnlaceQuieto, Pagina, type Filtro } from "./marco";

/** Ícono en una caja con la Esquina Ganadora: Menta; gris cuando algo no cargó; `tono="mal"` en rojo suave. */
export function CajaIcono({ nombre, gris = false, grande = false, tono }: { nombre: NombreIcono; gris?: boolean; grande?: boolean; tono?: "mal" }) {
  return (
    <span className={`pn-caja${grande ? " pn-caja--l" : ""}${gris ? " pn-caja--gris" : ""}${tono === "mal" ? " pn-caja--mal" : ""}`} aria-hidden="true">
      <Icono nombre={nombre} tam={grande ? 32 : 24} />
    </span>
  );
}

/** El trébol de Clover en Menta, con una hoja Trébol. Decorativo. */
export function Giro({ lado = 96 }: { lado?: number }) {
  return (
    <svg aria-hidden="true" focusable="false" width={lado} height={lado} viewBox="0 0 96 96" className="pn-giro">
      <g>
        <path d="M44 44H20A20 20 0 1 1 44 20z" />
        <path d="M52 44V20A20 20 0 1 1 76 44z" />
        <path d="M52 52h24A20 20 0 1 1 52 76z" />
      </g>
      <path d="M44 52v24A20 20 0 1 1 20 52z" className="pn-giro__hoja" />
    </svg>
  );
}

/** Dentro de la cola, cuando no hay filas: «Quedaste al día» */
export function ColaVacia({
  titulo,
  texto = "Lo nuevo aparece aquí apenas llegue.",
  icono = "check",
  accion,
}: {
  titulo: string;
  texto?: ReactNode;
  icono?: NombreIcono;
  /** Botón: «Quitar los filtros». */
  accion?: ReactNode;
}) {
  return (
    <div className="pn-vacia" role="status">
      <CajaIcono nombre={icono} />
      <h2 className="cl-h3">{titulo}</h2>
      <p>{texto}</p>
      {accion}
    </div>
  );
}

/** La cola sin filas: porque la búsqueda o los filtros no encuentran nada, o porque ya no queda nada. */
export function ColaSinFilas({
  ruta,
  parametros,
  filtros = [],
  ninguno,
  titulo,
  texto,
}: {
  ruta: string;
  parametros: Parametros;
  filtros?: Filtro[];
  /** «Ningún perfil», «Ninguna rifa». */
  ninguno: string;
  /** Sin búsqueda ni filtros: «Quedaste al día» */
  titulo: string;
  texto?: ReactNode;
}) {
  const q = param(parametros, "q");
  if (q) {
    return (
      <ColaVacia
        icono="buscar"
        titulo={`${ninguno} coincide con «${q}».`}
        texto="Revisa cómo lo escribiste o quita la búsqueda."
        accion={
          <BotonEnlace compacto href={urlCon(ruta, parametros, { q: undefined, pagina: undefined, id: undefined })}>
            Quitar la búsqueda
          </BotonEnlace>
        }
      />
    );
  }
  if (filtros.some((f) => param(parametros, f.nombre))) {
    return (
      <ColaVacia
        icono="filtro"
        titulo={`${ninguno} con estos filtros.`}
        texto="Quita alguno para ver más."
        accion={
          <BotonEnlace compacto href={urlCon(ruta, parametros, { ...Object.fromEntries(filtros.map((f) => [f.nombre, undefined])), pagina: undefined, id: undefined })}>
            Quitar los filtros
          </BotonEnlace>
        }
      />
    );
  }
  return <ColaVacia titulo={titulo} {...(texto ? { texto } : {})} />;
}

/** En el lugar del detalle, cuando no hay nada elegido: «Quedaste al día». */
export function DetalleVacio({ titulo, texto }: { titulo: string; texto?: ReactNode }) {
  return (
    <section className="cl-detalle pn-nada" aria-label="Detalle">
      <Giro />
      <h2 className="cl-h3">{titulo}</h2>
      {texto && <p>{texto}</p>}
    </section>
  );
}

/** Tarjeta a todo el ancho con un mensaje y qué hacer: error, sin permiso, no existe. */
export function TarjetaAviso({
  icono,
  gris = false,
  titulo,
  texto,
  codigo,
  nivel = 2,
  rol,
  children,
}: {
  icono: NombreIcono;
  gris?: boolean;
  titulo: string;
  texto: ReactNode;
  codigo?: string;
  nivel?: 1 | 2;
  rol?: "alert";
  children?: ReactNode;
}) {
  const Titulo = nivel === 1 ? "h1" : "h2";
  return (
    <section className="cl-detalle pn-nada pn-nada--alta" role={rol}>
      <CajaIcono nombre={icono} gris={gris} grande />
      <Titulo className="cl-h2">{titulo}</Titulo>
      <p>{texto}</p>
      {children && <div className="pn-botones">{children}</div>}
      {codigo && <p className="pn-codigo">{codigo}</p>}
    </section>
  );
}

/** «No pudimos cargar los perfiles.» */
export function ErrorCarga({ que, codigo = "ERR-503", hrefReintentar, conTablero = true }: { que: string; codigo?: string; hrefReintentar: string; conTablero?: boolean }) {
  return (
    <TarjetaAviso
      icono="sin-red"
      gris
      rol="alert"
      titulo={`No pudimos cargar ${que}.`}
      texto="Nada se perdió ni cambió. Intenta de nuevo; si sigue igual, pásale este código al equipo técnico."
      codigo={codigo}
    >
      <a className="cl-btn" href={hrefReintentar}>
        Intentar de nuevo
      </a>
      {conTablero && (
        <EnlaceQuieto className="cl-btn cl-btn--secundario" href="/tablero">
          Volver al tablero
        </EnlaceQuieto>
      )}
    </TarjetaAviso>
  );
}

/** Pantalla completa de error, para los `error.tsx`. */
export function ErrorCola({ titulo, que, ruta, codigo, conTablero = true }: { titulo: string; que: string; ruta: string; codigo?: string; conTablero?: boolean }) {
  return (
    <Pagina titulo={titulo}>
      <ErrorCarga que={que} hrefReintentar={ruta} conTablero={conTablero} {...(codigo ? { codigo } : {})} />
    </Pagina>
  );
}

/** Barra gris que late mientras llega el dato. */
export function Hueso({ ancho, alto, radio = 8, arriba = 0 }: { ancho: string; alto: number; radio?: number; arriba?: number }) {
  return <span className="cl-esqueleto" style={{ width: ancho, height: alto, borderRadius: radio, marginTop: arriba }} />;
}

/** Pantalla completa cargando, con la misma forma que tendrá, para los `loading.tsx`. */
export function CargandoCola({ titulo, filas = 8, conDetalle = true }: { titulo: string; filas?: number; conDetalle?: boolean }) {
  const lista = (
    <section className="cl-panel-cola" aria-label={titulo}>
      <div className="pn-hueso-buscar">
        <Hueso ancho="100%" alto={36} radio={999} />
      </div>
      {Array.from({ length: filas }, (_, i) => (
        <div className="pn-hueso-fila" key={i}>
          <div>
            <Hueso ancho="70%" alto={12} />
            <Hueso ancho="48%" alto={10} arriba={7} />
          </div>
          <Hueso ancho="56px" alto={12} />
        </div>
      ))}
    </section>
  );
  return (
    <Pagina
      titulo={titulo}
      marcas={<Hueso ancho="110px" alto={24} radio={999} />}
      pestanas={<Hueso ancho="420px" alto={36} radio={999} />}
      cola={conDetalle ? lista : undefined}
    >
      <p className="cl-solo-lector" role="status">
        Cargando {titulo.toLowerCase()}…
      </p>
      {conDetalle ? (
        <section className="cl-detalle pn-hueso-detalle" aria-hidden="true">
          <Hueso ancho="120px" alto={24} radio={999} />
          <Hueso ancho="52%" alto={28} radio={10} arriba={14} />
          <Hueso ancho="38%" alto={14} arriba={10} />
          <Hueso ancho="40%" alto={44} radio={12} arriba={32} />
          <Hueso ancho="100%" alto={10} radio={999} arriba={14} />
          {["90%", "82%", "88%", "60%"].map((x) => (
            <Hueso key={x} ancho={x} alto={14} arriba={16} />
          ))}
          <Hueso ancho="100%" alto={110} radio={16} arriba={28} />
        </section>
      ) : (
        lista
      )}
    </Pagina>
  );
}
