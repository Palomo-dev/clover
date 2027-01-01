'use client';

/**
 * Las piezas de la app para lo social en celular (menos de 768): mensajes, perfiles, comunidad y grupos.
 * Escritorio y tableta no las usan. Sus estilos están en `src/estilos/celular-social.css`, con el prefijo «cs-».
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type TouchEvent } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useIdioma } from '@clover/ui-web';
import { useSesion } from '@/datos/proveedor';
import { Dialogo, Icono } from '@/locales';
import { useMedia } from '@/locales/f1/comun';
import { DibujoGusto } from '../cuenta2026/gustos';
import { Av, AvGrupo, MenuMas, useEstable, type OpcionMenu } from './comunes';

/** Verdadero en celular. En el servidor y en las pruebas es falso: ahí manda la versión de escritorio. */
export const useCelular = () => useMedia('(max-width: 767px)');

const unir = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ');

/* --- Avatares --------------------------------------------------------------- */

/** «andres.m» → «AM», «juanpa.88» → «J8»: las mismas iniciales de la app. */
export function siglas(nombre: string): string {
  return nombre
    .replace(/S\.A\.S\.?/g, '')
    .split(/[\s._-]+/)
    .filter((p) => p && !/^(de|del|la|las|los|y)$/i.test(p))
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

export type MedidaAvatar = 32 | 40 | 44 | 48 | 64 | 72 | 88 | 96;
const medida = (tam: MedidaAvatar) => ({ '--cs-a': `${tam}px` }) as React.CSSProperties;

export function Avatar({ nombre, tam = 48, rifador, verificado, foto, iniciales, icono, apagado }: { nombre: string; tam?: MedidaAvatar; rifador?: boolean; verificado?: boolean; foto?: string | null; iniciales?: string; icono?: NombreIcono; apagado?: boolean }) {
  return (
    <span className={unir('cs-av', apagado && 'is-apagado')} style={medida(tam)}>
      <Av
        nombre={nombre}
        tam={tam >= 64 ? 96 : 46}
        siglas={iniciales ?? siglas(nombre)}
        imagen={foto ?? null}
        {...(rifador ? { rifador } : {})}
        {...(verificado ? { verificado } : {})}
        {...(icono ? { icono } : {})}
      />
    </span>
  );
}

/** Un grupo: su foto, el dibujo de lo que le gusta o el de personas. */
export function AvatarGrupo({ nombre, categoria, foto, tam = 48 }: { nombre: string; categoria?: string | undefined; foto?: string | undefined; tam?: MedidaAvatar }) {
  return (
    <span className="cs-av" style={medida(tam)}>
      {categoria && !foto ? (
        <span className="cs-av__dibujo" aria-hidden="true">
          <DibujoGusto nombre={categoria} />
        </span>
      ) : (
        <AvGrupo foto={foto} nombre={nombre} tam={tam >= 64 ? 96 : 46} />
      )}
    </span>
  );
}

/* --- Botones ---------------------------------------------------------------- */

/** Círculo blanco de la cabecera; `tinta`, el negro que crea algo. */
export function Circulo({ icono, etiqueta, href, alTocar, tinta, hoja }: { icono: NombreIcono; etiqueta: string; href?: string; alTocar?: () => void; tinta?: boolean; /** Abre una hoja. */ hoja?: boolean }) {
  const { t } = useIdioma();
  const clase = `cl-btn-icono ${tinta ? 'cl-btn-icono--tinta' : 'cl-btn-icono--relleno'} cs-circulo`;
  return href ? (
    <Link className={clase} href={href} aria-label={t(etiqueta)}>
      <Icono nombre={icono} />
    </Link>
  ) : (
    <button type="button" className={clase} aria-label={t(etiqueta)} onClick={alTocar} {...(hoja ? { 'aria-haspopup': 'dialog' as const } : {})}>
      <Icono nombre={icono} />
    </button>
  );
}

export function EnlaceCorto({ href, alTocar, children }: { href?: string; alTocar?: () => void; children: string }) {
  const { t } = useIdioma();
  return href ? (
    <Link className="cs-enlace" href={href}>
      {t(children)}
    </Link>
  ) : (
    <button type="button" className="cs-enlace" onClick={alTocar}>
      {t(children)}
    </button>
  );
}

/* --- Secciones y filas ------------------------------------------------------ */

export function Seccion({ titulo, accion, children }: { titulo: string; accion?: { texto: string; href?: string; alTocar?: () => void } | undefined; children: ReactNode }) {
  const { t } = useIdioma();
  return (
    <section className="cs-seccion">
      <div className="cs-seccion__titulo">
        <h2>{t(titulo)}</h2>
        {accion && (
          <EnlaceCorto {...(accion.href ? { href: accion.href } : {})} {...(accion.alTocar ? { alTocar: accion.alTocar } : {})}>
            {accion.texto}
          </EnlaceCorto>
        )}
      </div>
      {children}
    </section>
  );
}

/** Filas en una tarjeta blanca, separadas por una línea. */
export function Grupo({ children, suelto }: { children: ReactNode; /** Dentro de una hoja: sin tarjeta. */ suelto?: boolean }) {
  return <ul className={unir('cs-grupo', suelto && 'cs-grupo--suelto')}>{children}</ul>;
}

interface PropsFila {
  titulo: string;
  detalle?: ReactNode;
  icono?: NombreIcono;
  izquierda?: ReactNode;
  derecha?: ReactNode;
  sinFlecha?: boolean;
  href?: string | undefined;
  alTocar?: (() => void) | undefined;
}

export function Fila({ titulo, detalle, icono, izquierda, derecha, sinFlecha, href, alTocar }: PropsFila) {
  const { t } = useIdioma();
  const dentro = (
    <>
      {izquierda ?? (icono && <span className="cl-icono-caja"><Icono nombre={icono} tam={20} /></span>)}
      <span className="cs-fila__texto">
        <b>{t(titulo)}</b>
        {detalle && <small>{typeof detalle === 'string' ? t(detalle) : detalle}</small>}
      </span>
      {derecha}
      {(href || alTocar) && !sinFlecha && <Icono nombre="adelante" tam={20} />}
    </>
  );
  return (
    <li>
      {href ? (
        <Link className="cs-fila" href={href}>
          {dentro}
        </Link>
      ) : alTocar ? (
        <button type="button" className="cs-fila" onClick={alTocar}>
          {dentro}
        </button>
      ) : (
        <div className="cs-fila">{dentro}</div>
      )}
    </li>
  );
}

/** Fila que se prende y se apaga. */
export function FilaInterruptor({ titulo, detalle, icono, activo, alCambiar }: { titulo: string; detalle?: string | undefined; icono?: NombreIcono; activo: boolean; alCambiar: (v: boolean) => void }) {
  const { t } = useIdioma();
  return (
    <li>
      <label className="cs-fila">
        {icono && <span className="cl-icono-caja"><Icono nombre={icono} tam={20} /></span>}
        <span className="cs-fila__texto">
          <b>{t(titulo)}</b>
          {detalle && <small>{t(detalle)}</small>}
        </span>
        <input type="checkbox" role="switch" className="cl-interruptor" aria-label={t(titulo)} checked={activo} onChange={(e) => alCambiar(e.target.checked)} />
      </label>
    </li>
  );
}

/** El nombre abre; el botón va aparte. Con dos botones van `abajo`. */
export function FilaConBoton({ avatar, nombre, detalle, href, boton, abajo }: { avatar: ReactNode; nombre: string; detalle?: string | undefined; href?: string; boton?: ReactNode; abajo?: boolean }) {
  const quien = (
    <>
      {avatar}
      <span className="cs-fila__texto">
        <b>{nombre}</b>
        {detalle && <small>{detalle}</small>}
      </span>
    </>
  );
  return (
    <li className={unir('cs-con-boton', abajo && 'cs-con-boton--abajo')}>
      {href ? (
        <Link className="cs-quien" href={href}>
          {quien}
        </Link>
      ) : (
        <div className="cs-quien">{quien}</div>
      )}
      {boton && <span className="cs-con-boton__boton">{boton}</span>}
    </li>
  );
}

/* --- Perfil ------------------------------------------------------------------ */

export function CabezaPerfil({ avatar, nombre, detalle, apagado }: { avatar: ReactNode; nombre: string; detalle?: string | undefined; apagado?: boolean }) {
  return (
    <div className={unir('cs-cabeza', nombre.length > 13 && 'cs-cabeza--largo', apagado && 'is-apagado')}>
      {avatar}
      <div>
        <h1>{nombre}</h1>
        {detalle && <p>{detalle}</p>}
      </div>
    </div>
  );
}

export function Cifras({ cifras, columnas = 3 }: { cifras: { valor: string; texto: string; href?: string }[]; columnas?: 2 | 3 }) {
  const { t } = useIdioma();
  if (cifras.length === 0) return null;
  return (
    <ul className={`cs-cifras cs-cifras--${columnas}`}>
      {cifras.map((c) => {
        const dentro = (
          <>
            <b>{c.valor}</b> <span>{t(c.texto)}</span>
          </>
        );
        return <li key={c.texto}>{c.href ? <Link href={c.href}>{dentro}</Link> : <div>{dentro}</div>}</li>;
      })}
    </ul>
  );
}

/** Lo que le gusta, solo para leer. */
export function ChipsGustos({ gustos }: { gustos: readonly string[] }) {
  return (
    <ul className="cs-gustos">
      {gustos.map((g) => (
        <li key={g}>
          <span aria-hidden="true">
            <DibujoGusto nombre={g} tamano={24} />
          </span>
          {g}
        </li>
      ))}
    </ul>
  );
}

/* --- Notas -------------------------------------------------------------------- */

export function Nota({ children }: { children: ReactNode }) {
  const { t } = useIdioma();
  return <p className="cs-nota">{typeof children === 'string' ? t(children) : children}</p>;
}

/** Letra chica en gris. */
export function Aparte({ children }: { children: string }) {
  const { t } = useIdioma();
  return <p className="cs-aparte">{t(children)}</p>;
}

/** Nota con ícono: blanca o, si cuida a la persona, Menta. Con `titulo`, el aviso de la app. */
export function NotaIcono({ icono, menta, titulo, children }: { icono: NombreIcono; menta?: boolean; titulo?: string; children: string }) {
  const { t } = useIdioma();
  return (
    <div className={unir('cs-nota-icono', menta && 'cs-nota-icono--menta')} role="note">
      <Icono nombre={icono} tam={20} />
      <p>
        {titulo && <b>{t(titulo)}</b>}
        {t(children)}
      </p>
    </div>
  );
}

/* --- Estados ------------------------------------------------------------------- */

/** Caja grande, título y qué hacer, a la izquierda. */
export function Centrado({ icono, titulo, texto, acciones, ambar, nivel = 2 }: { icono: NombreIcono; titulo: string; texto?: string; acciones?: ReactNode; ambar?: boolean; nivel?: 1 | 2 }) {
  const { t } = useIdioma();
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <div className={unir('cs-centrado', ambar && 'cs-centrado--ambar')} role={ambar ? 'alert' : 'status'}>
      <span className="cs-centrado__caja" aria-hidden="true">
        <Icono nombre={icono} tam={48} />
      </span>
      <div>
        <Titulo>{t(titulo)}</Titulo>
        {texto && <p>{t(texto)}</p>}
      </div>
      {acciones && <div className="cs-centrado__acciones">{acciones}</div>}
    </div>
  );
}

export function NoCargo({ titulo, alReintentar }: { titulo: string; alReintentar: () => void }) {
  const { t } = useIdioma();
  return (
    <Centrado
      ambar
      icono="alerta"
      titulo={titulo}
      texto="Revisa tu conexión e intenta otra vez."
      acciones={
        <button type="button" className="cl-btn" onClick={alReintentar}>
          {t('Intentar de nuevo')}
        </button>
      }
    />
  );
}

/** Sin nada que mostrar: ícono, título y texto al centro. */
export function Vacio({ icono, titulo, texto, acciones, nivel = 2 }: { icono: NombreIcono; titulo: string; texto?: string; acciones?: ReactNode; nivel?: 1 | 2 }) {
  const { t } = useIdioma();
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <div className="cs-vacio" role="status">
      <span className="cl-icono-caja cl-icono-caja--l" aria-hidden="true">
        <Icono nombre={icono} tam={32} />
      </span>
      <Titulo>{t(titulo)}</Titulo>
      {texto && <p>{t(texto)}</p>}
      {acciones}
    </div>
  );
}

/** Lo que pide cuenta, sin sesión: invita a ingresar y vuelve aquí. */
export function InvitaAIngresar({ texto, volver }: { texto: string; volver: string }) {
  const { t } = useIdioma();
  return (
    <div className="cs-al-centro">
      <Centrado
        nivel={1}
        icono="perfil"
        titulo="Ingresa a tu cuenta"
        texto={texto}
        acciones={
          <Link className="cl-btn" href={`/ingresar?volver=${encodeURIComponent(volver)}`}>
            {t('Ingresar')}
          </Link>
        }
      />
    </div>
  );
}

export function Esperando({ etiqueta, altos }: { etiqueta: string; altos: number[] }) {
  const { t } = useIdioma();
  return (
    <div className="cs-esperando" role="status" aria-busy="true">
      <span className="cl-oculto">{t(etiqueta)}</span>
      {altos.map((alto, i) => (
        <span key={i} className="cl-esqueleto" style={{ height: alto }} aria-hidden="true" />
      ))}
    </div>
  );
}

/* --- Capas --------------------------------------------------------------------- */

/** Barra de vidrio pegada abajo. La página que la usa no lleva pestañas. */
export function PieFijo({ children }: { children: ReactNode }) {
  return <div className="cs-pie">{children}</div>;
}

/** Hoja que sube, con las opciones en filas. */
export function HojaOpciones({ abierto, alCerrar, titulo, opciones }: { abierto: boolean; alCerrar: () => void; titulo: string; opciones: OpcionMenu[] }) {
  const cerrar = useEstable(alCerrar);
  return (
    <Dialogo abierto={abierto} alCerrar={cerrar} titulo={titulo} className="cs-hoja">
      <Grupo suelto>
        {opciones.map((o) =>
          o.activo === undefined ? (
            <Fila
              key={o.texto}
              icono={o.icono}
              titulo={o.texto}
              {...(o.apoyo ? { detalle: o.apoyo } : {})}
              alTocar={() => {
                alCerrar();
                o.alElegir();
              }}
            />
          ) : (
            <FilaInterruptor key={o.texto} icono={o.icono} titulo={o.texto} detalle={o.apoyo} activo={o.activo} alCambiar={o.alElegir} />
          ),
        )}
      </Grupo>
    </Dialogo>
  );
}

/** El menú «más»: hoja con el nombre de lo que se abrió en celular; en escritorio, el de siempre. */
export function Menu({ titulo, icono = 'mas-opciones', etiqueta = 'Más opciones', opciones, claseCelular, enCelular, ...resto }: Parameters<typeof MenuMas>[0] & { titulo: string; claseCelular?: string; /** Solo en la hoja, después de las demás. */ enCelular?: OpcionMenu[] }) {
  const celular = useCelular();
  const [abierto, setAbierto] = useState(false);
  if (!celular) return <MenuMas icono={icono} etiqueta={etiqueta} opciones={opciones} {...resto} />;
  return (
    <>
      <button type="button" className={claseCelular ?? 'cl-btn-icono cl-btn-icono--relleno cs-circulo'} aria-label={etiqueta} aria-haspopup="dialog" onClick={() => setAbierto(true)}>
        <Icono nombre={icono} />
      </button>
      <HojaOpciones abierto={abierto} alCerrar={() => setAbierto(false)} titulo={titulo} opciones={enCelular ?? opciones} />
    </>
  );
}

/** Vuelve a donde estaba; si llegó por un enlace, a `respaldo`. */
export function useVolver(respaldo: string) {
  const router = useRouter();
  return () => (window.history.length > 1 ? router.back() : router.push(respaldo));
}

/**
 * La sesión de una página que la necesita. En escritorio manda a ingresar; en celular, como en la app, la página
 * se queda e invita (`InvitaAIngresar`) cuando `invitar` es verdadero.
 */
export function useSesionDePagina(ruta: string) {
  const sesion = useSesion();
  const router = useRouter();
  const celular = useCelular();
  const falta = !sesion.cargando && !sesion.comprador;
  useEffect(() => {
    // La consulta se mira aquí: en el primer pintado `celular` todavía es falso.
    const esCelular = window.matchMedia?.('(max-width: 767px)')?.matches ?? false;
    if (falta && !esCelular) router.replace(`/ingresar?volver=${encodeURIComponent(ruta)}`);
  }, [falta, router, ruta]);
  return { ...sesion, celular, invitar: celular && falta };
}

/** Mantener presionado, como en la app (o el clic derecho). El toque que lo abrió no sigue el enlace. */
export function useLargo(alAbrir: () => void) {
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const gesto = useRef<'no' | 'tocando' | 'abrio'>('no');
  const soltar = () => clearTimeout(espera.current);
  useEffect(() => () => clearTimeout(espera.current), []);
  const abrir = () => {
    soltar();
    // El navegador puede avisar por su lado (`contextmenu`) del mismo gesto: se abre una sola vez.
    if (gesto.current === 'abrio') return;
    if (gesto.current === 'tocando') gesto.current = 'abrio';
    alAbrir();
  };
  return {
    onTouchStart: (e: TouchEvent) => {
      soltar();
      gesto.current = 'tocando';
      if (e.touches.length === 1) espera.current = setTimeout(abrir, 350);
    },
    onTouchMove: soltar,
    onTouchEnd: (e: TouchEvent) => {
      soltar();
      if (gesto.current === 'abrio' && e.cancelable) e.preventDefault();
      gesto.current = 'no';
    },
    onTouchCancel: () => {
      soltar();
      gesto.current = 'no';
    },
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
      abrir();
    },
  };
}

/** «Motos del Valle S.A.S.» → «Motos del Valle»: el nombre corto de la app. */
export const sinSociedad = (rifador: string): string => rifador.replace(/\s+S\.?\s?A\.?(\s?S\.?)?$/i, '');
