import { useId, type HTMLAttributes, type ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { cx } from "../utilidades/cx";

/* ───────────── Detalle ───────────── */

export interface DetalleProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** Una línea bajo el título: «RF-0001 · Motos del Valle S.A.S.». */
  referencia?: ReactNode;
  /** Título del elemento abierto (h2). */
  titulo: ReactNode;
  /** Antes del título: el avatar de la persona o la foto del premio. */
  inicio?: ReactNode;
  /** A la derecha del título: cuándo vence. */
  vence?: { etiqueta: string; valor: ReactNode };
  /** Etiquetas de estado sobre el título. */
  estado?: ReactNode;
  /** Las secciones: `<SeccionDetalle>`, una debajo de otra. */
  children: ReactNode;
  /** Barra fija abajo: normalmente `<Acciones>`. La autoridad no la tiene. */
  acciones?: ReactNode;
}

/** Detalle del elemento elegido (cl-detalle): una sola tarjeta con sus secciones separadas por líneas. */
export function Detalle({ referencia, titulo, inicio, vence, estado, children, acciones, className, ...resto }: DetalleProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cx("cl-detalle", className)} {...resto}>
      <div className="cl-detalle__cabeza">
        {estado && <div className="cl-detalle__estado">{estado}</div>}
        <div className="cl-detalle__titular">
          {inicio}
          <div className="cl-detalle__nombre">
            <h2 id={id} className="cl-h2">
              {titulo}
            </h2>
            {referencia && <p className="cl-detalle__referencia">{referencia}</p>}
          </div>
          {vence && (
            <p className="cl-detalle__vence">
              <span>{vence.etiqueta}</span> <b>{vence.valor}</b>
            </p>
          )}
        </div>
      </div>
      {children}
      {acciones}
    </section>
  );
}

export interface SeccionDetalleProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  titulo?: string;
  /** A la derecha del título: un enlace o un botón compacto. */
  accion?: ReactNode;
  children: ReactNode;
}

/** Sección del detalle (cl-detalle__seccion), separada de la anterior por una línea. */
export function SeccionDetalle({ titulo, accion, children, className, ...resto }: SeccionDetalleProps) {
  return (
    <div className={cx("cl-detalle__seccion", className)} {...resto}>
      {(titulo || accion) && (
        <div className="cl-detalle__encabezado">
          {titulo && <h3 className="cl-h3">{titulo}</h3>}
          {accion}
        </div>
      )}
      {children}
    </div>
  );
}

export interface PliegueProps extends HTMLAttributes<HTMLDetailsElement> {
  /** Lo que se lee cerrado: «5 reglas cumplen». */
  titulo: ReactNode;
  /** A la derecha, en gris: qué hay dentro. */
  detalle?: ReactNode;
  /** Por defecto, un visto. */
  icono?: NombreIcono | null;
  abierto?: boolean;
  children: ReactNode;
}

/** Algo que ya está bien y no hace falta leer (cl-pliegue): una línea que se abre. Funciona sin JavaScript. */
export function Pliegue({ titulo, detalle, icono = "check", abierto = false, children, className, ...resto }: PliegueProps) {
  return (
    <details className={cx("cl-pliegue", className)} open={abierto} {...resto}>
      <summary>
        {icono && <Icono nombre={icono} tamano={16} className="cl-pliegue__icono" />}
        <span className="cl-pliegue__titulo">{titulo}</span>
        {detalle && <span className="cl-pliegue__detalle">{detalle}</span>}
        <Icono nombre="abajo" tamano={16} className="cl-pliegue__flecha" />
      </summary>
      {children}
    </details>
  );
}

/* ───────────── Reglas ───────────── */

export type EstadoRegla = "cumple" | "no-cumple" | "falta";

export interface ReglaPanel {
  clave: string;
  /** «El premio vale al menos el 40 %». */
  texto: string;
  /** Con qué se comprobó: «40 % de $ 80.000.000». */
  detalle?: ReactNode;
  estado: EstadoRegla;
  /** En vez de «Cumple», «No cumple» o «Falta». */
  dice?: ReactNode;
}

const REGLA: Record<EstadoRegla, { texto: string; icono: NombreIcono }> = {
  cumple: { texto: "Cumple", icono: "check" },
  "no-cumple": { texto: "No cumple", icono: "cerrar" },
  falta: { texto: "Falta", icono: "reloj" },
};

/** Lista de reglas revisadas (cl-reglas): cada una dice con palabra si cumple, no cumple o falta. */
export function ListaReglas({ reglas, className, ...resto }: { reglas: readonly ReglaPanel[] } & HTMLAttributes<HTMLUListElement>) {
  return (
    <ul role="list" className={cx("cl-reglas", className)} {...resto}>
      {reglas.map((r) => (
        <li key={r.clave} className={`is-${r.estado}`}>
          <span className="cl-reglas__marca">
            <Icono nombre={REGLA[r.estado].icono} tamano={16} />
          </span>
          <span className="cl-reglas__texto">
            <b>{r.texto}</b>
            {r.detalle && <span>{r.detalle}</span>}
          </span>
          <span className="cl-reglas__estado">{r.dice ?? REGLA[r.estado].texto}</span>
        </li>
      ))}
    </ul>
  );
}

/* ───────────── Sugerencia del asistente ───────────── */

export interface SugerenciaAsistenteProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  titulo: string;
  /** De 0 a 100. */
  confianza?: number;
  /** A la derecha: un botón compacto, «Usar este mensaje». */
  accion?: ReactNode;
  children?: ReactNode;
}

/** Lo que propone el asistente (cl-sugerencia-panel). Nunca decide: lo dice siempre. */
export function SugerenciaAsistente({ titulo, confianza, accion, children, className, ...resto }: SugerenciaAsistenteProps) {
  return (
    <div className={cx("cl-sugerencia-panel", className)} {...resto}>
      <span className="cl-sugerencia-panel__icono">
        <Icono nombre="asistente" tamano={16} />
      </span>
      <div>
        <p className="cl-sugerencia-panel__pie">Sugerencia del asistente{confianza !== undefined && ` · confianza ${confianza} %`}</p>
        <h4 className="cl-h3">{titulo}</h4>
        {children}
        <p className="cl-sugerencia-panel__pie">Decide una persona. Esta sugerencia no cambia el estado.</p>
      </div>
      {accion}
    </div>
  );
}

/* ───────────── Datos ───────────── */

export interface FilaDatos {
  etiqueta: string;
  valor: ReactNode;
  /** Monto, fecha o código: no se parte. */
  mono?: boolean;
  /** Nota bajo el valor: «43,96 % del total emitido». */
  nota?: ReactNode;
}

export interface DatosProps extends HTMLAttributes<HTMLDListElement> {
  filas: FilaDatos[];
  /** Columnas: 3 por defecto. */
  columnas?: 1 | 2 | 3 | 4;
}

/** Pares etiqueta–valor (cl-datos). */
export function Datos({ filas, columnas = 3, className, ...resto }: DatosProps) {
  return (
    <dl className={cx("cl-datos", `cl-datos--${columnas}`, className)} {...resto}>
      {filas.map((f) => (
        <div key={f.etiqueta}>
          <dt>{f.etiqueta}</dt>
          <dd className={cx(f.mono && "cl-dato cl-datos__dato")}>{f.valor}</dd>
          {f.nota && <dd className="cl-datos__nota">{f.nota}</dd>}
        </div>
      ))}
    </dl>
  );
}

/* ───────────── Documentos ───────────── */

export interface DocumentoPanel {
  clave: string;
  /** Nombre visible: «Factura», «Fotos (6)», «Póliza». */
  nombre: string;
  /** «PDF, 2 páginas», «Subida el 28/11/2026». */
  detalle?: string;
  icono?: NombreIcono;
  href?: string;
  alAbrir?: () => void;
}

export interface DocumentosProps extends HTMLAttributes<HTMLUListElement> {
  items: DocumentoPanel[];
}

/** Documentos de un caso (cl-documentos), uno por fila. Se abren si tienen `href` o `alAbrir`. */
export function Documentos({ items, className, ...resto }: DocumentosProps) {
  return (
    <ul role="list" className={cx("cl-documentos", className)} {...resto}>
      {items.map((d) => (
        <li key={d.clave}>
          <Icono nombre={d.icono ?? "documento"} tamano={20} />
          <span className="cl-documentos__nombre">
            {d.nombre}
            {d.detalle && <span> · {d.detalle}</span>}
          </span>
          {d.href ? (
            <a className="cl-btn cl-btn--secundario cl-btn--compacto" href={d.href} aria-label={`Ver ${d.nombre}`}>
              Ver
            </a>
          ) : (
            d.alAbrir && (
              <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" aria-label={`Ver ${d.nombre}`} onClick={d.alAbrir}>
                Ver
              </button>
            )
          )}
        </li>
      ))}
    </ul>
  );
}

/* ───────────── Acciones ───────────── */

export interface AccionesProps extends HTMLAttributes<HTMLDivElement> {
  /** Los botones de decisión (Aprobar, Devolver, Rechazar). */
  children: ReactNode;
  /** Quién lo tiene: «Responsable: Andrea Gómez». Va a la izquierda de los botones. */
  responsable?: ReactNode;
  /** Lo que va encima de los botones: el campo «Motivo». */
  campo?: ReactNode;
  /** Nota bajo los botones: por qué algo está deshabilitado, qué pasa al aprobar. */
  nota?: ReactNode;
}

/** Barra de decisión al pie del detalle (cl-acciones). */
export function Acciones({ children, responsable, campo, nota, className, ...resto }: AccionesProps) {
  return (
    <div role="group" aria-label="Acciones" className={cx("cl-acciones", className)} {...resto}>
      {campo}
      <div className="cl-acciones__botones">
        {responsable && <p className="cl-acciones__responsable">{responsable}</p>}
        {children}
      </div>
      {nota && <p className="cl-pie cl-texto-2 cl-acciones__nota">{nota}</p>}
    </div>
  );
}

/* ───────────── SoloLectura ───────────── */

export interface SoloLecturaProps extends HTMLAttributes<HTMLDivElement> {
  /** Por defecto «Solo lectura». */
  children?: ReactNode;
}

/** Marca de la autoridad de fiscalización (cl-solo-lectura): ve todo, no cambia nada. */
export function SoloLectura({ children = "Solo lectura", className, ...resto }: SoloLecturaProps) {
  return (
    <div className={cx("cl-solo-lectura", className)} {...resto}>
      <Icono nombre="ojo" tamano={16} />
      <span>{children}</span>
    </div>
  );
}
