'use client';

/**
 * Navegación de la web de rifadores (diseño 2026). La monta `Marco`; ninguna pantalla la usa suelta.
 * - Desde 1024: menú lateral de 240 que se contrae a 80 (se recuerda) y barra superior con buscador, asistente, avisos y perfil.
 * - 768 a 1023: cabecera con la firma y barra de vidrio que flota abajo, con Crear al centro.
 * - Menos de 768: cabecera de la app y barra de cinco pestañas.
 * Lo que no está en el menú (preguntas, respuestas automáticas, cuenta bancaria) está en el menú del perfil, en todos los anchos.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { formatearFecha } from '@clover/datos-rifadores';
import { Avatar, BarraPestanas as BarraPestanasSistema, BarraSitio, Boton, BotonIcono, Icono, InsigniaVerificado, LineaResponsable, Logo, MenuSitio, TextoApp, useIdioma, type SeccionSitio, type Traducir } from '@clover/ui-web';
import { useMiFoto } from '@/datos/foto-propia';
import { useDatos } from '@/datos/proveedor';
import { useHidratado } from '@/datos/hidratado';
import { FilaMenu, MenuEmergente } from '../kit/menu';
import { traerIdiomaDeLaCuenta } from '@/idiomas';
import { Avisos } from './avisos';
import { BuscadorRifador } from './buscador';
import { DialogoCerrarSesion } from './cerrar-sesion';
import { DialogoDatosPersonales, DialogoTerminos } from './legales';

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
  | 'ayuda'
  | 'banco'
  | 'pagos'
  | null;

/** Sección del menú que se marca en cada pantalla. */
const SECCION: Record<Exclude<ItemMenu, null>, string> = {
  crear: 'crear',
  inicio: 'inicio',
  rifas: 'rifas',
  videos: 'videos',
  mensajes: 'mensajes',
  preguntas: 'mensajes',
  automaticas: 'mensajes',
  perfil: 'perfil',
  banco: 'perfil',
  pagos: 'pagos',
  asistente: 'asistente',
  historial: 'historial',
  ayuda: 'ayuda',
};
/** En celular solo hay cinco pestañas: las demás secciones cuelgan de una de ellas. */
const PESTANA: Record<Exclude<ItemMenu, null>, 'inicio' | 'mis-rifas' | 'crear' | 'mensajes' | 'perfil'> = {
  inicio: 'inicio',
  rifas: 'mis-rifas',
  crear: 'crear',
  mensajes: 'mensajes',
  preguntas: 'mensajes',
  asistente: 'mensajes',
  perfil: 'perfil',
  videos: 'perfil',
  automaticas: 'perfil',
  historial: 'perfil',
  ayuda: 'perfil',
  banco: 'perfil',
  pagos: 'perfil',
};

export const RUTA_AYUDA = '/historial?estado=soporte';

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

/** Contadores, cupo y ficha del rifador; lo que fije la pantalla manda. */
export function useDatosMenu(fijo?: DatosMenu) {
  const datos = useDatos(async (r) => {
    traerIdiomaDeLaCuenta(r);
    const [inicio, rifador, preguntas] = await Promise.all([r.obtenerInicio(), r.obtenerRifador(), r.listarPreguntas()]);
    return {
      // `null`: el módulo aún no existe en la API; el menú muestra «—».
      mensajes: inicio.mensajesSinLeer,
      preguntas: inicio.preguntasSinResponder !== undefined ? inicio.preguntasSinResponder : preguntas.filter((p) => !p.respuesta).length,
      cupo: inicio.cupo,
      rifador,
    };
  }, []);
  const leido = datos.estado === 'listo' ? datos.datos : null;
  return leido && fijo ? { ...leido, ...fijo, cupo: fijo.cupo ?? leido.cupo } : leido;
}
export type DatosDelMenu = NonNullable<ReturnType<typeof useDatosMenu>>;

/** «Motos del Valle S.A.S.» → «Motos del Valle»: en la barra no cabe la forma jurídica. */
export const nombreCorto = (nombre: string) => nombre.replace(/\s+(S\.?\s?A\.?\s?S\.?|S\.?\s?A\.?|Ltda\.?|E\.?\s?U\.?)$/i, '');

function secciones(mensajes: number | null | undefined, t: Traducir): SeccionSitio[] {
  const todas: SeccionSitio[] = [
    { clave: 'inicio', etiqueta: 'Inicio', icono: 'inicio', href: '/inicio' },
    { clave: 'rifas', etiqueta: 'Mis rifas', icono: 'rifas', href: '/rifas' },
    { clave: 'videos', etiqueta: 'Videos', icono: 'video', href: '/videos' },
    { clave: 'mensajes', etiqueta: 'Mensajes', icono: 'mensajes', href: '/mensajes', ...(mensajes !== undefined ? { insignia: mensajes } : {}) },
    { clave: 'pagos', etiqueta: 'Pagos', icono: 'banco', href: '/pagos' },
    { clave: 'perfil', etiqueta: 'Perfil', icono: 'perfil', href: '/perfil' },
  ];
  return todas.map((s) => ({ ...s, etiqueta: t(s.etiqueta) }));
}

/* --- Menú lateral ---------------------------------------------------------- */

/** Preferencia «menú contraído», recordada entre visitas (localStorage). */
const LLAVE_CONTRAIDO = 'clover-rifadores-menu-contraido';
const ESTRECHO = '(max-width: 1279px)';
const oyentes = new Set<() => void>();
let enMemoria: string | null = null;

function leerContraido(angosto: boolean): boolean {
  let v = enMemoria;
  try {
    v = window.localStorage.getItem(LLAVE_CONTRAIDO);
  } catch {
    /* sin almacenamiento: vale lo de esta visita */
  }
  // Mientras la persona no elija, entre 1024 y 1279 empieza contraído para dejarle espacio a la página.
  return v === null ? angosto || (window.matchMedia?.(ESTRECHO).matches ?? false) : v === '1';
}

function suscribirContraido(avisar: () => void) {
  oyentes.add(avisar);
  const medio = window.matchMedia?.(ESTRECHO);
  medio?.addEventListener?.('change', avisar);
  window.addEventListener('storage', avisar);
  return () => {
    oyentes.delete(avisar);
    medio?.removeEventListener?.('change', avisar);
    window.removeEventListener('storage', avisar);
  };
}

export function guardarContraido(v: boolean) {
  enMemoria = v ? '1' : '0';
  try {
    window.localStorage.setItem(LLAVE_CONTRAIDO, enMemoria);
  } catch {
    /* sin almacenamiento: dura la visita */
  }
  oyentes.forEach((f) => f());
}

/** `angosto`: la página pide el ancho y arranca contraída si la persona no ha elegido. */
export function useMenuContraido(angosto = false): boolean {
  return useSyncExternalStore(suscribirContraido, () => leerContraido(angosto), () => angosto);
}

export function MenuLado({ activo, mensajes, angosto = false, alCrear }: { activo: ItemMenu; mensajes?: number | null | undefined; angosto?: boolean; alCrear: () => void }) {
  const contraido = useMenuContraido(angosto);
  const { t } = useIdioma();
  return (
    <MenuSitio
      className="rw-lado"
      etiqueta={t('Menú del rifador')}
      secciones={secciones(mensajes, t)}
      secundarias={[
        { clave: 'asistente', etiqueta: t('Asistente'), icono: 'asistente', href: '/asistente' },
        { clave: 'historial', etiqueta: t('Historial'), icono: 'historial', href: '/historial' },
        { clave: 'ayuda', etiqueta: t('Ayuda'), icono: 'info', href: RUTA_AYUDA },
      ]}
      activa={activo ? SECCION[activo] : null}
      inicio={{ href: '/inicio', etiqueta: t('Clover, ir a Inicio') }}
      encabezado={
        contraido ? (
          <Boton variante="compra" className="rw-lado__crear" icono="mas" aria-label={t('Crear')} title={t('Crear')} aria-haspopup="dialog" onClick={alCrear} />
        ) : (
          <Boton variante="compra" className="rw-lado__crear" icono="mas" bloque aria-haspopup="dialog" onClick={alCrear}>
            Crear
          </Boton>
        )
      }
      contraido={contraido}
      alContraer={guardarContraido}
      comoEnlace={Link}
    />
  );
}

/* --- Barras de abajo ---------------------------------------------------------- */

/** Barra de vidrio que flota abajo, de 768 a 1023 px. */
export function BarraTableta({ activo, mensajes, alCrear }: { activo: ItemMenu; mensajes?: number | null | undefined; alCrear: () => void }) {
  const { t } = useIdioma();
  const s = secciones(mensajes, t);
  return (
    <BarraSitio
      className="rw-barra-tableta"
      apilada
      aria-label={t('Secciones')}
      secciones={[...s.slice(0, 3), { clave: 'crear', etiqueta: t('Crear'), icono: 'mas', href: '/crear/premio', accion: true, alPresionar: alCrear }, ...s.slice(3)]}
      activa={activo ? SECCION[activo] : null}
      comoEnlace={Link}
    />
  );
}

/** Barra de cinco pestañas, las mismas de la app (menos de 768 px). */
export function BarraPestanas({ activo, mensajes, alCrear }: { activo: ItemMenu; mensajes?: number | null | undefined; alCrear: () => void }) {
  return (
    <BarraPestanasSistema
      className="rw-barra-celular"
      conjunto="rifadores"
      aria-label="Pestañas"
      activa={(activo ? PESTANA[activo] : 'ninguna') as 'inicio'}
      enlaces={{ inicio: '/inicio', 'mis-rifas': '/rifas', mensajes: '/mensajes', perfil: '/perfil' }}
      alCambiar={(clave) => {
        if (clave === 'crear') alCrear();
      }}
      comoEnlace={Link}
      {...(mensajes !== undefined ? { insignias: { mensajes } } : {})}
      fija
    />
  );
}

/* --- Barra superior ---------------------------------------------------------- */

/** Verdadero cuando la página ya bajó: la barra superior pasa a vidrio. */
function useBajo(): boolean {
  const [bajo, setBajo] = useState(false);
  useEffect(() => {
    const ver = () => setBajo(window.scrollY > 8);
    ver();
    window.addEventListener('scroll', ver, { passive: true });
    return () => window.removeEventListener('scroll', ver);
  }, []);
  return bajo;
}

/** Texto del cupo del mes: «Te queda 1 rifa en noviembre». */
export function TextoCupo({ cupo }: { cupo: NonNullable<DatosMenu['cupo']> }) {
  const { idioma, t } = useIdioma();
  const restantes = cupo.maximo - cupo.usadas;
  if (idioma !== 'es')
    return t(
      restantes > 0
        ? `${restantes === 1 ? 'Te queda' : 'Te quedan'} ${restantes} ${restantes === 1 ? 'rifa' : 'rifas'} en ${cupo.mes}`
        : `Ya creaste ${cupo.maximo} rifas en ${cupo.mes}.${cupo.proximaFecha ? ` Podrás crear otra desde el ${formatearFecha(cupo.proximaFecha)}.` : ''}`,
    );
  if (restantes > 0) {
    return (
      <>
        {restantes === 1 ? 'Te queda' : 'Te quedan'} <b>{restantes}</b> {restantes === 1 ? 'rifa' : 'rifas'} en {cupo.mes}
      </>
    );
  }
  return (
    <>
      Ya creaste <b>{cupo.maximo}</b> rifas en {cupo.mes}.
      {cupo.proximaFecha ? (
        <>
          {' '}Podrás crear otra desde el <b>{formatearFecha(cupo.proximaFecha)}</b>.
        </>
      ) : null}
    </>
  );
}

/** El menú del perfil: la ficha, lo que no cabe en el menú y cerrar sesión. */
function MenuPerfil({ datos, celular }: { datos: DatosDelMenu | null; celular?: boolean }) {
  const [saliendo, setSaliendo] = useState(false);
  const nombre = datos ? nombreCorto(datos.rifador.nombre) : 'Tu perfil';
  const miFoto = useMiFoto(datos?.rifador);
  return (
    <>
      <MenuEmergente
        etiqueta="Tu perfil"
        ancho={336}
        boton={(p) => (
          <button type="button" className={celular ? 'rw-sup__perfil rw-sup__perfil--solo' : 'rw-sup__perfil'} aria-label={datos ? `Tu perfil, ${nombre}` : 'Tu perfil'} {...p}>
            <Avatar nombre={nombre} {...(miFoto ? { imagen: miFoto } : {})} rifador decorativo />
            <b>{nombre}</b>
            <Icono nombre="abajo" tamano={16} />
          </button>
        )}
      >
        {datos ? (
          <div className="rw-ficha">
            <p className="rw-ficha__nombre">{datos.rifador.nombre}</p>
            {datos.rifador.verificado ? (
              <p className="rw-ficha__sello">
                <InsigniaVerificado tamano={16} decorativo />
                <TextoApp>Rifador verificado</TextoApp>
              </p>
            ) : null}
            <p className="rw-ficha__cupo">
              <TextoCupo cupo={datos.cupo} />
            </p>
          </div>
        ) : null}
        <FilaMenu icono="perfil" href="/perfil/publico">Perfil público</FilaMenu>
        <FilaMenu icono="video" href="/videos" className="rw-solo-celular">Mis videos</FilaMenu>
        <FilaMenu icono="preguntar" href="/preguntas" {...(datos?.preguntas !== undefined && datos.preguntas !== 0 ? { derecha: <CuentaPreguntas valor={datos.preguntas} /> } : {})}>
          Preguntas
        </FilaMenu>
        <FilaMenu icono="automatica" href="/respuestas-automaticas">Respuestas automáticas</FilaMenu>
        <FilaMenu icono="finanzas" href="/pagos" className="rw-solo-celular">Pagos</FilaMenu>
        <FilaMenu icono="banco" href="/cuenta/banco" {...(datos?.rifador.cuentaBancaria ? { apoyo: `Termina en ${datos.rifador.cuentaBancaria.terminaEn}` } : {})}>
          Cuenta bancaria
        </FilaMenu>
        <FilaMenu icono="ubicacion" href="/cuenta/idioma">Idioma y país</FilaMenu>
        <FilaMenu icono="asistente" href="/asistente" className="rw-solo-celular">Asistente</FilaMenu>
        <FilaMenu icono="historial" href="/historial" className="rw-hasta-1023">Historial y documentos</FilaMenu>
        <FilaMenu icono="info" href={RUTA_AYUDA} className="rw-hasta-1023">Ayuda</FilaMenu>
        <FilaMenu icono="salir" alElegir={() => setSaliendo(true)}>Cerrar sesión</FilaMenu>
      </MenuEmergente>
      <DialogoCerrarSesion abierto={saliendo} alCerrar={() => setSaliendo(false)} />
    </>
  );
}

function CuentaPreguntas({ valor }: { valor: number | null }) {
  if (valor === null) {
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="cl-solo-lector">, sin dato</span>
      </>
    );
  }
  return (
    <>
      {valor}
      <span className="cl-solo-lector"> sin responder</span>
    </>
  );
}

/** Barra superior, desde 768 px. La firma solo se ve en tableta: en escritorio va en el menú. */
export function BarraSuperior({ datos, asistente }: { datos: DatosDelMenu | null; asistente?: { abierto: boolean; alternar: () => void } | undefined }) {
  const bajo = useBajo();
  return (
    <header className={`rw-sup rw-solo-escritorio${bajo ? ' is-bajo cl-vidrio cl-vidrio--pildora cl-vidrio--claro' : ''}`}>
      <Link className="rw-sup__firma" href="/inicio" aria-label="Clover, ir a Inicio">
        <Logo alto={44} alt="" />
      </Link>
      <BuscadorRifador />
      <span className="rw-sup__aire" />
      {asistente ? <BotonIcono icono="asistente" etiqueta="Asistente de Clover" variante="relleno" aria-expanded={asistente.abierto} onClick={asistente.alternar} /> : null}
      <Avisos />
      <MenuPerfil datos={datos} />
    </header>
  );
}

/* --- Celular ------------------------------------------------------------------- */

export interface PropsCabeceraCelular {
  titulo?: string;
  atras?: string | (() => void);
  /** Antes del título: la miniatura del premio. */
  inicio?: ReactNode;
  acciones?: ReactNode;
}

/** Cabecera de celular (56 px). `atras` y `titulo` la vuelven cabecera de paso. */
export function CabeceraCelular({ titulo, atras, inicio, acciones, datos }: PropsCabeceraCelular & { datos: DatosDelMenu | null }) {
  const router = useRouter();
  if (titulo || atras) {
    return (
      <header className="cl-cabecera rw-cabecera rw-solo-celular">
        {atras ? <BotonIcono icono="atras" etiqueta="Atrás" onClick={() => (typeof atras === 'string' ? router.push(atras) : atras())} /> : null}
        {inicio}
        <p className="cl-cabecera__titulo">{titulo}</p>
        {acciones ? <div className="cl-cabecera__acciones">{acciones}</div> : null}
      </header>
    );
  }
  return (
    <header className="cl-cabecera cl-cabecera--marca rw-cabecera rw-solo-celular">
      <Link className="rw-cabecera__firma" href="/inicio" aria-label="Clover, ir a Inicio">
        <Logo alto={40} alt="" />
      </Link>
      <div className="cl-cabecera__acciones">
        {acciones}
        <Avisos />
        <MenuPerfil datos={datos} celular />
      </div>
    </header>
  );
}

const CLAVE_INVITACION = 'clover-rifadores-invitacion-cerrada';

/** Invitación a la app, solo en celular. Se cierra y no vuelve en la visita. */
export function InvitacionApp() {
  const hidratado = useHidratado();
  const [cerrada, setCerrada] = useState(false);
  // sessionStorage solo se lee en el cliente ya hidratado: el servidor no pinta la franja.
  if (!hidratado || cerrada || window.sessionStorage.getItem(CLAVE_INVITACION) === '1') return null;
  return (
    <div className="rw-invitacion rw-solo-celular" role="region" aria-label="Invitación a la app">
      <p>Sigue tus rifas desde la app de Clover.</p>
      <Boton compacto href="#abrir-app">
        Abrir la app
      </Boton>
      <BotonIcono
        icono="cerrar"
        etiqueta="Cerrar la invitación"
        onClick={() => {
          window.sessionStorage.setItem(CLAVE_INVITACION, '1');
          setCerrada(true);
        }}
      />
    </div>
  );
}

/* --- Pie ------------------------------------------------------------------------ */

/** Juego responsable a la izquierda; ayuda, términos y datos a la derecha (en tableta, solo lo primero). */
export function Pie({ sinAyuda }: { sinAyuda?: boolean }) {
  const [abierto, setAbierto] = useState<'terminos' | 'datos' | null>(null);
  const cerrar = () => setAbierto(null);
  return (
    <footer className="rw-pie">
      <LineaResponsable />
      <nav className="rw-pie__enlaces" aria-label="Pie">
        {sinAyuda ? null : <Link href={RUTA_AYUDA}><TextoApp>Ayuda</TextoApp></Link>}
        <button type="button" onClick={() => setAbierto('terminos')}><TextoApp>Términos para rifadores</TextoApp></button>
        <button type="button" onClick={() => setAbierto('datos')}><TextoApp>Datos</TextoApp></button>
      </nav>
      <DialogoTerminos abierto={abierto === 'terminos'} alCerrar={cerrar} />
      <DialogoDatosPersonales abierto={abierto === 'datos'} alCerrar={cerrar} />
    </footer>
  );
}
