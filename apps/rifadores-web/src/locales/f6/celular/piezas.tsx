'use client';

/**
 * Las piezas de la app de rifadores (`apps/rifadores-movil/src/locales/bloques.tsx`), para la web en celular.
 * Solo se pintan cuando `useCelular()` es cierto; en computador y tableta no salen. Estilos: `estilos/celular-rifa.css`.
 * Los niveles de letra son los de la app: `rwa-h1`, `rwa-h2`, `rwa-h3`, `rwa-cuerpo`, `rwa-fuerte`, `rwa-pie`,
 * `rwa-pief`, `rwa-rotulo`, `rwa-dato` y `rwa-datopie`; `is-2` la pone en gris y `is-verde` en Pino.
 */
import { anchoEnEm } from '@clover/tokens';
import Link from 'next/link';
import { Children, useId, type CSSProperties, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { formatearFecha, formatearPesos, type Rifa } from '@clover/datos-rifadores';
import { Icono, useIdioma } from '@clover/ui-web';
import { Dialogo, MiniaturaPremio, type TonoMiniatura } from '@/locales/kit';
import { MosaicoCombo } from '@/locales/f5/combo-piezas';

/** Traduce lo que sea texto y deja pasar lo demás. */
function useTexto() {
  const { t } = useIdioma();
  return (x: ReactNode): ReactNode => (typeof x === 'string' ? t(x) : x);
}

export function TarjetaApp({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`rwa-tarjeta${className ? ` ${className}` : ''}`}>{children}</div>;
}

/** Tarjeta que agrupa filas, separadas por una línea. `suelta`: sin tarjeta, dentro de una hoja. */
export function GrupoApp({ children, suelta, etiqueta }: { children: ReactNode; suelta?: boolean; etiqueta?: string }) {
  return (
    <ul className={`rwa-grupo${suelta ? ' rwa-grupo--suelta' : ''}`} {...(etiqueta ? { 'aria-label': etiqueta } : {})}>
      {Children.toArray(children).map((h, i) => (
        <li key={i}>{h}</li>
      ))}
    </ul>
  );
}

export interface PropsFilaApp {
  titulo: ReactNode;
  detalle?: ReactNode;
  icono?: NombreIcono;
  /** En lugar del ícono: una foto, un avatar. */
  izquierda?: ReactNode;
  derecha?: ReactNode;
  href?: string;
  alTocar?: (() => void) | undefined;
  /** El título en la familia de marca: el nombre de un premio. */
  marca?: boolean;
  etiqueta?: string;
}

/** Fila con ícono en caja Menta, textos y flecha si se puede tocar. */
export function FilaApp({ titulo, detalle, icono, izquierda, derecha, href, alTocar, marca, etiqueta }: PropsFilaApp) {
  const tx = useTexto();
  const dentro = (
    <>
      {izquierda ?? (icono ? <span className="cl-icono-caja"><Icono nombre={icono} tamano={20} /></span> : null)}
      <span className="rwa-fila__texto">
        <b className={marca ? 'rwa-h3' : 'rwa-fuerte'}>{tx(titulo)}</b>
        {detalle ? <span className="rwa-pie is-2">{tx(detalle)}</span> : null}
      </span>
      {derecha}
      {href || alTocar ? <Icono nombre="adelante" tamano={20} className="rwa-fila__flecha" /> : null}
    </>
  );
  const nombre = etiqueta ? { 'aria-label': String(tx(etiqueta)) } : {};
  if (href) return <Link className="rwa-fila" href={href} {...nombre}>{dentro}</Link>;
  if (alTocar) return <button type="button" className="rwa-fila" onClick={alTocar} {...nombre}>{dentro}</button>;
  return <div className="rwa-fila">{dentro}</div>;
}

/** Título de sección, con lo que va a su derecha y una frase debajo. `arriba`: el aire de más que lleva en la app. */
export function SeccionApp({ titulo, detalle, accion, arriba = 12, children }: { titulo?: string; detalle?: string; accion?: ReactNode; arriba?: number; children?: ReactNode }) {
  const tx = useTexto();
  return (
    <section className="rwa-seccion" style={{ marginTop: arriba }}>
      {titulo ? (
        <div>
          <div className="rwa-seccion__cabeza">
            <h2 className="rwa-h2">{tx(titulo)}</h2>
            {accion}
          </div>
          {detalle ? <p className="rwa-pie is-2">{tx(detalle)}</p> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Enlace subrayado en Pino, de 14, con 44 de alto para tocar. */
export function EnlaceApp({ children, href, alTocar, etiqueta, centrado }: { children: string; href?: string; alTocar?: () => void; etiqueta?: string; centrado?: boolean }) {
  const { t } = useIdioma();
  const props = { className: `rwa-enlace${centrado ? ' is-centrado' : ''}`, ...(etiqueta ? { 'aria-label': t(etiqueta) } : {}) };
  return href ? <Link href={href} {...props}>{t(children)}</Link> : <button type="button" onClick={alTocar} {...props}>{t(children)}</button>;
}

/** Barra de avance en Trébol: 8 de alto, 6 si es `fina`. */
export function ProgresoApp({ valor, fina, etiqueta }: { valor: number; fina?: boolean; etiqueta?: string }) {
  const { t } = useIdioma();
  const v = Math.max(0, Math.min(100, valor));
  return (
    <div className={`rwa-progreso${fina ? ' is-fina' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(v)} {...(etiqueta ? { 'aria-label': t(etiqueta) } : { 'aria-hidden': true })}>
      {/* Lo poco también se alcanza a ver. */}
      <i style={{ width: `${v > 0 ? Math.max(2, v) : 0}%` }} />
    </div>
  );
}

export type EstadoPasoApp = 'hecho' | 'actual' | 'observacion' | 'pendiente';
export interface PasoApp {
  titulo: string;
  estado: EstadoPasoApp;
  fecha?: string | undefined;
  texto?: string | undefined;
  accion?: ReactNode;
}
const HABLADO: Record<EstadoPasoApp, string> = { hecho: 'hecho', actual: 'en curso', observacion: 'con observaciones', pendiente: 'pendiente' };

/** Línea de tiempo: hecho en Trébol con chulo, actual en negro con punto Trébol, pendiente con aro. */
export function LineaApp({ pasos }: { pasos: readonly PasoApp[] }) {
  const { t } = useIdioma();
  return (
    <ol className="rwa-linea">
      {pasos.map((p) => (
        <li key={p.titulo} className={`is-${p.estado}`} {...(p.estado === 'actual' ? { 'aria-current': 'step' as const } : {})}>
          <i aria-hidden="true">{p.estado === 'hecho' ? <Icono nombre="check" tamano={16} /> : p.estado === 'observacion' ? <Icono nombre="alerta" tamano={16} /> : null}</i>
          <div>
            <p className="rwa-fuerte">
              {t(p.titulo)}
              <span className="cl-solo-lector">, {t(HABLADO[p.estado])}</span>
            </p>
            {p.fecha ? <p className="rwa-datopie is-2">{t(p.fecha)}</p> : null}
            {p.texto ? <p className="rwa-pie is-2">{t(p.texto)}</p> : null}
            {p.accion}
          </div>
        </li>
      ))}
    </ol>
  );
}

export interface FilaDato {
  concepto: string;
  valor: ReactNode;
  detalle?: string | undefined;
  fuerte?: boolean;
  extra?: ReactNode;
}

/** Concepto a la izquierda y dato a la derecha, con línea arriba desde la segunda. */
export function FilasDatoApp({ filas }: { filas: readonly FilaDato[] }) {
  const tx = useTexto();
  return (
    <dl className="rwa-datos">
      {filas.map((f) => (
        <div key={f.concepto}>
          <div className="rwa-datos__fila">
            <dt className={f.fuerte ? 'rwa-fuerte' : 'rwa-cuerpo'}>{tx(f.concepto)}</dt>
            <dd className="rwa-dato">{tx(f.valor)}</dd>
          </div>
          {f.detalle ? <p className="rwa-pie is-2">{tx(sinCorte(f.detalle))}</p> : null}
          {f.extra}
        </div>
      ))}
    </dl>
  );
}

/** Que «$» no quede al final de un renglón y la cifra en el siguiente, ni se parta «RF-00142». */
export const sinCorte = (texto: string) => texto.replace(/([$+−-]) (?=[$\d])/g, '$1\u00a0').replace(/(^|\s)(R[FC]|SP)-(?=\d)/g, '$1$2\u2011');

/** Nota con ícono a la izquierda, sin caja. */
export function NotaApp({ icono = 'info', children }: { icono?: NombreIcono; children: string }) {
  const { t } = useIdioma();
  return (
    <p className="rwa-nota rwa-pie">
      <Icono nombre={icono} tamano={20} />
      <span>{t(children)}</span>
    </p>
  );
}

/** Estado de pantalla completa, a la izquierda: caja de 96, título grande, una frase y su acción. */
export function EstadoApp({ icono, titulo, texto, acciones, nivel = 2, error }: { icono: NombreIcono; titulo: string; texto?: string; acciones?: ReactNode; nivel?: 1 | 2; error?: boolean }) {
  const { t } = useIdioma();
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <div className={`rwa-estado${error ? ' is-error' : ''}`} role={error ? 'alert' : undefined}>
      <span className="rwa-estado__icono"><Icono nombre={icono} tamano={32} /></span>
      <Titulo className="rwa-h1">{t(titulo)}</Titulo>
      {texto ? <p className="rwa-cuerpo is-2">{t(texto)}</p> : null}
      {acciones ? <div className="rwa-estado__acciones">{acciones}</div> : null}
    </div>
  );
}

export function ErrorApp({ titulo, texto = 'Revisa tu conexión e intenta de nuevo.', alReintentar, nivel = 2 }: { titulo: string; texto?: string; alReintentar: () => void; nivel?: 1 | 2 }) {
  const { t } = useIdioma();
  return <EstadoApp error nivel={nivel} icono="sin-red" titulo={titulo} texto={texto} acciones={<button type="button" className="cl-btn" onClick={alReintentar}>{t('Reintentar')}</button>} />;
}

/** «Sin conexión…» con «Reintentar» a la derecha. */
export function SinRedApp({ texto, alReintentar }: { texto: string; alReintentar: () => void }) {
  const { t } = useIdioma();
  return (
    <div className="rwa-tarjeta rwa-sinred" role="status">
      <Icono nombre="sin-red" tamano={20} />
      <p className="rwa-pief">{t(texto)}</p>
      <EnlaceApp alTocar={alReintentar}>Reintentar</EnlaceApp>
    </div>
  );
}

/** Miniatura del premio, nombre, sorteo y precio, y en qué va. */
export function EncabezadoRifaApp({ rifa, estado, detalle, tono = 'pino', lado = 64, titulo: Titulo = 'p' }: { rifa: Rifa; estado?: string | undefined; detalle?: string; tono?: TonoMiniatura; lado?: number; titulo?: 'h1' | 'p' }) {
  const { t } = useIdioma();
  return (
    <div className="rwa-encabezado" style={{ '--lado': `${lado}px` } as CSSProperties}>
      {rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} className="rwa-encabezado__foto" /> : <MiniaturaPremio premio={rifa.premio} tono={tono} className="rwa-encabezado__foto" />}
      <div>
        <Titulo className="rwa-h3">{rifa.titulo}</Titulo>
        <p className="rwa-pie is-2">{t(detalle ?? `Sortea el ${formatearFecha(rifa.fechaSorteo)} · ${formatearPesos(rifa.precio)}`)}</p>
        {estado ? <p className="rwa-pief">{t(estado)}</p> : null}
      </div>
    </div>
  );
}

/** Píldora blanca con el enlace y «Copiar» en negro. */
export function PastillaEnlaceApp({ enlace, alCopiar }: { enlace: string; alCopiar: () => void }) {
  const { t } = useIdioma();
  const corto = enlace.replace(/^https?:\/\//, '');
  return (
    <div className="rwa-pastilla">
      <span className="rwa-pief">{corto}</span>
      <button type="button" className="cl-btn cl-btn--compacto" aria-label={`${t('Copiar el enlace')} ${corto}`} onClick={alCopiar}>{t('Copiar')}</button>
    </div>
  );
}

/** Fila con texto, detalle e interruptor a la derecha. */
export function InterruptorApp({ titulo, detalle, activo, alCambiar }: { titulo: string; detalle?: string; activo: boolean; alCambiar: (v: boolean) => void }) {
  const { t } = useIdioma();
  const id = useId();
  return (
    <label className="rwa-fila rwa-fila--interruptor" htmlFor={id}>
      <span className="rwa-fila__texto">
        <b className="rwa-fuerte">{t(titulo)}</b>
        {detalle ? <span id={`${id}-detalle`} className="rwa-pie is-2">{t(detalle)}</span> : null}
      </span>
      <input id={id} type="checkbox" role="switch" className="cl-interruptor" aria-label={t(titulo)} {...(detalle ? { 'aria-describedby': `${id}-detalle` } : {})} checked={activo} aria-checked={activo} onChange={(e) => alCambiar(e.target.checked)} />
    </label>
  );
}

/** Confirmación en tarjeta centrada, como el «Dialogo» de la app: sin X y con los botones apilados, el principal arriba. */
export function DialogoApp({ titulo, texto, alCerrar, acciones, children }: { titulo: string; texto: string; alCerrar: () => void; acciones: ReactNode; children?: ReactNode }) {
  const { t } = useIdioma();
  return (
    <Dialogo abierto sinCerrar alCerrar={alCerrar} titulo={t(titulo)} className="rwa-centro" pie={acciones}>
      <p>{t(texto)}</p>
      {children}
    </Dialogo>
  );
}

/** Hoja que sube desde abajo, con la forma de la app. Los botones van a todo el ancho. */
export function HojaApp({ titulo, alCerrar, children, acciones }: { titulo: string; alCerrar: () => void; children: ReactNode; acciones?: ReactNode }) {
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={titulo} className="rwa-hoja" {...(acciones ? { pie: acciones } : {})}>
      {children}
    </Dialogo>
  );
}

/** Silueta de las pantallas de una rifa: el bloque de color y unas filas. */
export function SiluetaApp({ etiqueta, bloque = 190, filas = 3, seguida }: { etiqueta: string; bloque?: number; filas?: number; /** Sin el título entre el bloque y las filas. */ seguida?: boolean }) {
  const { t } = useIdioma();
  return (
    <div className="rwa-silueta" role="status" aria-label={t(etiqueta)}>
      <span className="cl-esqueleto" style={{ height: bloque, borderRadius: 'var(--cl-esquina-tarjeta)' }} />
      {seguida ? null : <span className="cl-esqueleto" style={{ width: '45%', height: 24, marginTop: 10 }} />}
      {Array.from({ length: filas }, (_, i) => (
        <div key={i}>
          <span className="cl-esqueleto" style={{ flex: 'none', width: 52, height: 52, borderRadius: 'var(--cl-esquina-celda)' }} />
          <div>
            <span className="cl-esqueleto" style={{ width: '80%', height: 16 }} />
            <span className="cl-esqueleto" style={{ width: '50%', height: 12 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Bandeja de vidrio pegada abajo, con los botones principales en columna. Va de última en la página. */
export function DockApp({ children, etiqueta = 'Acción' }: { children: ReactNode; etiqueta?: string }) {
  const { t } = useIdioma();
  return <div className="rwa-dock cl-vidrio cl-vidrio--claro" role="region" aria-label={t(etiqueta)}>{children}</div>;
}

/** Cifra que llena el ancho sin partirse, como la «CifraMonumental» de la app: `numero` es la del boleto y llega a 104; la otra, a 56. */
export function CifraApp({ valor, numero, className = '' }: { valor: string; numero?: boolean; className?: string }) {
  const { t } = useIdioma();
  const texto = numero ? valor : t(valor);
  return (
    <span className="rwa-ancho">
      <b className={`${numero ? 'rwa-numerote' : 'rwa-cifra'}${className ? ` ${className}` : ''}`} style={{ '--rw-em': Math.round(anchoEnEm(texto, numero ? -0.05 : -0.045) * 100) / 100 } as CSSProperties}>
        {texto}
      </b>
    </span>
  );
}
