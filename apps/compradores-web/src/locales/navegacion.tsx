'use client';

/**
 * Navegación de la web de compradores (diseño 2026). Cada ancho tiene la suya y ninguna esconde las cinco secciones:
 * - Desde 1024: menú lateral de 240 que se contrae a 80 (lo recuerda) y barra superior con buscador, avisos y perfil.
 * - 768 a 1023: cabecera corta con la firma y el buscador, y barra de vidrio que flota abajo.
 * - Menos de 768: cabecera de la app y barra de cinco pestañas.
 * Las monta `Marco`; ninguna pantalla las usa sueltas.
 */
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { BarraPestanas as BarraPestanasSistema, BarraSitio, Buscador, Avatar, MenuSitio, useIdioma, type SeccionSitio, type Traducir } from '@clover/ui-web';
import { useHidratado, useSesion } from '@/datos/proveedor';
import { useConsulta } from '@/datos/consulta';
import { useControl, useExcluida } from '@/datos/control';
import { Firma, Icono, Responsable } from './basicos';
import { FilaMenu, MenuEmergente } from './kit/menu';
import { BotonCiudad } from './compra2026/lugar';
import { IconoLugar } from './compra2026/iconos';
import { CampanaAvisos, EnlaceAvisos } from './cuenta2026/avisos';
import { alLeer } from './f3/leidos';
import { useTextoRegion } from '@/idiomas';

export type Pestana = 'descubrir' | 'rifas' | 'boletos' | 'mensajes' | 'control' | 'perfil' | 'verificar' | null;

interface PropsNavegacion {
  activa: Pestana;
  /** Mensajes sin leer (`useNoLeidos`). */
  noLeidos?: number;
  /** Sobre negro: solo Descubrir. */
  oscuro?: boolean;
}

/** No leídos de Mensajes. Se vuelve a contar al cambiar de ruta y cada vez que el chat abierto trae algo (eso lo marca leído). */
export function useNoLeidos(): number {
  const { comprador } = useSesion();
  const activo = Boolean(comprador);
  const ruta = usePathname();
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => alLeer(() => setVuelta((v) => v + 1)), []);
  const c = useConsulta(
    async (repo) => (activo ? (await repo.conversaciones()).reduce((s, x) => s + x.noLeidos, 0) : 0),
    [activo, ruta, vuelta],
  );
  // Mientras vuelve a contar se queda el número anterior, sin parpadear.
  const [ultimo, setUltimo] = useState(0);
  if (c.estado === 'listo' && c.datos !== ultimo) setUltimo(c.datos);
  return activo ? (c.datos ?? ultimo) : 0;
}

/** Ruta de una sección: para el visitante, Boletos, Mensajes y Perfil pasan por ingresar y vuelven ahí. */
function rutaSeccion(href: string, conSesion: boolean): string {
  if (conSesion || href === '/descubrir' || href === '/rifas') return href;
  return `/ingresar?volver=${encodeURIComponent(href)}`;
}

/** Con la autoexclusión activa no hay rifas ni Descubrir: quedan los boletos, los mensajes, «Tu control» y el perfil. */
function secciones(conSesion: boolean, excluida: boolean, noLeidos: number, t: Traducir): SeccionSitio[] {
  if (excluida)
    return [
      { clave: 'boletos', etiqueta: t('Boletos'), icono: 'boleto', href: '/boletos' },
      { clave: 'mensajes', etiqueta: t('Mensajes'), icono: 'mensajes', href: '/mensajes', insignia: noLeidos },
      { clave: 'control', etiqueta: t('Tu control'), icono: 'reloj', href: '/perfil/control' },
      { clave: 'perfil', etiqueta: t('Perfil'), icono: 'perfil', href: '/perfil' },
    ];
  return [
    { clave: 'descubrir', etiqueta: t('Descubrir'), icono: 'descubrir', href: '/descubrir' },
    { clave: 'rifas', etiqueta: t('Rifas'), icono: 'rifas', href: '/rifas' },
    { clave: 'boletos', etiqueta: t('Boletos'), icono: 'boleto', href: rutaSeccion('/boletos', conSesion) },
    { clave: 'mensajes', etiqueta: t('Mensajes'), icono: 'mensajes', href: rutaSeccion('/mensajes', conSesion), insignia: noLeidos },
    { clave: 'perfil', etiqueta: t('Perfil'), icono: 'perfil', href: rutaSeccion('/perfil', conSesion) },
  ];
}

/** A dónde lleva la firma. */
const inicioDe = (excluida: boolean) => (excluida ? { href: '/boletos', etiqueta: 'Clover, ir a Boletos' } : { href: '/descubrir', etiqueta: 'Clover, ir a Descubrir' });

const asistente = (conSesion: boolean) => rutaSeccion('/mensajes/asistente', conSesion);

/* --- Menú lateral ---------------------------------------------------------- */

const CLAVE_MENU = 'clover-menu-contraido';
const ESTRECHO = '(max-width: 1279px)';
const oyentes = new Set<() => void>();
let enMemoria: string | null = null;

function leerContraido(angosto: boolean): boolean {
  let v = enMemoria;
  try {
    v = window.localStorage.getItem(CLAVE_MENU) ?? enMemoria;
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

/** Si el menú está contraído y cómo cambiarlo. Se guarda en este navegador. */
export function useMenuContraido(angosto = false): [boolean, (contraido: boolean) => void] {
  // `angosto`: la página necesita el ancho (elegir números) y arranca contraído si la persona no ha elegido.
  const contraido = useSyncExternalStore(suscribirContraido, () => leerContraido(angosto), () => angosto);
  const poner = (v: boolean) => {
    enMemoria = v ? '1' : '0';
    try {
      window.localStorage.setItem(CLAVE_MENU, enMemoria);
    } catch {
      /* sin almacenamiento */
    }
    oyentes.forEach((avisar) => avisar());
  };
  return [contraido, poner];
}

/** Menú lateral, desde 1024 px. */
export function MenuLado({ activa, noLeidos = 0, oscuro = false, angosto = false }: PropsNavegacion & { angosto?: boolean }) {
  const { comprador } = useSesion();
  const conSesion = Boolean(comprador);
  const excluida = useExcluida();
  const [contraido, contraer] = useMenuContraido(angosto);
  const { t } = useIdioma();
  const region = useTextoRegion();
  return (
    <MenuSitio
      className="cw-lado"
      secciones={secciones(conSesion, excluida, noLeidos, t)}
      secundarias={[
        { clave: 'verificar', etiqueta: t('Verificar un boleto'), icono: 'verificado', href: '/verificar' },
        { clave: 'asistente', etiqueta: t('Preguntarle al Asistente'), icono: 'info', href: asistente(conSesion) },
        { clave: 'idioma', etiqueta: region, icono: 'ubicacion', dibujo: <IconoLugar nombre="mundo" />, href: '/perfil/idioma' },
      ]}
      activa={activa}
      inicio={inicioDe(excluida)}
      oscuro={oscuro}
      contraido={contraido}
      alContraer={contraer}
      comoEnlace={Link}
    />
  );
}

/** Barra de vidrio que flota abajo, de 768 a 1023 px. */
export function BarraTableta({ activa, noLeidos = 0, oscuro = false }: PropsNavegacion) {
  const { comprador } = useSesion();
  const excluida = useExcluida();
  const { t } = useIdioma();
  return <BarraSitio className="cw-barra-tableta" secciones={secciones(Boolean(comprador), excluida, noLeidos, t)} activa={activa} oscuro={oscuro} comoEnlace={Link} />;
}

/** Barra de cinco pestañas, en celular y para todos: nunca hay un ancho sin navegación completa. */
export function BarraPestanas({ activa, noLeidos = 0, oscuro = false }: PropsNavegacion) {
  const { comprador } = useSesion();
  const excluida = useExcluida();
  const enlaces = Object.fromEntries(secciones(Boolean(comprador), excluida, 0, (x) => x).map((s) => [s.clave, s.href]));
  return (
    <BarraPestanasSistema
      className="cw-barra-celular"
      conjunto={excluida ? 'compradores-excluidos' : 'compradores'}
      // Fuera de las cinco (ingresar, verificar) ninguna queda marcada.
      activa={(activa ?? 'ninguna') as 'rifas'}
      enlaces={enlaces}
      comoEnlace={Link}
      insignias={{ mensajes: noLeidos }}
      negativo={oscuro}
      fija
    />
  );
}

/* --- Barra superior ---------------------------------------------------------- */

/** El buscador de arriba: lleva a Rifas con `?q=`. En Rifas muestra lo que se está buscando y lo borra. */
function BuscadorSitio() {
  const router = useRouter();
  const ruta = usePathname();
  const parametros = useSearchParams();
  const { t } = useIdioma();
  const enRifas = ruta === '/rifas';
  const q = enRifas ? (parametros.get('q') ?? '') : '';
  const [valor, setValor] = useState(q);
  const [previo, setPrevio] = useState(q);
  if (q !== previo) {
    setPrevio(q);
    setValor(q);
  }
  return (
    <Buscador
      className="cw-sup__buscador"
      etiqueta={t('Busca un premio o un rifador')}
      valor={valor}
      alCambiar={(v) => {
        setValor(v);
        if (v === '' && q) {
          const resto = new URLSearchParams(parametros.toString());
          resto.delete('q');
          router.replace(`/rifas${resto.size ? `?${resto}` : ''}`, { scroll: false });
        }
      }}
      alBuscar={(v) => router.push(v.trim() ? `/rifas?q=${encodeURIComponent(v.trim())}` : '/rifas')}
    />
  );
}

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

/** Barra superior, desde 768 px. La firma solo se ve en tableta: en escritorio va en el menú. */
export function NavSuperior({ oscuro = false }: { oscuro?: boolean }) {
  const { comprador, salir } = useSesion();
  const router = useRouter();
  const { t } = useIdioma();
  const region = useTextoRegion();
  const bajo = useBajo();
  const { control } = useControl();
  const excluida = control?.estado === 'autoexclusion';
  // En pausa y con la autoexclusión activa no hay rifas que buscar.
  const conRifas = !control || control.estado === 'libre';
  const inicio = inicioDe(excluida);
  return (
    <header className={`cw-sup cw-solo-escritorio${oscuro ? ' cl-negativo' : ''}${bajo ? ` is-bajo cl-vidrio cl-vidrio--pildora ${oscuro ? 'cl-vidrio--oscuro' : 'cl-vidrio--claro'}` : ''}`}>
      <Link className="cw-sup__firma" href={inicio.href} aria-label={inicio.etiqueta}>
        <Firma negativo={oscuro} />
      </Link>
      {conRifas && <BuscadorSitio />}
      <span className="cw-sup__aire" />
      {conRifas && <BotonCiudad />}
      {!comprador && (
        <MenuEmergente
          className="cw-sup__mas"
          etiqueta="Más opciones"
          boton={(p) => (
            <button type="button" className="cl-btn-icono cl-btn-icono--relleno" aria-label="Más opciones" {...p}>
              <Icono nombre="mas-opciones" />
            </button>
          )}
        >
          <FilaMenu icono="verificado" href="/verificar">{t('Verificar un boleto')}</FilaMenu>
          <FilaMenu icono="info" href={asistente(false)}>{t('Preguntarle al Asistente')}</FilaMenu>
          <FilaMenu icono="ubicacion" href="/perfil/idioma" apoyo={region}>{t('Idioma y país')}</FilaMenu>
          <FilaMenu icono="preguntar" href="/perfil/cuenta#ayuda">{t('Ayuda')}</FilaMenu>
        </MenuEmergente>
      )}
      {comprador && <CampanaAvisos />}
      {comprador ? (
        <MenuEmergente
          etiqueta="Tu perfil"
          boton={(p) => (
            <button type="button" className="cw-sup__perfil" aria-label={`Perfil de ${comprador.alias}`} {...p}>
              <Avatar nombre={`${comprador.nombre} ${comprador.apellido}`} decorativo />
              <b>{comprador.alias}</b>
              <Icono nombre="abajo" tam={16} />
            </button>
          )}
        >
          <FilaMenu icono="perfil" href="/perfil">{t('Mi perfil')}</FilaMenu>
          <FilaMenu icono="regalo" href="/perfil/regalos">{t('Tus regalos')}</FilaMenu>
          <FilaMenu icono="reloj" href="/perfil/control">{t('Tu control')}</FilaMenu>
          {!excluida && <FilaMenu icono="guardar" href="/perfil/intereses">{t('Lo que te gusta')}</FilaMenu>}
          <FilaMenu icono="ojo" href="/perfil/privacidad">{t('Privacidad')}</FilaMenu>
          <FilaMenu icono="ubicacion" href="/perfil/idioma" apoyo={region}>{t('Idioma y país')}</FilaMenu>
          <FilaMenu icono="ajustes" href="/perfil/cuenta">{t('Cuenta y soporte')}</FilaMenu>
          <FilaMenu
            icono="salir"
            alElegir={async () => {
              await salir();
              router.push(excluida ? '/ingresar' : '/descubrir');
            }}
          >
            {t('Cerrar sesión')}
          </FilaMenu>
        </MenuEmergente>
      ) : (
        <Link className="cl-btn cw-sup__ingresar" href="/ingresar?volver=%2Fperfil">
          {t('Ingresar')}
        </Link>
      )}
    </header>
  );
}

/* --- Celular ------------------------------------------------------------------- */

/** Cabecera de celular (56 px). `atras` y `titulo` la vuelven cabecera de paso. */
export function CabeceraCelular({
  titulo,
  atras,
  acciones,
  oscuro = false,
}: {
  titulo?: string;
  atras?: string | (() => void);
  acciones?: ReactNode;
  oscuro?: boolean;
}) {
  const { comprador } = useSesion();
  const router = useRouter();
  const inicio = inicioDe(useExcluida());
  const { t } = useIdioma();
  if (titulo || atras) {
    return (
      <header className="cl-cabecera cw-cabecera cw-solo-celular">
        {atras && (
          <button type="button" className="cl-btn-icono" aria-label={t('Atrás')} onClick={() => (typeof atras === 'string' ? router.push(atras) : atras())}>
            <Icono nombre="atras" />
          </button>
        )}
        {/* Sin título, el h1 lo pone la página. */}
        {titulo ? <h1 className="cl-cabecera__titulo">{titulo}</h1> : <span className="cl-cabecera__titulo" />}
        {acciones && <div className="cl-cabecera__acciones">{acciones}</div>}
      </header>
    );
  }
  return (
    <header className={`cl-cabecera cl-cabecera--marca cw-cabecera cw-solo-celular${oscuro ? ' cl-negativo' : ''}`}>
      <Link className="cw-cabecera__firma" href={inicio.href} aria-label={inicio.etiqueta}>
        <Firma negativo={oscuro} />
      </Link>
      <div className="cl-cabecera__acciones">
        {acciones}
        {comprador ? (
          <>
            <EnlaceAvisos />
            <Link className="cl-btn-icono" href="/perfil" aria-label={`Perfil de ${comprador.alias}`}>
              <Avatar nombre={`${comprador.nombre} ${comprador.apellido}`} decorativo />
            </Link>
          </>
        ) : (
          <Link className="cl-btn cl-btn--compacto" href="/ingresar">
            {t('Ingresar')}
          </Link>
        )}
      </div>
    </header>
  );
}

/**
 * Pie: juego responsable a la izquierda y las páginas públicas a la derecha.
 * En tableta solo va el juego responsable; lo demás está en el menú de la cabecera.
 */
export function Pie() {
  const { t } = useIdioma();
  return (
    <footer className="cw-pie">
      <Responsable />
      <nav className="cw-pie__enlaces" aria-label={t('Pie')}>
        <Link href="/verificar">{t('Verificar un boleto')}</Link>
        <Link href="/perfil/cuenta#ayuda">{t('Ayuda')}</Link>
        <Link href="/perfil/cuenta#terminos">{t('Términos')}</Link>
        <Link href="/perfil/cuenta#datos">{t('Datos')}</Link>
      </nav>
    </footer>
  );
}

const CLAVE_INVITACION = 'clover-invitacion-cerrada';

/** Invitación a la app, solo en celular (C2, C3 y C15). Se cierra y no vuelve en la visita. */
export function InvitacionApp() {
  const hidratado = useHidratado();
  const [cerrada, setCerrada] = useState(false);
  // sessionStorage solo se lee en el cliente ya hidratado: el servidor no pinta la franja.
  const visible = hidratado && !cerrada && window.sessionStorage.getItem(CLAVE_INVITACION) !== '1';
  if (!visible) return null;
  return (
    <div className="cw-invitacion cw-solo-celular" role="complementary" aria-label="App de Clover">
      <Firma simbolo />
      <p>Sigue tus boletos en la app de Clover</p>
      <a className="cl-btn cl-btn--compacto" href="#abrir-app">
        Abrir la app
      </a>
      <button
        className="cl-btn-icono"
        type="button"
        aria-label="Cerrar"
        onClick={() => {
          window.sessionStorage.setItem(CLAVE_INVITACION, '1');
          setCerrada(true);
        }}
      >
        <Icono nombre="cerrar" tam={20} />
      </button>
    </div>
  );
}
