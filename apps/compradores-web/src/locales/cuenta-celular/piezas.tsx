'use client';

/**
 * Las piezas de la app para cuenta, control, avisos, gustos e idioma en celular (menos de 768): el marco, secciones,
 * filas en una tarjeta, estados al centro, hojas y diálogos. Escritorio y tableta siguen con las suyas.
 * Estilos en `src/estilos/celular-cuenta.css`, con el prefijo «cc-».
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Children, Fragment, cloneElement, isValidElement, useCallback, useEffect, useId, useRef, type ComponentType, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useIdioma } from '@clover/ui-web';
import { EnlaceDocumento } from '@/datos/documentos';
import { traducida } from '@/idiomas';
import { Dialogo, Esqueleto, Icono, Marco } from '@/locales';
import { pegarPesos } from '../cuenta2026/regalo-piezas';
import { useMedia } from '../f1/comun';
import { Avisos } from '../f3/comunes';

const unir = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ');

/** Menos de 768. En el servidor y en las pruebas, falso: ahí va la versión de escritorio. */
export const useCelular = (): boolean => useMedia('(max-width: 767px)');

/** La pantalla de la app en celular y la de siempre en lo demás. Nunca las dos a la vez. */
export function segunPantalla<P extends object>(Celular: ComponentType<P>, Escritorio: ComponentType<P>) {
  return function SegunPantalla(props: P) {
    return useCelular() ? <Celular {...props} /> : <Escritorio {...props} />;
  };
}

/** Traduce, si la página ya está en los tres idiomas (las demás lo dicen arriba y van en español), y no deja que la cifra se separe de su signo. */
export function useTx() {
  const { t } = useIdioma();
  const lista = traducida(usePathname() ?? '');
  return useCallback((x: string) => pegarPesos(lista ? t(x) : x), [t, lista]);
}

/* ---------- Marco ---------- */

export interface PropsMarcoApp {
  titulo?: string;
  subtitulo?: string;
  /** A dónde vuelve, o qué hace. Sin él no hay botón. */
  atras?: string | (() => void);
  /** Pantalla que se abre encima: equis en vez de flecha. */
  cerrar?: boolean;
  acciones?: ReactNode;
  /** Bandeja de vidrio pegada abajo. */
  dock?: ReactNode;
  /** Una sola cosa, al centro. */
  centrada?: boolean;
  /** Deja la barra de pestañas: solo Cuenta y soporte y «Tu control» como raíz. */
  pestanas?: boolean;
  activa?: 'perfil' | 'control' | null;
  /** La línea responsable. */
  pie?: boolean;
  className?: string;
  children: ReactNode;
}

export function MarcoApp({ titulo, subtitulo, atras, cerrar, acciones, dock, centrada, pestanas, activa = 'perfil', pie, className, children }: PropsMarcoApp) {
  const t = useTx();
  return (
    <Marco
      activa={activa}
      {...(pie ? { pie } : {})}
      celular={{ ...(titulo ? { titulo: t(titulo) } : {}), ...(subtitulo ? { subtitulo: t(subtitulo) } : {}), ...(atras ? { atras } : {}), ...(acciones ? { acciones } : {}) }}
      {...(pestanas ? {} : { sinPestanas: true })}
    >
      <div className={unir('cc-pagina', centrada && 'cc-pagina--centrada', Boolean(dock) && 'cc-pagina--dock', cerrar && 'cc-cerrar', className)}>{children}</div>
      {dock && <div className="cc-dock cl-vidrio cl-vidrio--claro">{dock}</div>}
      <Avisos />
    </Marco>
  );
}

/** Botón de la cabecera de la app: círculo blanco con ícono. */
export function BotonCabecera({ icono, etiqueta, href, alTocar }: { icono: NombreIcono; etiqueta: string; href?: string; alTocar?: () => void }) {
  const t = useTx();
  const dentro = <Icono nombre={icono} />;
  return href ? (
    <Link className="cl-btn-icono cl-btn-icono--relleno" href={href} aria-label={t(etiqueta)}>
      {dentro}
    </Link>
  ) : (
    <button type="button" className="cl-btn-icono cl-btn-icono--relleno" aria-label={t(etiqueta)} onClick={alTocar}>
      {dentro}
    </button>
  );
}

/* ---------- Textos ---------- */

/** Título grande de la pantalla y su línea de apoyo. */
export function TituloGrande({ children, detalle, nivel = 1 }: { children: string; detalle?: ReactNode; /** 2 cuando la cabecera ya lleva el título de la página. */ nivel?: 1 | 2 }) {
  const t = useTx();
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <div className="cc-titulo">
      <Titulo className="cc-h1">{t(children)}</Titulo>
      {detalle && <p className="cc-suave">{typeof detalle === 'string' ? t(detalle) : detalle}</p>}
    </div>
  );
}

/** Letra chica en gris. */
export function Aparte({ children, centrado }: { children: ReactNode; centrado?: boolean }) {
  const t = useTx();
  return <p className={unir('cc-aparte', centrado && 'cc-centro')}>{typeof children === 'string' ? t(children) : children}</p>;
}

/** Por qué no se pudo; se anuncia. */
export function Fallo({ children }: { children: string | null | undefined }) {
  const t = useTx();
  if (!children) return null;
  return (
    <p className="cc-fallo" role="alert">
      <Icono nombre="alerta" tam={20} />
      <span>{t(children)}</span>
    </p>
  );
}

/** Enlace verde de la app. */
export function Enlace({ children, href, alTocar, centrado, peligro, etiqueta, deshabilitado }: { children: string; href?: string; alTocar?: () => void; centrado?: boolean; peligro?: boolean; etiqueta?: string; deshabilitado?: boolean }) {
  const t = useTx();
  const clase = unir('cc-enlace', centrado && 'cc-enlace--centrado', peligro && 'cc-enlace--peligro');
  const nombre = etiqueta ? { 'aria-label': t(etiqueta) } : {};
  const dentro = <span>{t(children)}</span>;
  return href ? (
    <Link className={clase} href={href} {...nombre}>
      {dentro}
    </Link>
  ) : (
    <button type="button" className={clase} onClick={alTocar} disabled={deshabilitado} {...nombre}>
      {dentro}
    </button>
  );
}

/* ---------- Botones ---------- */

export type VarianteApp = 'principal' | 'secundario' | 'compra' | 'destructivo' | 'texto';
const VARIANTE: Record<VarianteApp, string | false> = {
  principal: false,
  secundario: 'cl-btn--secundario',
  compra: 'cl-btn--compra',
  destructivo: 'cl-btn--destructivo',
  texto: 'cl-btn--texto',
};

export interface PropsBotonApp {
  children: string;
  variante?: VarianteApp;
  icono?: NombreIcono;
  compacto?: boolean;
  cargando?: boolean;
  deshabilitado?: boolean;
  href?: string;
  /** Marca un teléfono o abre algo de fuera. */
  externo?: boolean;
  /** Descarga un documento: el de ejemplo y su ruta en el servidor. */
  documento?: { ejemplo: string; api: string };
  alTocar?: () => void;
  /** Envía ese formulario. */
  formulario?: string;
  etiqueta?: string;
}

/** Botón de la app: 56 a todo el ancho, o 44 con `compacto`. */
export function Boton({ children, variante = 'principal', icono, compacto, cargando, deshabilitado, href, externo, documento, alTocar, formulario, etiqueta }: PropsBotonApp) {
  const t = useTx();
  const clase = unir('cl-btn', VARIANTE[variante], 'cc-boton', compacto ? 'cl-btn--compacto cc-boton--compacto' : 'cc-boton--bloque');
  const comunes = { className: clase, ...(etiqueta ? { 'aria-label': t(etiqueta) } : {}) };
  const dentro = (
    <>
      {cargando ? <span className="cc-giro" aria-hidden="true" /> : icono && <Icono nombre={icono} tam={20} />}
      <span>{t(children)}</span>
    </>
  );
  if (documento)
    return (
      <EnlaceDocumento {...comunes} {...documento}>
        {dentro}
      </EnlaceDocumento>
    );
  if (href && externo)
    return (
      <a {...comunes} href={href}>
        {dentro}
      </a>
    );
  if (href)
    return (
      <Link {...comunes} href={href}>
        {dentro}
      </Link>
    );
  return (
    <button
      {...comunes}
      type={formulario ? 'submit' : 'button'}
      {...(formulario ? { form: formulario } : {})}
      disabled={deshabilitado}
      aria-disabled={cargando || undefined}
      aria-busy={cargando || undefined}
      onClick={cargando ? undefined : alTocar}
    >
      {dentro}
    </button>
  );
}

/** Botones uno debajo del otro, la principal primero. */
export const Botones = ({ children }: { children: ReactNode }) => <div className="cc-botones">{children}</div>;

/* ---------- Secciones y filas ---------- */

export function Seccion({ titulo, id, detalle, accion, children }: { titulo: string; id?: string; detalle?: ReactNode; accion?: ReactNode; children?: ReactNode }) {
  const t = useTx();
  const propio = useId();
  return (
    <section className="cc-seccion" aria-labelledby={propio} {...(id ? { id } : {})}>
      <div className="cc-seccion__titulo">
        <h2 id={propio} className="cc-h2">
          {t(titulo)}
        </h2>
        {accion}
      </div>
      {detalle && <p className="cc-pie cc-suave">{typeof detalle === 'string' ? t(detalle) : detalle}</p>}
      {children}
    </section>
  );
}

/** Lo que va adentro, sin fragmentos: cada fila es un elemento de la lista. */
const aplanar = (n: ReactNode): ReactNode[] =>
  Children.toArray(n).flatMap((h) => (isValidElement<{ children?: ReactNode }>(h) && h.type === Fragment ? aplanar(h.props.children).map((c) => (isValidElement(c) ? cloneElement(c, { key: `${h.key}${c.key}` }) : c)) : [h]));

/** Filas dentro de una tarjeta blanca, separadas por una línea. */
export function Grupo({ children, className, etiqueta, radios }: { children: ReactNode; className?: string; etiqueta?: string; /** Las filas son opciones de una sola elección. */ radios?: boolean }) {
  const t = useTx();
  const filas = aplanar(children).filter(Boolean);
  const nombre = etiqueta ? { 'aria-label': t(etiqueta) } : {};
  if (radios)
    return (
      <div role="radiogroup" className={unir('cc-grupo', className)} {...nombre}>
        {filas}
      </div>
    );
  return (
    <ul className={unir('cc-grupo', className)} {...nombre}>
      {filas.map((f, i) => (
        <li key={isValidElement(f) && f.key !== null ? f.key : i}>{f}</li>
      ))}
    </ul>
  );
}

export interface PropsFilaApp {
  icono?: NombreIcono;
  /** Caja gris: ya leído, apagado. */
  gris?: boolean;
  /** En vez del ícono en su caja. */
  izquierda?: ReactNode;
  titulo: ReactNode;
  detalle?: ReactNode;
  /** Algo más debajo del detalle. */
  debajo?: ReactNode;
  derecha?: ReactNode;
  sinFlecha?: boolean;
  href?: string;
  alTocar?: () => void;
  /** Documento: el archivo de ejemplo y su ruta en el servidor. */
  documento?: { ejemplo: string; api: string };
  etiqueta?: string;
  /** Abre una hoja. */
  hoja?: boolean;
  id?: string;
  className?: string;
  deshabilitada?: boolean;
}

/** Fila de la app: ícono en su caja, título, detalle y, si lleva a otra parte, la flecha. */
export function Fila({ icono, gris, izquierda, titulo, detalle, debajo, derecha, sinFlecha, href, alTocar, documento, etiqueta, hoja, id, className, deshabilitada }: PropsFilaApp) {
  const t = useTx();
  const lleva = Boolean(href || alTocar || documento);
  const comunes = { className: unir('cc-fila', className), ...(id ? { id } : {}), ...(etiqueta ? { 'aria-label': t(etiqueta) } : {}) };
  const dentro = (
    <>
      {izquierda ?? (icono && <Caja icono={icono} {...(gris ? { gris } : {})} />)}
      <span className="cc-fila__texto">
        <b>{typeof titulo === 'string' ? t(titulo) : titulo}</b>
        {detalle && <small>{typeof detalle === 'string' ? t(detalle) : detalle}</small>}
        {debajo}
      </span>
      {derecha}
      {lleva && !sinFlecha && derecha === undefined && <Icono nombre="adelante" tam={20} />}
    </>
  );
  if (documento)
    return (
      <EnlaceDocumento {...comunes} {...documento}>
        {dentro}
      </EnlaceDocumento>
    );
  if (href)
    return (
      <Link {...comunes} href={href}>
        {dentro}
      </Link>
    );
  if (alTocar)
    return (
      <button type="button" {...comunes} onClick={alTocar} disabled={deshabilitada} {...(hoja ? { 'aria-haspopup': 'dialog' as const } : {})}>
        {dentro}
      </button>
    );
  return <div {...comunes}>{dentro}</div>;
}

export function Caja({ icono, gris }: { icono: NombreIcono; gris?: boolean }) {
  return (
    <span className={unir('cc-caja', gris && 'cc-caja--gris')} aria-hidden="true">
      <Icono nombre={icono} tam={20} />
    </span>
  );
}

/** Fila de una sola elección con el radio a la derecha. */
export function FilaRadio({ texto, detalle, elegida, alTocar, izquierda, deshabilitada, idioma }: { texto: string; detalle?: string; elegida: boolean; alTocar: () => void; izquierda?: ReactNode; deshabilitada?: boolean; idioma?: string }) {
  const t = useTx();
  return (
    <button type="button" role="radio" aria-checked={elegida} className="cc-fila cc-fila--radio" onClick={alTocar} disabled={deshabilitada} {...(idioma ? { lang: idioma } : {})}>
      {izquierda}
      <span className="cc-fila__texto">
        <b>{idioma ? texto : t(texto)}</b>
        {detalle && <small>{t(detalle)}</small>}
      </span>
      <span className="cc-radio" aria-hidden="true" />
    </button>
  );
}

/** Fila con interruptor. La etiqueta entera lo prende y lo apaga. */
export function FilaInterruptor({ icono, titulo, detalle, activo, deshabilitado, alCambiar }: { icono?: NombreIcono; titulo: string; detalle?: string; activo: boolean; deshabilitado?: boolean; alCambiar?: (v: boolean) => void }) {
  const t = useTx();
  const id = useId();
  return (
    <label className={unir('cc-fila cc-fila--interruptor', deshabilitado && 'is-apagada')}>
      {icono && <Caja icono={icono} />}
      <span className="cc-fila__texto">
        <b>{t(titulo)}</b>
        {detalle && <small id={id}>{t(detalle)}</small>}
      </span>
      <input className="cl-interruptor" type="checkbox" role="switch" checked={activo} disabled={deshabilitado} onChange={(e) => alCambiar?.(e.target.checked)} {...(detalle ? { 'aria-describedby': id } : {})} aria-label={t(titulo)} />
    </label>
  );
}

/** Tarjeta blanca suelta. */
export const Tarjeta = ({ children, className }: { children: ReactNode; className?: string }) => <div className={unir('cc-tarjeta', className)}>{children}</div>;

/** Bloque grande de color. */
export const Bloque = ({ tono, children, className }: { tono: 'menta' | 'pino'; children: ReactNode; className?: string }) => <div className={unir('cl-bloque', `cl-bloque--${tono}`, 'cc-bloque', className)}>{children}</div>;

/** Nota con ícono. `menta`: lo que cuida a la persona; si no, tarjeta blanca. */
export function Nota({ icono = 'verificado', menta, children }: { icono?: NombreIcono; menta?: boolean; children: ReactNode }) {
  const t = useTx();
  return (
    <div className={unir('cc-nota', menta && 'cc-nota--menta')}>
      <Icono nombre={icono} tam={20} />
      <p>{typeof children === 'string' ? t(children) : children}</p>
    </div>
  );
}

/** Aviso en línea: ícono en su cuadro, el texto y qué hacer. */
export function AvisoLinea({ icono = 'info', tono = 'info', children, accion }: { icono?: NombreIcono; tono?: 'info' | 'alerta'; children: string; accion?: ReactNode }) {
  const t = useTx();
  return (
    <div className={`cl-aviso cl-aviso--${tono} cc-aviso`} role={tono === 'alerta' ? 'alert' : 'status'}>
      <span className="cl-aviso__icono">
        <Icono nombre={icono} tam={20} />
      </span>
      <div className="cl-aviso__cuerpo">
        <p>{t(children)}</p>
        {accion}
      </div>
    </div>
  );
}

/* ---------- Estados ---------- */

export type TonoCentrado = 'menta' | 'gris' | 'blanca' | 'ambar' | 'negro' | 'trebol';
export interface AccionApp {
  texto: string;
  href?: string;
  alTocar?: () => void;
  variante?: VarianteApp;
  icono?: NombreIcono;
  cargando?: boolean;
}

/** Caja grande, título y qué hacer. La primera acción va en negro y las demás en blanco. */
export function Centrado({ icono, tono = 'menta', titulo, texto, acciones = [], nivel = 1, children }: { icono: NombreIcono; tono?: TonoCentrado; titulo: string; texto?: ReactNode; acciones?: AccionApp[]; /** 2 cuando la cabecera ya lleva el título de la página. */ nivel?: 1 | 2; children?: ReactNode }) {
  const t = useTx();
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <div className="cc-centrado" role="status">
      <span className={`cc-centrado__caja cc-centrado__caja--${tono}`} aria-hidden="true">
        <Icono nombre={icono} tam={48} />
      </span>
      <div className="cc-titulo">
        <Titulo className="cc-h1">{t(titulo)}</Titulo>
        {texto && <p className="cc-suave">{typeof texto === 'string' ? t(texto) : texto}</p>}
      </div>
      {children}
      {acciones.length > 0 && (
        <Botones>
          {acciones.map(({ texto: dice, variante, ...a }, i) => (
            <Boton key={dice} variante={variante ?? (i === 0 ? 'principal' : 'secundario')} {...a}>
              {dice}
            </Boton>
          ))}
        </Botones>
      )}
    </div>
  );
}

/** No cargó: qué pasó y volver a intentar. */
export const NoCargo = ({ titulo, texto = 'Revisa tu conexión e intenta otra vez.', alReintentar, nivel = 2, cargando }: { titulo: string; texto?: string; alReintentar: () => void; nivel?: 1 | 2; cargando?: boolean }) => (
  <Centrado icono="alerta" tono="ambar" titulo={titulo} texto={texto} nivel={nivel} acciones={[{ texto: 'Intentar de nuevo', alTocar: alReintentar, ...(cargando ? { cargando } : {}) }]} />
);

/** Bloques grises mientras carga, con su nombre para el lector de pantalla. */
export function Esperando({ etiqueta, altos }: { etiqueta: string; altos: number[] }) {
  const t = useTx();
  return (
    <div className="cc-espera" role="status" aria-label={t(etiqueta)}>
      {altos.map((alto, i) => (
        <Esqueleto key={i} alto={alto} />
      ))}
    </div>
  );
}


/* ---------- Encima de la pantalla ---------- */

/** El diálogo devuelve el foco a su caja si cambia la función de cerrar: aquí siempre es la misma. */
function useFija(f: () => void): () => void {
  const ultima = useRef(f);
  useEffect(() => {
    ultima.current = f;
  });
  return useCallback(() => ultima.current(), []);
}

/** Hoja que sube desde abajo. `acciones`: botones a todo el ancho, la principal primero. */
export function Hoja({ titulo, alCerrar, acciones, children, className }: { titulo: string; alCerrar: () => void; acciones?: ReactNode; children: ReactNode; className?: string }) {
  const t = useTx();
  const cerrar = useFija(alCerrar);
  return (
    <Dialogo abierto alCerrar={cerrar} titulo={t(titulo)} className={unir('cc-hoja', className)} {...(acciones ? { pie: <Botones>{acciones}</Botones> } : {})}>
      {children}
    </Dialogo>
  );
}

/** Diálogo al centro: título, qué pasa y los botones, la principal primero. */
export function Confirma({ titulo, texto, alCerrar, confirmar, cancelar, children }: { titulo: string; texto?: string; alCerrar: () => void; confirmar: { texto: string; alTocar?: () => void; href?: string; peligro?: boolean; cargando?: boolean; formulario?: string }; cancelar?: { texto: string; alTocar?: () => void; href?: string }; children?: ReactNode }) {
  const t = useTx();
  const cerrar = useFija(alCerrar);
  return (
    <Dialogo
      abierto
      sinCerrar
      alCerrar={cerrar}
      titulo={t(titulo)}
      className="cc-dialogo"
      pie={
        <Botones>
          <Boton
            variante={confirmar.peligro ? 'destructivo' : 'principal'}
            {...(confirmar.href ? { href: confirmar.href } : {})}
            {...(confirmar.alTocar ? { alTocar: confirmar.alTocar } : {})}
            {...(confirmar.cargando ? { cargando: true } : {})}
            {...(confirmar.formulario ? { formulario: confirmar.formulario } : {})}
          >
            {confirmar.texto}
          </Boton>
          {cancelar && (
            <Boton variante="secundario" {...(cancelar.href ? { href: cancelar.href } : { alTocar: cancelar.alTocar ?? alCerrar })}>
              {cancelar.texto}
            </Boton>
          )}
        </Botones>
      }
    >
      {texto && <p>{t(texto)}</p>}
      {children}
    </Dialogo>
  );
}
