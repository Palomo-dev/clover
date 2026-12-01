'use client';

/**
 * Navegación de la web de compradores (diseno/cweb/base.md §4 y §6):
 * navegación superior de escritorio, encabezado web de celular, barra de pestañas de 5
 * (celular, siempre), pie web e invitación a la app.
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { useHidratado, useSesion } from '@/datos/proveedor';
import { useConsulta } from '@/datos/consulta';
import { Firma, Icono, Responsable } from './basicos';

export type Pestana = 'descubrir' | 'rifas' | 'boletos' | 'mensajes' | 'perfil' | 'verificar' | null;

/** No leídos de Mensajes. Se vuelve a leer al cambiar de ruta (abrir una conversación la marca leída). */
function useNoLeidos(activo: boolean): number {
  const ruta = usePathname();
  const c = useConsulta(
    async (repo) => (activo ? (await repo.conversaciones()).reduce((s, x) => s + x.noLeidos, 0) : 0),
    [activo, ruta],
  );
  return c.estado === 'listo' ? c.datos : 0;
}

function iniciales(nombre: string, apellido: string) {
  return `${nombre.charAt(0)}${apellido.charAt(0)}`.toUpperCase();
}

/** Ruta de una sección: para el visitante, Boletos, Mensajes y Perfil pasan por ingresar y vuelven ahí. */
function rutaSeccion(href: string, conSesion: boolean): string {
  if (conSesion || href === '/descubrir' || href === '/rifas') return href;
  return `/ingresar?volver=${encodeURIComponent(href)}`;
}

/**
 * Menú desplegable de la cabecera (patrón de divulgación): botón real con aria-expanded,
 * se cierra con Escape (y devuelve el foco al botón), con un clic fuera o al elegir.
 */
function useDesplegable(caja: RefObject<HTMLDivElement | null>, boton: RefObject<HTMLButtonElement | null>) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierto(false);
        boton.current?.focus();
      }
    };
    const fuera = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('keydown', tecla);
    document.addEventListener('mousedown', fuera);
    return () => {
      document.removeEventListener('keydown', tecla);
      document.removeEventListener('mousedown', fuera);
    };
  }, [abierto, caja, boton]);
  const cerrar = useCallback(() => setAbierto(false), []);
  const alternar = useCallback(() => setAbierto((a) => !a), []);
  return { abierto, cerrar, alternar, id };
}

/**
 * Navegación superior (72 px), de 768 px hacia arriba. Nunca esconde las cinco secciones
 * (Descubrir, Rifas, Boletos, Mensajes y Perfil):
 * - ≥ 1280: como la mesa de 1440 (buscador de 320, campana, Perfil con alias; visitante con «Verificar un boleto»).
 * - 1024–1279: el buscador se contrae a un botón que abre un campo bajo la cabecera; lo secundario del visitante
 *   (Verificar un boleto, Ayuda) pasa al menú «Más».
 * - 768–1023: además, la campana pasa al menú de Perfil.
 */
export function NavSuperior({ activa }: { activa: Pestana }) {
  const { comprador, salir } = useSesion();
  const router = useRouter();
  const conSesion = Boolean(comprador);
  const noLeidos = useNoLeidos(conSesion);
  const cajaPerfil = useRef<HTMLDivElement>(null);
  const botonPerfil = useRef<HTMLButtonElement>(null);
  const cajaMas = useRef<HTMLDivElement>(null);
  const botonMas = useRef<HTMLButtonElement>(null);
  const perfil = useDesplegable(cajaPerfil, botonPerfil);
  const mas = useDesplegable(cajaMas, botonMas);
  const [buscando, setBuscando] = useState(false);
  const campoPanel = useRef<HTMLInputElement>(null);
  const botonBuscar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!buscando) return;
    campoPanel.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBuscando(false);
        botonBuscar.current?.focus();
      }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [buscando]);

  const actual = (p: Pestana) => (activa === p ? ('page' as const) : undefined);
  const buscar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = new FormData(e.currentTarget).get('q')?.toString().trim();
    setBuscando(false);
    router.push(q ? `/rifas?q=${encodeURIComponent(q)}` : '/rifas');
  };

  return (
    <header className="cw-nav cw-solo-escritorio">
      <div className="cw-contenedor">
        <Link className="cw-nav__logo" href="/descubrir" aria-label="Clover, ir a Descubrir">
          <Firma />
        </Link>
        <nav className="cw-nav__enlaces" aria-label="Principal">
          <Link href="/descubrir" data-seccion="descubrir" aria-current={actual('descubrir')}>
            Descubrir
          </Link>
          <Link href="/rifas" data-seccion="rifas" aria-current={actual('rifas')}>
            Rifas
          </Link>
          <Link href={rutaSeccion('/boletos', conSesion)} data-seccion="boletos" aria-current={actual('boletos')}>
            Boletos
          </Link>
          <Link href={rutaSeccion('/mensajes', conSesion)} data-seccion="mensajes" aria-current={actual('mensajes')}>
            Mensajes
            {noLeidos > 0 && (
              <span className="cw-contador" aria-label={`${noLeidos} sin leer`}>
                {noLeidos}
              </span>
            )}
          </Link>
          {!conSesion && (
            <Link className="cw-nav__solo-ancho" href="/verificar" aria-current={actual('verificar')}>
              Verificar un boleto
            </Link>
          )}
        </nav>
        <div className="cw-nav__derecha">
          <form role="search" className="cw-nav__buscar-campo" onSubmit={buscar}>
            <label className="cl-entrada cw-nav__buscar">
              <Icono nombre="buscar" tam={20} />
              <input type="search" name="q" placeholder="Busca una rifa o un premio" aria-label="Busca una rifa o un premio" />
            </label>
          </form>
          <button
            ref={botonBuscar}
            type="button"
            className="cl-btn-icono cw-nav__buscar-boton"
            aria-label="Buscar una rifa o un premio"
            aria-expanded={buscando}
            aria-controls="cw-panel-buscar"
            onClick={() => setBuscando((b) => !b)}
          >
            <Icono nombre={buscando ? 'cerrar' : 'buscar'} />
          </button>
          {conSesion && (
            <Link className="cl-btn-icono cw-nav__campana" href="/perfil/cuenta#notificaciones" aria-label="Notificaciones">
              <Icono nombre="notificaciones" />
            </Link>
          )}
          {!conSesion && (
            <div ref={cajaMas} className="cw-nav__mas">
              <button
                ref={botonMas}
                type="button"
                className="cl-btn-icono"
                aria-label="Más opciones"
                aria-expanded={mas.abierto}
                aria-controls={mas.id}
                data-menu="mas"
                onClick={mas.alternar}
              >
                <Icono nombre="mas-opciones" />
              </button>
              {mas.abierto && (
                <div className="cw-menu" id={mas.id}>
                  <Link href="/verificar" onClick={mas.cerrar}>
                    Verificar un boleto
                  </Link>
                  <Link href="/perfil/cuenta#ayuda" onClick={mas.cerrar}>
                    Ayuda
                  </Link>
                </div>
              )}
            </div>
          )}
          {comprador ? (
            <div ref={cajaPerfil} style={{ position: 'relative' }}>
              <button
                ref={botonPerfil}
                type="button"
                className="cw-nav__perfil"
                data-seccion="perfil"
                data-menu="perfil"
                aria-current={actual('perfil')}
                aria-expanded={perfil.abierto}
                aria-controls={perfil.id}
                aria-label={`Perfil de ${comprador.alias}`}
                onClick={perfil.alternar}
              >
                <span className="cl-avatar cl-avatar--s" aria-hidden="true">
                  {iniciales(comprador.nombre, comprador.apellido)}
                </span>
                <span>
                  <b>Perfil</b>
                  <small>{comprador.alias}</small>
                </span>
              </button>
              {perfil.abierto && (
                <div className="cw-menu" id={perfil.id}>
                  <Link href="/perfil" onClick={perfil.cerrar}>
                    Mi perfil
                  </Link>
                  <Link href="/perfil/privacidad" onClick={perfil.cerrar}>
                    Privacidad
                  </Link>
                  <Link href="/perfil/intereses" onClick={perfil.cerrar}>
                    Intereses
                  </Link>
                  <Link href="/perfil/cuenta" onClick={perfil.cerrar}>
                    Cuenta y soporte
                  </Link>
                  <Link className="cw-menu__angosto" href="/perfil/cuenta#notificaciones" onClick={perfil.cerrar}>
                    Notificaciones
                  </Link>
                  <hr />
                  <button
                    type="button"
                    onClick={async () => {
                      perfil.cerrar();
                      await salir();
                      router.push('/descubrir');
                    }}
                  >
                    Salir
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link className="cl-btn cl-btn--secundario cw-nav__ingresar" href="/ingresar?volver=%2Fperfil" data-seccion="perfil">
              Ingresar
            </Link>
          )}
        </div>
      </div>
      {buscando && (
        <div className="cw-nav__panel-buscar" id="cw-panel-buscar">
          <div className="cw-contenedor">
            <form role="search" onSubmit={buscar}>
              <label className="cl-entrada">
                <Icono nombre="buscar" tam={20} />
                <input
                  ref={campoPanel}
                  type="search"
                  name="q"
                  placeholder="Busca una rifa o un premio"
                  aria-label="Busca una rifa o un premio"
                />
              </label>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}

/** Encabezado web de celular (56 px). `atras` y `titulo` lo vuelven encabezado de paso. */
export function CabeceraCelular({
  titulo,
  atras,
  acciones,
}: {
  titulo?: string;
  atras?: string | (() => void);
  acciones?: ReactNode;
}) {
  const { comprador } = useSesion();
  const router = useRouter();
  if (titulo || atras) {
    return (
      <header className="cw-cabecera-paso cw-solo-celular">
        {atras && (
          <button
            type="button"
            className="cl-btn-icono"
            aria-label="Atrás"
            onClick={() => (typeof atras === 'string' ? router.push(atras) : atras())}
          >
            <Icono nombre="atras" />
          </button>
        )}
        <h1 className="cw-cabecera-paso__titulo">{titulo}</h1>
        {acciones}
      </header>
    );
  }
  return (
    <header className="cw-cabecera-web cw-solo-celular">
      <Link href="/descubrir" aria-label="Clover, ir a Descubrir">
        <Firma />
      </Link>
      <div className="cw-cabecera-web__acciones">
        {acciones}
        {comprador ? (
          <Link className="cl-btn-icono" href="/perfil" aria-label={`Perfil de ${comprador.alias}`}>
            <span className="cl-avatar cl-avatar--s" aria-hidden="true">
              {iniciales(comprador.nombre, comprador.apellido)}
            </span>
          </Link>
        ) : (
          <Link className="cl-btn cl-btn--texto" href="/ingresar">Ingresar</Link>
        )}
      </div>
    </header>
  );
}

/**
 * Barra de pestañas de 5 en celular (< 768), para todos: nunca hay un ancho sin navegación completa.
 * Al visitante, Boletos, Mensajes y Perfil lo llevan a ingresar y lo devuelven a la sección.
 */
export function BarraPestanas({ activa }: { activa: Pestana }) {
  const { comprador } = useSesion();
  const conSesion = Boolean(comprador);
  const noLeidos = useNoLeidos(conSesion);
  const pestanas: { id: Pestana; texto: string; icono: string; href: string }[] = [
    { id: 'descubrir', texto: 'Descubrir', icono: 'descubrir', href: '/descubrir' },
    { id: 'rifas', texto: 'Rifas', icono: 'rifas', href: '/rifas' },
    { id: 'boletos', texto: 'Boletos', icono: 'boleto', href: '/boletos' },
    { id: 'mensajes', texto: 'Mensajes', icono: 'mensajes', href: '/mensajes' },
    { id: 'perfil', texto: 'Perfil', icono: 'perfil', href: '/perfil' },
  ];
  return (
    <nav className="cl-tabbar cw-barra-pestanas" aria-label="Principal">
      {pestanas.map((p) => (
        <Link
          key={p.texto}
          href={rutaSeccion(p.href, conSesion)}
          data-seccion={p.id ?? undefined}
          aria-current={activa === p.id ? 'page' : undefined}
        >
          <Icono nombre={p.icono} />
          <span>{p.texto}</span>
          {p.id === 'mensajes' && noLeidos > 0 && (
            <span className="cl-tabbar__aviso" aria-label={`${noLeidos} sin leer`}>
              {noLeidos}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

/** Pie web: páginas públicas y de consulta. */
export function Pie() {
  return (
    <footer className="cw-pie">
      <div className="cw-contenedor">
        <div className="cw-pie__fila">
          <Firma />
          <nav className="cw-pie__enlaces" aria-label="Pie">
            <Link href="/verificar">Verificar un boleto</Link>
            <Link href="/perfil/cuenta#ayuda">Ayuda</Link>
            <Link href="/perfil/cuenta#terminos">Términos y condiciones</Link>
            <Link href="/perfil/cuenta#datos">Tratamiento de datos</Link>
          </nav>
        </div>
        <Responsable />
      </div>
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
      <a className="cl-btn cl-btn--texto" href="#abrir-app">Abrir la app</a>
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
