'use client';

/**
 * Marcos de página de la web de rifadores (diseño 2026). Cada pantalla elige uno:
 * - `Marco`: con el menú. Escritorio (menú de 240, u 80), tableta (barra de vidrio) y celular (cinco pestañas).
 * - `MarcoPasos`: sin menú, con los pasos arriba. El alta y crear rifa.
 * - `MarcoSolo`: solo la firma. Página no encontrada y error sin sesión.
 * `Marco` monta también el diálogo Crear, el buscador, los avisos, el menú del perfil y el panel del asistente.
 *
 *   <Marco activo="historial" celular={{ titulo: 'Historial', atras: '/perfil' }}>
 *     <Encabezado titulo="Historial" />
 *     …
 *   </Marco>
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useState, type ReactNode } from 'react';
import { Logo } from '@clover/ui-web';
import { Encabezado } from './kit/pagina';
import { DialogoCrear } from './marco/crear';
import { ProveedorAvisos } from './marco/avisos';
import {
  BarraPestanas,
  BarraSuperior,
  BarraTableta,
  CabeceraCelular,
  MenuLado,
  Pie,
  useDatosMenu,
  type DatosMenu,
  type ItemMenu,
  type PropsCabeceraCelular,
} from './marco/navegacion';
import { PanelAsistente } from './panel-asistente';

export { MarcoPasos, EnlaceSalida, PASOS_ALTA, type PasoMarco, type PropsMarcoPasos } from './marco/pasos';
export { guardarContraido, Pie, nombreCorto, RUTA_AYUDA, type DatosMenu, type ItemMenu } from './marco/navegacion';
export { DialogoTerminos, DialogoDatosPersonales, DialogoBiometria } from './marco/legales';
export { DialogoCerrarSesion } from './marco/cerrar-sesion';

export interface PropsMarco {
  activo: ItemMenu;
  /** Título de la página. Si falta, la pantalla pone su propio `Encabezado`. */
  titulo?: ReactNode;
  /** Encima del título: `<Migas pasos={…} />`, o un texto. */
  migas?: ReactNode;
  /** Debajo del título. */
  apoyo?: ReactNode;
  /** Acciones de la página, a la derecha del título (máximo una principal). */
  acciones?: ReactNode;
  /** La pantalla trae su propio `<main>` (chat a todo el alto). */
  sinContenido?: boolean;
  /** Clase extra para `<main>`. */
  claseContenido?: string;
  /** Lo que va encima de todo (diálogos, paneles). */
  capas?: ReactNode;
  /** Cabecera de celular con título y atrás, para pantallas internas; `acciones`, a la derecha. */
  celular?: PropsCabeceraCelular;
  /** En celular no se muestra el título de la página: la pantalla o la cabecera ya lo traen. */
  sinCabeceraEnMovil?: boolean;
  /** Datos del menú fijados por una variante (contadores, cupo); por defecto, los del repositorio. */
  menu?: DatosMenu;
  /** Campana con punto: hay notificaciones nuevas. */
  avisos?: boolean;
  /** Pie con juego responsable. Por defecto sí; con `sinContenido`, no. */
  pie?: boolean;
  /** Sin la barra de abajo en tableta y celular (conversación abierta, o una página con `BarraAccion`). */
  sinBarra?: boolean | 'celular';
  /** La página pide el ancho: el menú arranca contraído si la persona no ha elegido. */
  menuAngosto?: boolean;
  children: ReactNode;
}

export function Marco({
  activo,
  titulo,
  migas,
  apoyo,
  acciones,
  sinContenido,
  claseContenido,
  capas,
  celular,
  sinCabeceraEnMovil,
  menu,
  avisos = false,
  pie = !sinContenido,
  sinBarra,
  menuAngosto,
  children,
}: PropsMarco) {
  const [creando, setCreando] = useState(false);
  const [asistente, setAsistente] = useState(false);
  const ruta = usePathname();
  const datos = useDatosMenu(menu);
  const mensajes = datos ? datos.mensajes : menu?.mensajes;
  const crear = useCallback(() => setCreando(true), []);
  const cerrarCrear = useCallback(() => setCreando(false), []);
  const cerrarAsistente = useCallback(() => setAsistente(false), []);

  // Como en la app: la firma va solo en Inicio; Mis rifas, Mensajes y Perfil empiezan con su título grande.
  const sinCabeza = !celular && (activo === 'rifas' || activo === 'mensajes' || activo === 'perfil');

  const cabeza =
    titulo !== undefined || migas || acciones ? (
      <div className={sinCabeceraEnMovil ? 'rw-solo-escritorio' : undefined}>
        {typeof migas === 'string' ? <p className="rw-migas">{migas}</p> : migas}
        <Encabezado titulo={titulo} {...(apoyo ? { apoyo } : {})} {...(acciones ? { acciones } : {})} />
      </div>
    ) : null;

  return (
    <ProveedorAvisos fijo={avisos}>
      <div className={`rw-raiz rw-sitio${sinBarra === true ? '' : ' rw-con-barra'}${sinBarra === 'celular' ? ' es-barra-tableta' : ''}${sinCabeza ? ' rw-sin-cabeza' : ''}`}>
        <MenuLado activo={activo} mensajes={mensajes} alCrear={crear} {...(menuAngosto ? { angosto: true } : {})} />
        <div className="rw-sitio__cuerpo">
          <div className="rw-cabeza-fija">
            <BarraSuperior datos={datos} asistente={ruta === '/asistente' ? undefined : { abierto: asistente, alternar: () => setAsistente((v) => !v) }} />
            {sinCabeza ? null : <CabeceraCelular {...(celular ?? {})} />}
          </div>
          {sinContenido ? (
            <div id="contenido" className="rw-propio">
              {cabeza ? <div className="rw-contenedor">{cabeza}</div> : null}
              {children}
            </div>
          ) : (
            <main id="contenido" className={`rw-contenedor rw-pagina${claseContenido ? ` ${claseContenido}` : ''}`}>
              {cabeza}
              {children}
            </main>
          )}
          {pie ? <Pie /> : null}
        </div>
        {sinBarra === true ? null : (
          <>
            <BarraTableta activo={activo} mensajes={mensajes} alCrear={crear} />
            {sinBarra ? null : <BarraPestanas activo={activo} mensajes={mensajes} alCrear={crear} />}
          </>
        )}
        {asistente ? <PanelAsistente alCerrar={cerrarAsistente} /> : null}
        <DialogoCrear abierto={creando} alCerrar={cerrarCrear} cupo={menu?.cupo} />
        {capas}
      </div>
    </ProveedorAvisos>
  );
}

/** Nombre anterior de `Marco`: lo usan las pantallas que faltan por pasar. `enfoque` ya no hace nada. */
export function MarcoEscritorio({ enfoque: _enfoque, ...props }: PropsMarco & { enfoque?: boolean }) {
  return <Marco {...props} />;
}

/** Página sin menú ni pasos: solo la firma arriba. */
export function MarcoSolo({ children, inicio = '/inicio' }: { children: ReactNode; inicio?: string }) {
  return (
    <div className="rw-raiz rw-pasos-raiz">
      <header className="rw-solo-firma">
        <Link href={inicio} aria-label="Clover, ir a Inicio">
          <Logo alto={46} alt="" />
        </Link>
      </header>
      <main id="contenido" className="rw-contenedor rw-pagina rw-pagina--centro">
        {children}
      </main>
      <Pie sinAyuda />
    </div>
  );
}
