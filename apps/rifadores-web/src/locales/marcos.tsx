'use client';

/**
 * Marcos de la web del rifador (diseno/rweb/base.md §3, §5.1, §6 y §7).
 * - MarcoEscritorio: navegación, cabecera de 72 y contenido. Nunca hay un ancho sin navegación:
 *   · 1200 px o más: menú lateral de 272 con textos y botón «Cerrar menú» que lo contrae a la franja
 *     de íconos (la elección se recuerda entre visitas). En crear rifa (modo enfoque) siempre franja.
 *   · 768 a 1199 px: franja de íconos de 72 con el nombre al pasar el cursor o enfocar, y botón
 *     «Abrir menú» que abre el menú completo como panel superpuesto (Escape y elegir una opción lo cierran).
 *   · Menos de 768 px: cabecera web de celular (con el mismo panel) y barra inferior de cinco pestañas.
 * - MarcoEntrada: alta sin cuenta (columna negra de 560 + columna blanca).
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import { formatearFecha } from '@clover/datos-rifadores';
import { useDatos } from '@/datos/proveedor';
import { useFocoAtrapado } from './dialogo';
import { Icono } from './icono';
import { PanelAsistente } from './panel-asistente';
import { InsigniaVerificado } from '@clover/ui-web';

export type ItemMenu =
  | 'crear'
  | 'inicio'
  | 'rifas'
  | 'mensajes'
  | 'perfil'
  | 'videos'
  | 'preguntas'
  | 'asistente'
  | 'automaticas'
  | 'historial'
  | 'banco'
  | null;

interface Entrada {
  id: Exclude<ItemMenu, null | 'crear'>;
  ruta: string;
  icono: string;
  texto: string;
  grupo?: string;
}

const ENTRADAS: Entrada[] = [
  { id: 'inicio', ruta: '/inicio', icono: 'inicio', texto: 'Inicio' },
  { id: 'rifas', ruta: '/rifas', icono: 'mis-rifas', texto: 'Mis rifas' },
  { id: 'mensajes', ruta: '/mensajes', icono: 'mensajes', texto: 'Mensajes' },
  { id: 'perfil', ruta: '/perfil', icono: 'perfil', texto: 'Perfil' },
  { id: 'videos', ruta: '/videos', icono: 'video', texto: 'Videos', grupo: 'Contenido' },
  { id: 'preguntas', ruta: '/preguntas', icono: 'preguntar', texto: 'Preguntas' },
  { id: 'asistente', ruta: '/asistente', icono: 'asistente', texto: 'Asistente de Clover', grupo: 'Herramientas' },
  { id: 'automaticas', ruta: '/respuestas-automaticas', icono: 'automatica', texto: 'Respuestas automáticas' },
  { id: 'historial', ruta: '/historial', icono: 'historial', texto: 'Historial y cuenta', grupo: 'Cuenta' },
  { id: 'banco', ruta: '/cuenta/banco', icono: 'banco', texto: 'Datos bancarios' },
];

/** Datos del menú: contadores, cupo y ficha del rifador. */
function useDatosMenu() {
  return useDatos(async (r) => {
    const [inicio, rifador, preguntas] = await Promise.all([r.obtenerInicio(), r.obtenerRifador(), r.listarPreguntas()]);
    return {
      // `null`: el módulo aún no existe en la API; el menú muestra «—».
      mensajes: inicio.mensajesSinLeer,
      preguntas: inicio.preguntasSinResponder !== undefined ? inicio.preguntasSinResponder : preguntas.filter((p) => !p.respuesta).length,
      cupo: inicio.cupo,
      rifador,
    };
  }, []);
}

function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter((p) => /^[A-ZÁÉÍÓÚÑ]/.test(p))
    .slice(0, 2)
    .map((p) => p[0])
    .join('');
}

/**
 * Datos del menú que una variante de pantalla puede fijar (`?estado=nuevo`, `?estado=sin-cupo`):
 * lo que se pase aquí reemplaza lo que trae el repositorio.
 */
export interface DatosMenu {
  /** `null`: sin dato (el módulo aún no existe en la API), se muestra «—». */
  mensajes?: number | null;
  preguntas?: number | null;
  cupo?: { mes: string; usadas: number; maximo: number; proximaFecha?: string };
}

export function MenuLateral({
  activo,
  fijo,
  panel,
  alCerrar,
  alElegir,
  refCerrar,
}: {
  activo: ItemMenu;
  fijo?: DatosMenu;
  /** Panel superpuesto (768–1199 y celular); si no, menú acoplado de escritorio. */
  panel?: boolean;
  /** «Cerrar menú»: contrae el menú acoplado o cierra el panel. */
  alCerrar?: () => void;
  /** Al elegir una opción (el panel se cierra). */
  alElegir?: () => void;
  refCerrar?: Ref<HTMLButtonElement>;
}) {
  const datos = useDatosMenu();
  const leido = datos.estado === 'listo' ? datos.datos : null;
  const d = leido && fijo ? { ...leido, ...fijo, cupo: fijo.cupo ?? leido.cupo } : leido;
  const restantes = d ? d.cupo.maximo - d.cupo.usadas : null;
  return (
    <nav
      id={panel ? 'r-menu-panel' : 'r-menu-completo'}
      className={`cl-menu-lateral ${panel ? 'r-menu-panel' : 'r-nav-completo'}`}
      aria-label="Menú del rifador"
      onClick={(e) => {
        if (alElegir && (e.target as HTMLElement).closest('a')) alElegir();
      }}
    >
      <div className="r-menu-cabeza">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="cl-menu-lateral__logo" src="/marca/clover_horizontal_positivo_sinfondo.svg" alt="Clover" />
        {alCerrar ? (
          <button
            ref={refCerrar}
            className="cl-btn-icono r-boton-menu"
            type="button"
            aria-label="Cerrar menú"
            aria-expanded={true}
            aria-controls={panel ? 'r-menu-panel' : 'r-menu-completo'}
            onClick={alCerrar}
          >
            <Icono nombre={panel ? 'cerrar' : 'atras'} tamano={20} />
          </button>
        ) : null}
      </div>
      <Link className="w-menu__crear" href="/crear/premio" {...(activo === 'crear' ? { 'aria-current': 'page' as const } : {})}>
        <Icono nombre="crear" tamano={20} />
        Crear rifa
      </Link>
      {ENTRADAS.map((e) => (
        <Fragmento key={e.id} grupo={e.grupo}>
          <Link href={e.ruta} {...(activo === e.id ? { 'aria-current': 'page' as const } : {})}>
            <Icono nombre={e.icono} tamano={20} />
            {e.texto}
            {e.id === 'mensajes' && d ? <Cuenta valor={d.mensajes} que="sin leer" nombre="Mensajes sin leer" /> : null}
            {e.id === 'preguntas' && d ? <Cuenta valor={d.preguntas} que="sin responder" nombre="Preguntas sin responder" /> : null}
          </Link>
        </Fragmento>
      ))}
      {d ? (
        <>
          <p className="w-menu__cupo">
            {restantes && restantes > 0 ? (
              <>
                {restantes === 1 ? 'Te queda' : 'Te quedan'} <b>{restantes}</b> {restantes === 1 ? 'rifa' : 'rifas'} en {d.cupo.mes}
              </>
            ) : (
              <>
                Ya creaste <b>{d.cupo.maximo}</b> rifas en {d.cupo.mes}.
                {d.cupo.proximaFecha ? (
                  <>
                    {' '}Podrás crear otra desde el <b>{formatearFecha(d.cupo.proximaFecha)}</b>.
                  </>
                ) : null}
              </>
            )}
          </p>
          <div className="cl-menu-lateral__usuario">
            <span className="cl-avatar cl-avatar--s cl-avatar--rifador" aria-hidden="true">
              {iniciales(d.rifador.nombre)}
            </span>
            <div className="w-menu__nombre">
              {d.rifador.nombre}
              {d.rifador.verificado ? (
                <span>
                  <InsigniaVerificado tamano={16} decorativo />
                  Rifador verificado
                </span>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </nav>
  );
}

function Fragmento({ grupo, children }: { grupo?: string; children: ReactNode }) {
  return (
    <>
      {grupo ? <span className="cl-menu-lateral__grupo cl-rotulo">{grupo}</span> : null}
      {children}
    </>
  );
}

/** Franja de 72 px: crear rifa (modo enfoque), menú contraído y anchos de 768 a 1199. */
export function Riel({
  activo,
  abierto,
  alAbrir,
  refAbrir,
}: {
  activo: ItemMenu;
  /** El menú completo está abierto (para `aria-expanded`). */
  abierto: boolean;
  alAbrir: () => void;
  refAbrir?: Ref<HTMLButtonElement>;
}) {
  const enlace = (e: { id: string; ruta: string; icono: string; texto: string }, actual: boolean) => (
    <Link key={e.id} href={e.ruta} aria-label={e.texto} data-nombre={e.texto} {...(actual ? { 'aria-current': 'page' as const } : {})}>
      <Icono nombre={e.icono} tamano={20} />
    </Link>
  );
  return (
    <nav className="w-riel r-nav-riel" aria-label="Menú del rifador">
      <button
        ref={refAbrir}
        className="r-boton-menu r-riel-boton"
        type="button"
        aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={abierto}
        aria-controls="r-menu-completo r-menu-panel"
        data-nombre={abierto ? 'Cerrar menú' : 'Abrir menú'}
        onClick={alAbrir}
      >
        <Icono nombre="menu" tamano={20} />
      </button>
      {enlace({ id: 'crear', ruta: '/crear/premio', icono: 'crear', texto: 'Crear rifa' }, activo === 'crear')}
      {ENTRADAS.slice(0, 4).map((e) => enlace(e, activo === e.id))}
      <div className="w-riel__pie">{ENTRADAS.slice(4).map((e) => enlace(e, activo === e.id))}</div>
    </nav>
  );
}

/** Pestaña de la barra inferior que corresponde a cada ítem del menú. */
const PESTANA: Record<Exclude<ItemMenu, null>, 'inicio' | 'rifas' | 'crear' | 'mensajes' | 'perfil'> = {
  inicio: 'inicio',
  rifas: 'rifas',
  crear: 'crear',
  mensajes: 'mensajes',
  preguntas: 'mensajes',
  asistente: 'mensajes',
  perfil: 'perfil',
  videos: 'perfil',
  automaticas: 'perfil',
  historial: 'perfil',
  banco: 'perfil',
};

/** Barra inferior de cinco pestañas (menos de 768 px), las mismas de la app. */
/**
 * Contador del menú. `null` = la API aún no tiene ese módulo: se muestra «—» (sin dato), nunca 0.
 * Con 0 o sin cargar no se muestra nada.
 */
function Cuenta({ valor, que, nombre, clase = 'cl-menu-lateral__cuenta' }: { valor: number | null | undefined; que: string; nombre: string; clase?: string }) {
  if (valor === null) {
    return (
      <span className={clase} aria-label={`${nombre}: sin dato`} title="Todavía no hay datos">
        —
      </span>
    );
  }
  if (!valor) return null;
  return (
    <span className={clase} aria-label={`${valor} ${que}`}>
      {valor}
    </span>
  );
}

export function BarraPestanas({ activo, mensajes }: { activo: ItemMenu; mensajes?: number | null }) {
  const actual = activo ? PESTANA[activo] : null;
  const pestanas = [
    { id: 'inicio', ruta: '/inicio', icono: 'inicio', texto: 'Inicio' },
    { id: 'rifas', ruta: '/rifas', icono: 'mis-rifas', texto: 'Mis rifas' },
    { id: 'crear', ruta: '/crear/premio', icono: 'crear', texto: 'Crear' },
    { id: 'mensajes', ruta: '/mensajes', icono: 'mensajes', texto: 'Mensajes' },
    { id: 'perfil', ruta: '/perfil', icono: 'perfil', texto: 'Perfil' },
  ] as const;
  return (
    <nav className="cl-tabbar r-tabbar" aria-label="Pestañas">
      {pestanas.map((p) => (
        <Link key={p.id} href={p.ruta} className={p.id === 'crear' ? 'cl-tabbar__crear' : undefined} {...(actual === p.id ? { 'aria-current': 'page' as const } : {})}>
          {p.id === 'crear' ? (
            <span className="cl-icono-caja" aria-hidden="true">
              <Icono nombre="crear" tamano={20} />
            </span>
          ) : (
            <Icono nombre={p.icono} />
          )}
          <span>{p.texto}</span>
          {p.id === 'mensajes' ? <Cuenta valor={mensajes} que="sin leer" nombre="Mensajes sin leer" clase="r-tabbar__cuenta" /> : null}
        </Link>
      ))}
    </nav>
  );
}

/** Preferencia «menú contraído» en escritorio, recordada entre visitas (localStorage). */
const LLAVE_CONTRAIDO = 'clover-rifadores-menu-contraido';
const avisar = new Set<() => void>();
function leerContraido(): boolean {
  try {
    return window.localStorage.getItem(LLAVE_CONTRAIDO) === '1';
  } catch {
    return false;
  }
}
function suscribirContraido(f: () => void) {
  avisar.add(f);
  window.addEventListener('storage', f);
  return () => {
    avisar.delete(f);
    window.removeEventListener('storage', f);
  };
}
export function guardarContraido(v: boolean) {
  try {
    window.localStorage.setItem(LLAVE_CONTRAIDO, v ? '1' : '0');
  } catch {
    /* sin almacenamiento: dura la visita */
  }
  avisar.forEach((f) => f());
}
export function useMenuContraido(): boolean {
  return useSyncExternalStore(suscribirContraido, leerContraido, () => false);
}

/** Panel superpuesto con el menú completo: foco atrapado, Escape y elegir una opción lo cierran. */
function PanelMenu({ activo, fijo, alCerrar }: { activo: ItemMenu; fijo?: DatosMenu; alCerrar: () => void }) {
  const ref = useFocoAtrapado<HTMLDivElement>(alCerrar);
  return (
    <div className="r-velo-menu" onMouseDown={(e) => e.target === e.currentTarget && alCerrar()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Menú" className="r-panel-menu">
        <MenuLateral activo={activo} panel alCerrar={alCerrar} alElegir={alCerrar} {...(fijo ? { fijo } : {})} />
      </div>
    </div>
  );
}

export interface PropsMarco {
  activo: ItemMenu;
  /** Migas: «Mis rifas / Moto Yamaha MT-03 2027». */
  migas?: ReactNode;
  titulo: ReactNode;
  /** Acciones de la página (máximo una principal en negro). */
  acciones?: ReactNode;
  /** Modo enfoque (crear rifa): riel de 72 en lugar del menú. */
  enfoque?: boolean;
  /** Contenido propio en lugar de `<main class="w-contenido">` (crear rifa, chat). */
  sinContenido?: boolean;
  /** Clase extra para `<main>`. */
  claseContenido?: string;
  /** Lo que va encima de todo (diálogos, paneles). */
  capas?: ReactNode;
  /** En celular (< 768) no se muestra la cabecera de página: la pantalla trae su propio título. */
  sinCabeceraEnMovil?: boolean;
  /** Datos del menú fijados por una variante (contadores, cupo); por defecto, los del repositorio. */
  menu?: DatosMenu;
  /** Campana con punto: hay notificaciones nuevas. */
  avisos?: boolean;
  children: ReactNode;
}

export function MarcoEscritorio({ activo, migas, titulo, acciones, enfoque, sinContenido, claseContenido, capas, sinCabeceraEnMovil, menu, avisos, children }: PropsMarco) {
  const [panel, setPanel] = useState(false);
  const [asistente, setAsistente] = useState(false);
  const contraido = useMenuContraido();
  const ruta = usePathname();
  const datos = useDatosMenu();
  const sinLeer = menu?.mensajes ?? (datos.estado === 'listo' ? datos.datos.mensajes : undefined);
  const refAbrir = useRef<HTMLButtonElement>(null);
  const refCerrar = useRef<HTMLButtonElement>(null);

  /** Botón de la franja: en escritorio (≥ 1200, fuera de crear rifa) expande el menú; si no, abre el panel. */
  const abrir = useCallback(() => {
    const escritorio = typeof window !== 'undefined' && window.matchMedia('(min-width: 1200px)').matches;
    if (escritorio && !enfoque) {
      guardarContraido(false);
      requestAnimationFrame(() => refCerrar.current?.focus());
    } else {
      setPanel(true);
    }
  }, [enfoque]);
  const contraer = useCallback(() => {
    guardarContraido(true);
    requestAnimationFrame(() => refAbrir.current?.focus());
  }, []);
  const cerrarPanel = useCallback(() => setPanel(false), []);

  return (
    <section className={`w-mesa${enfoque ? ' w-mesa--enfoque' : ''}${contraido ? ' r-contraido' : ''}`}>
      {enfoque ? null : <MenuLateral activo={activo} alCerrar={contraer} refCerrar={refCerrar} {...(menu ? { fijo: menu } : {})} />}
      <Riel activo={activo} abierto={panel} alAbrir={abrir} refAbrir={refAbrir} />
      <div className="w-area">
        <CabeceraMovil alMenu={() => setPanel(true)} menuAbierto={panel} {...(avisos ? { avisos } : {})} />
        <header className={`w-cabecera${sinCabeceraEnMovil ? ' r-solo-escritorio' : ''}`}>
          <div className="w-cabecera__texto">
            {migas ? <span className="w-cabecera__migas">{migas}</span> : null}
            <h1 className="w-cabecera__titulo">{titulo}</h1>
          </div>
          <div className="w-cabecera__acciones">
            {acciones}
            <button className={`cl-btn-icono r-solo-escritorio${avisos ? ' w4-campana' : ''}`} type="button" aria-label={avisos ? 'Notificaciones, hay nuevas' : 'Notificaciones'}>
              <Icono nombre="notificaciones" />
            </button>
            {ruta !== '/asistente' ? (
              <button className="cl-btn-icono r-solo-escritorio" type="button" aria-label="Asistente de Clover" aria-expanded={asistente} onClick={() => setAsistente((v) => !v)}>
                <Icono nombre="asistente" />
              </button>
            ) : null}
          </div>
        </header>
        {sinContenido ? (
          <div id="contenido" className="r-contenido-propio" style={{ display: 'contents' }}>
            {children}
          </div>
        ) : (
          <main id="contenido" className={`w-contenido${claseContenido ? ` ${claseContenido}` : ''}`}>
            {children}
          </main>
        )}
        {asistente ? <PanelAsistente alCerrar={() => setAsistente(false)} /> : null}
      </div>
      <BarraPestanas activo={activo} {...(sinLeer !== undefined ? { mensajes: sinLeer } : {})} />
      {panel ? <PanelMenu activo={activo} alCerrar={cerrarPanel} {...(menu ? { fijo: menu } : {})} /> : null}
      {capas}
    </section>
  );
}

/** Cabecera web de celular (< 768 px) con la invitación a la app (base.md §6–§7). */
export function CabeceraMovil({ alMenu, menuAbierto, sinInvitacion, avisos }: { alMenu?: () => void; menuAbierto?: boolean; sinInvitacion?: boolean; avisos?: boolean }) {
  const [invitacion, setInvitacion] = useState(true);
  return (
    <div className="r-solo-movil" style={{ flexDirection: 'column' }}>
      <header className="w-cabecera-movil">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/clover_horizontal_positivo_sinfondo.svg" alt="Clover" />
        <div className="w-cabecera-movil__acciones">
          <button className={`cl-btn-icono${avisos ? ' w4-campana' : ''}`} type="button" aria-label={avisos ? 'Notificaciones, hay nuevas' : 'Notificaciones'}>
            <Icono nombre="notificaciones" />
          </button>
          {alMenu ? (
            <button
              className="cl-btn-icono r-boton-menu"
              type="button"
              aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={!!menuAbierto}
              aria-controls="r-menu-panel"
              onClick={alMenu}
            >
              <Icono nombre="menu" />
            </button>
          ) : null}
        </div>
      </header>
      {invitacion && !sinInvitacion ? <InvitacionApp alCerrar={() => setInvitacion(false)} /> : null}
    </div>
  );
}

export function InvitacionApp({ alCerrar }: { alCerrar: () => void }) {
  return (
    <div className="w-invitacion" role="region" aria-label="Invitación a la app">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/marca/clover_simbolo_positivo.svg" alt="" />
      <p>Sigue tus rifas desde la app de Clover.</p>
      <a className="cl-btn cl-btn--secundario" href="#abrir-app">
        Abrir la app
      </a>
      <button className="cl-btn-icono" type="button" aria-label="Cerrar la invitación" onClick={alCerrar}>
        <Icono nombre="cerrar" tamano={20} />
      </button>
    </div>
  );
}

/** Pasos del alta en la columna negra (base.md §5.1). */
export const PASOS_ALTA = ['Cuenta', 'Identidad', 'Estado', 'Banco'] as const;

/**
 * Alta sin cuenta: columna negra de 560 (marca y pasos) y columna blanca de trabajo.
 * `marca` reemplaza el contenido de la columna negra cuando la pantalla lo pide (R1).
 */
export function MarcoEntrada({ marca, children, claseTrabajo }: { marca: ReactNode; children: ReactNode; claseTrabajo?: string }) {
  return (
    <section className="w-entrada">
      <div className="w-entrada__marca cl-negativo">{marca}</div>
      <div className={`w-entrada__trabajo${claseTrabajo ? ` ${claseTrabajo}` : ''}`}>
        <CabeceraMovil sinInvitacion />
        <main id="contenido">{children}</main>
      </div>
    </section>
  );
}
