'use client';

/**
 * Piezas 2026 que se repiten en el flujo 3: perfiles, mensajes y Asistente. Avatares con insignia, menú de opciones,
 * avisos, confirmaciones, foto pequeña de la rifa y el submenú de ajustes. Estilos en `src/estilos/mensajes.css` y
 * `perfiles.css`. Lo que sirve a toda la web está en `@/locales/kit`.
 */
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { fecha, miles, nivelDe, type Rifa } from '@clover/datos-compradores';
import { fotoEnAncho } from '@clover/tokens/fotos';
import { bajarFotoPropia, esFotoPropia } from '@/datos/foto-propia';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Avatar, InsigniaVerificado, Notificacion, SelloGarantias, useIdioma } from '@clover/ui-web';
import { Dialogo, Icono } from '@/locales';
import { FilaMenu, FotoRifa, MenuEmergente } from '@/locales/kit';
import { useConsulta } from '@/datos/consulta';
import { useHidratado } from '@/datos/hidratado';
import { IconoEntrada, useEntradasAjustes, type EntradaAjustes } from '../cuenta2026/entradas';

export type { EntradaAjustes };

const unir = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ');

/* ------------------------------------------------------------------------- */
/* Avatares, insignia, sello y foto                                          */
/* ------------------------------------------------------------------------- */

export function iniciales(nombre: string): string {
  const partes = nombre
    .replace(/S\.A\.S\.?/i, '')
    .split(/[\s._-]+/)
    .filter((p) => /[a-záéíóúñ]/i.test(p) && !/^(de|del|la|las|los|y)$/i.test(p));
  const a = partes[0]?.charAt(0) ?? '';
  const b = partes[1]?.charAt(0) ?? partes[0]?.charAt(1) ?? '';
  return `${a}${b}`.toUpperCase();
}

/** Insignia de rifador verificado (sello ondulado de @clover/ui-web). Sola dice «Rifador verificado»; decorativa si el texto al lado ya lo dice. */
export function Insignia({ tam = 16, decorativo = false }: { tam?: 16 | 18 | 20 | 24 | 40; decorativo?: boolean }) {
  return <InsigniaVerificado tamano={tam} decorativo={decorativo} />;
}

export type TamAvatar = 32 | 36 | 40 | 42 | 46 | 52 | 76 | 96 | 112 | 120;

/** Un grupo: su foto o el dibujo. La foto solo se entrega con sesión: se baja con el repositorio y, mientras llega, va el dibujo. */
export function AvGrupo({ foto, nombre, tam, apagado }: { foto?: string | undefined; nombre: string; tam: TamAvatar; apagado?: boolean }) {
  const c = useConsulta(async (r) => (foto ? URL.createObjectURL((await r.descargar(fotoEnAncho(foto, 320))).contenido) : null), [foto]);
  const lista = c.estado === 'listo' ? c.datos : null;
  return <Av nombre={nombre} tam={tam} {...(apagado ? { apagado } : {})} {...(lista ? { imagen: lista } : { icono: 'usuarios' as const })} />;
}

interface PropsAv {
  nombre: string;
  tam: TamAvatar;
  rifador?: boolean;
  verificado?: boolean;
  icono?: NombreIcono;
  imagen?: string | null;
  siglas?: string;
  apagado?: boolean;
}

/** La foto propia se baja con la sesión: puede estar oculta para los demás. Mientras llega se ven las iniciales. */
function AvPropio({ imagen, ...resto }: PropsAv & { imagen: string }) {
  const c = useConsulta((r) => bajarFotoPropia(r, imagen), [imagen]);
  return <Av {...resto} imagen={c.estado === 'listo' ? c.datos : null} />;
}

/** Avatar decorativo con el tamaño del tablero; el nombre siempre va escrito al lado. `icono` para grupos y canales. */
export function Av(props: PropsAv) {
  const { nombre, tam, rifador, verificado, icono, imagen, siglas, apagado } = props;
  if (!icono && esFotoPropia(imagen)) return <AvPropio {...props} imagen={imagen} />;
  const clase = unir('cw-av', `cw-av--${tam}`, apagado && 'is-apagado');
  return (
    <span className="cw-av-caja" aria-hidden="true">
      {icono ? (
        <span className={unir('cl-avatar', rifador && 'cl-avatar--rifador', clase)}>
          <Icono nombre={icono} tam={tam > 60 ? 32 : 20} />
        </span>
      ) : (
        <Avatar className={clase} nombre={nombre} iniciales={siglas ?? iniciales(nombre)} decorativo {...(rifador ? { rifador } : {})} {...(imagen ? { imagen } : {})} />
      )}
      {verificado && (
        <span className="cw-av__sello">
          <InsigniaVerificado tamano={tam > 60 ? 24 : 16} decorativo />
        </span>
      )}
    </span>
  );
}

export function AvatarAsistente({ tam = 46 }: { tam?: 32 | 36 | 42 | 46 }) {
  return (
    <span className={`cl-avatar cw-av cw-av--${tam} cw-av--asistente`} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/marca/clover_simbolo_negativo_sinfondo.svg" alt="" />
    </span>
  );
}

/** El sello de la rifa sale de sus datos (`nivelDe`): el mismo en toda la web. */
export function Sello({ rifa }: { rifa: Rifa }) {
  return <SelloGarantias nivel={nivelDe(rifa)} />;
}

/** Foto cuadrada de la rifa con la esquina recta. */
export function FotoMini({ rifa, tam = 48 }: { rifa: Pick<Rifa, 'portada' | 'categoria'> | undefined; tam?: 48 | 56 | 88 | 96 }) {
  return (
    <span className={`cw-fmini cw-fmini--${tam}`} aria-hidden="true">
      {rifa && <FotoRifa rifa={rifa} chica />}
    </span>
  );
}

/** Cierra una frase con un nombre sin repetir el punto de «S.A.S.». */
export const conPunto = (frase: string) => (frase.endsWith('.') ? frase : `${frase}.`);

export const miembrosDe = (n: number) => `${miles(n)} ${n === 1 ? 'miembro' : 'miembros'}`;

/** «Sortea el 15/01/2027», o «Sorteo 15/01/2027» si ya no está en venta. */
export const sorteaEl = (r: Pick<Rifa, 'fechaSorteo' | 'estado'>) => `${r.estado === 'en_venta' ? 'Sortea el' : 'Sorteo'} ${fecha(r.fechaSorteo)}`;

/* ------------------------------------------------------------------------- */
/* Avisos: abajo al centro; los de error se quedan hasta cerrarlos           */
/* ------------------------------------------------------------------------- */

export type TipoAviso = 'exito' | 'info' | 'error';
interface AvisoVivo {
  id: number;
  texto: string;
  tipo: TipoAviso;
}

let avisos: AvisoVivo[] = [];
let siguiente = 1;
const oyentes = new Set<() => void>();
const emitir = () => oyentes.forEach((o) => o());

/** Muestra un aviso. Éxito e información se van solos a los 5 s. */
export function avisar(texto: string, tipo: TipoAviso = 'exito') {
  const id = siguiente++;
  avisos = [...avisos.filter((a) => a.texto !== texto), { id, texto, tipo }].slice(-2);
  emitir();
  if (tipo !== 'error') window.setTimeout(() => quitarAviso(id), 5000);
}

export function quitarAviso(id: number) {
  avisos = avisos.filter((a) => a.id !== id);
  emitir();
}

const sinAvisos: AvisoVivo[] = [];

/** Lugar de los avisos. Va una sola vez por página. */
export function Avisos() {
  const hidratado = useHidratado();
  const lista = useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => avisos,
    () => sinAvisos,
  );
  if (!hidratado) return null;
  return createPortal(
    <div className="cw-aviso cw-avisos cl-app" aria-live="polite">
      {lista.map((a) =>
        a.tipo === 'error' ? (
          <div key={a.id} className="cw-aviso-error" role="alert">
            <Icono nombre="alerta" />
            <p>{a.texto}</p>
            <button type="button" className="cl-btn-icono" aria-label="Cerrar aviso" onClick={() => quitarAviso(a.id)}>
              <Icono nombre="cerrar" tam={20} />
            </button>
          </div>
        ) : (
          <Notificacion key={a.id} icono={a.tipo === 'info' ? 'info' : 'check'} alCerrar={() => quitarAviso(a.id)}>
            {a.texto}
          </Notificacion>
        ),
      )}
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------------- */
/* Compartir: el del navegador si existe; si no, copia el enlace             */
/* ------------------------------------------------------------------------- */

export async function compartir(ruta: string, titulo: string) {
  const url = new URL(ruta, window.location.origin).toString();
  const nav = window.navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (typeof nav.share === 'function') {
    try {
      await nav.share({ title: titulo, url });
      return;
    } catch {
      /* la persona canceló: no pasa nada */
      return;
    }
  }
  await copiar(url);
}

export async function copiar(texto: string, aviso = 'Copiamos el enlace.') {
  try {
    await window.navigator.clipboard.writeText(texto);
  } catch {
    /* sin permiso de portapapeles: igual avisamos con el enlace a la vista */
  }
  avisar(aviso);
}

export function puedeCompartir(): boolean {
  return typeof window !== 'undefined' && typeof (window.navigator as { share?: unknown }).share === 'function';
}

/* ------------------------------------------------------------------------- */
/* Menú de opciones, sobre el del kit                                        */
/* ------------------------------------------------------------------------- */

export interface OpcionMenu {
  texto: string;
  icono: NombreIcono;
  apoyo?: string;
  /** Con esta prop la fila lleva un interruptor y no cierra el menú (Silenciar). */
  activo?: boolean;
  alElegir: () => void;
}

export function MenuMas({
  etiqueta = 'Más opciones',
  opciones,
  icono = 'mas-opciones',
  clase = 'cl-btn-icono',
  className,
  lado = 'derecha',
  ancho = 288,
  contenido,
}: {
  etiqueta?: string;
  opciones: OpcionMenu[];
  icono?: NombreIcono;
  /** Clase del botón. */
  clase?: string;
  className?: string;
  lado?: 'derecha' | 'izquierda';
  ancho?: 240 | 288 | 336;
  /** Contenido del botón en lugar del ícono (una fila de miembro). */
  contenido?: ReactNode;
}) {
  // Sin espacio debajo (barra de escribir, última fila), el menú sube.
  const [sube, setSube] = useState(false);
  return (
    <MenuEmergente
      etiqueta={etiqueta}
      lado={lado}
      ancho={ancho}
      className={unir('cw-menu3', sube && 'cw-menu3--sube', className)}
      boton={(p) => (
        <button
          type="button"
          className={clase}
          aria-label={contenido ? undefined : etiqueta}
          {...p}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const alto = opciones.length * 60 + 32;
            setSube(r.bottom + alto > window.innerHeight && r.top > alto);
            p.onClick();
          }}
        >
          {contenido ?? <Icono nombre={icono} tam={20} />}
        </button>
      )}
    >
      {opciones.map((o) =>
        o.activo === undefined ? (
          <FilaMenu key={o.texto} icono={o.icono} apoyo={o.apoyo} alElegir={o.alElegir}>
            {o.texto}
          </FilaMenu>
        ) : (
          <label key={o.texto} className="cw-pop__fila cw-pop__fila--interruptor">
            <span className="cw-pop__icono">
              <Icono nombre={o.icono} tam={20} />
            </span>
            <span className="cw-pop__texto">
              <b>{o.texto}</b>
              {o.apoyo && <small>{o.apoyo}</small>}
            </span>
            <input type="checkbox" role="switch" className="cl-interruptor" aria-label={o.texto} checked={o.activo} onChange={o.alElegir} />
          </label>
        ),
      )}
    </MenuEmergente>
  );
}

/* ------------------------------------------------------------------------- */
/* Diálogos                                                                  */
/* ------------------------------------------------------------------------- */

/**
 * Función estable que siempre llama a la última versión. `Dialogo` vuelve a enfocar cuando
 * cambia `alCerrar`; con esto el foco no salta mientras se escribe.
 */
export function useEstable<A extends unknown[], R>(f: (...a: A) => R): (...a: A) => R {
  const ref = useRef(f);
  useLayoutEffect(() => {
    ref.current = f;
  });
  return useCallback((...a: A) => ref.current(...a), []);
}

/** Pregunta corta de 480: título, qué pasa y dos botones. `peligro` cuando algo se pierde. */
export function Confirmar({
  abierto,
  alCerrar,
  titulo,
  texto,
  children,
  confirmar,
  cancelar = 'Cancelar',
  ocupado,
  peligro,
}: {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  texto?: ReactNode;
  children?: ReactNode;
  confirmar: { texto: string; alElegir: () => void };
  cancelar?: string;
  ocupado?: boolean;
  peligro?: boolean;
}) {
  const cerrar = useEstable(alCerrar);
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={cerrar}
      titulo={titulo}
      className="cw-dialogo--480"
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={alCerrar}>
            {cancelar}
          </button>
          <button type="button" className={unir('cl-btn', peligro && 'cl-btn--destructivo')} onClick={confirmar.alElegir} disabled={ocupado}>
            {confirmar.texto}
          </button>
        </>
      }
    >
      {texto && <p>{texto}</p>}
      {children}
    </Dialogo>
  );
}

/** Diálogo del kit con el `alCerrar` estable. */
export function Modal({
  abierto,
  alCerrar,
  titulo,
  children,
  pie,
  ancho = 520,
}: {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  children: ReactNode;
  pie?: ReactNode;
  ancho?: 480 | 520 | 540 | 680;
}) {
  const cerrar = useEstable(alCerrar);
  return (
    <Dialogo abierto={abierto} alCerrar={cerrar} titulo={titulo} pie={pie} ancho={ancho === 680} {...(ancho === 480 || ancho === 540 ? { className: `cw-dialogo--${ancho}` } : {})}>
      {children}
    </Dialogo>
  );
}

/** Renglón con ícono que abre algo (diálogo «Nuevo», «Lo que hace y lo que no»). */
export function FilaOpcion({ icono, titulo, apoyo, href, alElegir }: { icono: NombreIcono; titulo: string; apoyo?: string; href?: string; alElegir?: () => void }) {
  const dentro = (
    <>
      <span className="cw-pop__icono">
        <Icono nombre={icono} tam={20} />
      </span>
      <span className="cw-pop__texto">
        <b>{titulo}</b>
        {apoyo && <small>{apoyo}</small>}
      </span>
      <Icono nombre="adelante" tam={20} />
    </>
  );
  return href ? (
    <Link className="cw-pop__fila cw-fila-opcion" href={href} onClick={alElegir}>
      {dentro}
    </Link>
  ) : (
    <button type="button" className="cw-pop__fila cw-fila-opcion" onClick={alElegir}>
      {dentro}
    </button>
  );
}

/* ------------------------------------------------------------------------- */
/* Submenú de ajustes (C21, C23)                                             */
/* ------------------------------------------------------------------------- */

/** Columna de 220 en escritorio y fila de chips en tableta y celular. */
export function SubnavAjustes({
  activa,
  alSalir,
}: {
  activa: EntradaAjustes;
  /** Si hay cambios sin guardar: recibe la ruta y decide (C23). */
  alSalir?: (href: string) => boolean;
}) {
  const { t } = useIdioma();
  const entradas = useEntradasAjustes();
  const menu = useRef<HTMLElement>(null);
  // En celular el submenú se desplaza de lado: la entrada activa queda a la vista.
  useEffect(() => {
    const nav = menu.current;
    const enlace = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && enlace) nav.scrollLeft = enlace.offsetLeft - (nav.clientWidth - enlace.offsetWidth) / 2;
  }, [activa]);
  return (
    <nav ref={menu} className="cw-ajustes__menu" aria-label={t('Ajustes de perfil')}>
      {entradas.map((e) => (
        <Link
          key={e.id}
          href={e.href}
          aria-current={e.id === activa ? 'page' : undefined}
          onClick={(ev) => {
            if (alSalir && e.id !== activa && !alSalir(e.href)) ev.preventDefault();
          }}
        >
          <IconoEntrada nombre={e.icono} />
          {t(e.texto)}
        </Link>
      ))}
    </nav>
  );
}
