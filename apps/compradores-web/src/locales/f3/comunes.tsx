'use client';

/**
 * Piezas del flujo 3 (perfiles, mensajes y asistente): insignia, sello, tarjetas, menú desplegable,
 * avisos, diálogos de confirmación y modales de 588, subnavegación de ajustes y compartir.
 * Marcado y clases de las mesas de `diseno/cweb/f3/*.html` (cl- y cw-f3-).
 */
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  cantidad,
  fecha,
  fechaHora,
  partesColombia,
  miles,
  nombreLoteria,
  pesos,
  type Garantias,
  type Rifa,
} from '@clover/datos-compradores';
import { InsigniaVerificado } from '@clover/ui-web';
import { Dialogo, Icono, Progreso } from '@/locales';

/* ------------------------------------------------------------------------- */
/* Datos pequeños                                                            */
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

export function contarGarantias(g: Garantias): number {
  return [g.rifadorVerificado, g.premioVerificado, Boolean(g.autorizacion), g.polizaVigente, g.derechosPagados].filter(Boolean)
    .length;
}

/** Días de calendario (hora de Colombia) hasta una fecha: «46 días». Así cuenta la especificación. */
export function diasHasta(desde: Date, hasta: string): string {
  const a = partesColombia(desde);
  const b = partesColombia(hasta);
  const dias = Math.round((Date.UTC(b.anio, b.mes - 1, b.dia) - Date.UTC(a.anio, a.mes - 1, a.dia)) / 86400000);
  return cantidad(Math.max(0, dias), 'día');
}

/** «Sorteo 15/01/2027 · 23:00» */
export const sorteo = (r: Pick<Rifa, 'fechaSorteo'>) => `Sorteo ${fechaHora(r.fechaSorteo)}`;

/* ------------------------------------------------------------------------- */
/* Insignia, sello y marcadores                                              */
/* ------------------------------------------------------------------------- */

/** Insignia de rifador verificado (sello ondulado de @clover/ui-web). Sola dice «Rifador verificado»; decorativa si el texto al lado ya lo dice. */
export function Insignia({ tam = 16, decorativo = false }: { tam?: 16 | 18 | 20 | 24 | 40; decorativo?: boolean }) {
  return <InsigniaVerificado tamano={tam} decorativo={decorativo} />;
}

export function Sello({ garantias }: { garantias: Garantias }) {
  return (
    <span className="cl-sello">
      <Icono nombre="verificado" tam={16} />
      Garantías <span className="cl-sello__cuenta">{contarGarantias(garantias)}/5</span>
    </span>
  );
}

/** Sello compacto con el número de autorización a su lado. */
export function SelloRes({ rifa }: { rifa: Rifa }) {
  return (
    <div className="cw-f3-fila">
      <Sello garantias={rifa.garantias} />
      <span className="cw-f3-res">{rifa.garantias.autorizacion}</span>
    </div>
  );
}

export function Foto({ nota, icono = 'premio', tam, className }: { nota?: string; icono?: string; tam?: 16 | 20 | 48; className?: string }) {
  return (
    <div className={['cl-foto', className ?? ''].filter(Boolean).join(' ')} aria-hidden={nota ? undefined : true}>
      <Icono nombre={icono} tam={tam} />
      {nota && <span className="cl-foto__nota">{nota}</span>}
    </div>
  );
}

export function AvatarAsistente({ tam = 's' }: { tam?: 's' | 48 | 24 }) {
  const clase = tam === 's' ? 'cl-avatar--s' : `cw-f3-avatar-${tam}`;
  return (
    <span className={`cl-avatar ${clase} cw-f3-avatar-asistente`} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/marca/clover_simbolo_negativo_sinfondo.svg" alt="" />
    </span>
  );
}

/* ------------------------------------------------------------------------- */
/* Tarjetas de rifa                                                          */
/* ------------------------------------------------------------------------- */

/** Tarjeta de rifa vertical (C19 y panel de contexto). */
export function TarjetaRifa({
  rifa,
  etiqueta,
  tuBoleto,
  lineas = 'cuatro',
  progresoCorto,
  conSello,
}: {
  rifa: Rifa;
  etiqueta?: ReactNode;
  tuBoleto?: string;
  /** «cuatro»: una línea por dato; «tres»: precio y cantidad juntos (C19). */
  lineas?: 'cuatro' | 'tres';
  progresoCorto?: boolean;
  conSello?: boolean;
}) {
  return (
    <Link className="cw-f3-tarjeta" href={`/rifas/${rifa.id}`}>
      <Foto nota="Foto del premio" tam={48} className="cl-foto--4x3" />
      <div className="cw-f3-tarjeta__cuerpo">
        {etiqueta}
        <p className="cl-cuerpo-fuerte">{rifa.nombre}</p>
        <p className="cl-cuerpo">
          Premio de <span className="cw-f3-mono">{pesos(rifa.valorPremio)}</span>
        </p>
        <div className="cw-f3-lineas">
          {lineas === 'tres' ? (
            <span>
              {pesos(rifa.precioBoleto)} por boleto · {miles(rifa.cantidadBoletos)} boletos
            </span>
          ) : (
            <>
              <span>{pesos(rifa.precioBoleto)} por boleto</span>
              <span>{miles(rifa.cantidadBoletos)} boletos</span>
            </>
          )}
          <span>{sorteo(rifa)}</span>
          <span>{nombreLoteria(rifa.loteria)}</span>
        </div>
        {progresoCorto ? <ProgresoCorto rifa={rifa} /> : <ProgresoTexto rifa={rifa} />}
        {tuBoleto && <p className="cl-dato">Tu boleto: {tuBoleto}</p>}
        {conSello && (
          <div className="cw-f3-tarjeta__pie">
            <Sello garantias={rifa.garantias} />
            <span className="cw-f3-res">{rifa.garantias.autorizacion}</span>
          </div>
        )}
      </div>
    </Link>
  );
}

/** Barra con «640 de 1.000 vendidos · 64 %» en una línea (C19). */
export function ProgresoTexto({ rifa }: { rifa: Rifa }) {
  const pct = rifa.cantidadBoletos > 0 ? Math.floor((rifa.vendidos / rifa.cantidadBoletos) * 100) : 0;
  return (
    <div className="cl-progreso">
      <div
        className="cl-progreso__barra"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos vendidos`}
      >
        <span style={{ ['--valor' as string]: `${pct}%` }} />
      </div>
      <div className="cl-progreso__texto">
        <span>
          {miles(rifa.vendidos)} de {miles(rifa.cantidadBoletos)} vendidos · {pct} %
        </span>
      </div>
    </div>
  );
}

/** Barra con «640 de 1.000 vendidos», sin porcentaje (panel de contexto). */
export function ProgresoCorto({ rifa }: { rifa: Rifa }) {
  const pct = rifa.cantidadBoletos > 0 ? Math.floor((rifa.vendidos / rifa.cantidadBoletos) * 100) : 0;
  return (
    <div className="cl-progreso">
      <div
        className="cl-progreso__barra"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos vendidos`}
      >
        <span style={{ ['--valor' as string]: `${pct}%` }} />
      </div>
      <div className="cl-progreso__texto">
        <span>
          <b>{miles(rifa.vendidos)}</b> de {miles(rifa.cantidadBoletos)} vendidos
        </span>
      </div>
    </div>
  );
}

export { Progreso };

/** Tarjeta de rifa en chat, disposición horizontal de 480 (C26). */
export function TarjetaChatRifa({ rifa }: { rifa: Rifa }) {
  return (
    <div className="cw-f3-chat-rifa">
      <div className="cw-f3-chat-rifa__arriba">
        <Foto />
        <div className="cw-f3-pila">
          <p className="cl-cuerpo-fuerte">{rifa.nombre}</p>
          <p className="cl-dato">
            {pesos(rifa.precioBoleto)} · {miles(rifa.cantidadBoletos)} boletos · Sorteo {fecha(rifa.fechaSorteo)}
          </p>
          <Progreso vendidos={rifa.vendidos} total={rifa.cantidadBoletos} />
          <span className="cw-f3-res">{rifa.garantias.autorizacion}</span>
          <Link className="cl-btn cl-btn--texto cw-f3-plano" href={`/rifas/${rifa.id}`} style={{ alignSelf: 'flex-start' }}>
            Ver la rifa
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------- */
/* Avisos (arriba a la derecha; los de error se quedan hasta cerrarlos)      */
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
  avisos = [...avisos.filter((a) => a.texto !== texto), { id, texto, tipo }].slice(-3);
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
  const lista = useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => avisos,
    () => sinAvisos,
  );
  return (
    <div className="cw-f3-avisos" aria-live="polite">
      {lista.map((a) => (
        <div
          key={a.id}
          className={`cl-aviso ${a.tipo === 'error' ? 'cl-aviso--alerta' : 'cl-aviso--exito'} cw-f3-aviso`}
          role={a.tipo === 'error' ? 'alert' : 'status'}
        >
          <Icono nombre={a.tipo === 'error' ? 'alerta' : a.tipo === 'info' ? 'info' : 'check-circulo'} />
          <p className="cl-cuerpo">{a.texto}</p>
          <button type="button" className="cl-btn-icono" aria-label="Cerrar el aviso" onClick={() => quitarAviso(a.id)}>
            <Icono nombre="cerrar" tam={20} />
          </button>
        </div>
      ))}
    </div>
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
/* Menú desplegable (reemplaza la hoja de acciones de la app)               */
/* ------------------------------------------------------------------------- */

export interface OpcionMenu {
  texto: string;
  alElegir: () => void;
}

export function MenuMas({
  etiqueta = 'Más opciones',
  opciones,
  icono = 'mas-opciones',
  tam,
  className,
  boton,
}: {
  etiqueta?: string;
  opciones: OpcionMenu[];
  icono?: string;
  tam?: 16 | 20;
  className?: string;
  /** Contenido del botón en lugar del ícono (p. ej. «Cambiar» o una fila de miembro). */
  boton?: { contenido: ReactNode; clase: string };
}) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const caja = useRef<HTMLSpanElement>(null);
  const disparador = useRef<HTMLButtonElement>(null);

  const cerrar = useCallback((devolverFoco: boolean) => {
    setAbierto(false);
    if (devolverFoco) disparador.current?.focus();
  }, []);

  useEffect(() => {
    if (!abierto) return;
    caja.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const fuera = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node)) cerrar(false);
    };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto, cerrar]);

  const teclas = (e: React.KeyboardEvent) => {
    const items = Array.from(caja.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cerrar(true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      cerrar(false);
    }
  };

  return (
    <span ref={caja} className={['cw-f3-menu-caja', className ?? ''].filter(Boolean).join(' ')} onKeyDown={abierto ? teclas : undefined}>
      <button
        ref={disparador}
        type="button"
        className={boton ? boton.clase : 'cl-btn-icono'}
        aria-label={boton ? undefined : etiqueta}
        data-tip={boton ? undefined : etiqueta}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        onClick={() => setAbierto((a) => !a)}
      >
        {boton ? boton.contenido : <Icono nombre={icono} tam={tam} />}
      </button>
      {abierto && (
        <div className="cw-menu cw-f3-menu" id={id} role="menu" aria-label={etiqueta}>
          {opciones.map((o) => (
            <button
              key={o.texto}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                cerrar(true);
                o.alElegir();
              }}
            >
              {o.texto}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------------- */
/* Diálogos sobre `Dialogo` de @/locales                                     */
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

/** Diálogo de confirmación de 480: título, texto y la acción alineada a la izquierda. */
export function Confirmar({
  abierto,
  alCerrar,
  titulo,
  texto,
  children,
  confirmar,
  cancelar = 'Cancelar',
  ocupado,
}: {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  texto?: ReactNode;
  children?: ReactNode;
  confirmar: { texto: string; alElegir: () => void };
  cancelar?: string;
  ocupado?: boolean;
}) {
  const cerrar = useEstable(alCerrar);
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={cerrar}
      titulo={titulo}
      sinCerrar
      pie={
        <>
          <button type="button" className="cl-btn" onClick={confirmar.alElegir} disabled={ocupado}>
            {confirmar.texto}
          </button>
          <button type="button" className="cl-btn cl-btn--texto" onClick={alCerrar}>
            {cancelar}
          </button>
        </>
      }
    >
      <div className="cw-f3-confirmar-cuerpo">
        {texto && <p className="cl-cuerpo cl-texto-2">{texto}</p>}
        {children}
      </div>
    </Dialogo>
  );
}

/** Diálogo modal de escritorio de 588: cabecera 64, cuerpo con desplazamiento propio, pie 80. */
export function Modal({
  abierto,
  alCerrar,
  titulo,
  children,
  pie,
  alto,
  cuerpoClase,
}: {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  children: ReactNode;
  pie?: ReactNode;
  /** Alto fijo (C29: 804). */
  alto?: boolean;
  cuerpoClase?: string;
}) {
  const cerrar = useEstable(alCerrar);
  return (
    <Dialogo abierto={abierto} alCerrar={cerrar} titulo={titulo} pie={pie}>
      <div className={['cw-f3-modal__cuerpo', alto ? 'cw-f3-modal__cuerpo--alto' : '', cuerpoClase ?? ''].filter(Boolean).join(' ')}>
        {children}
      </div>
    </Dialogo>
  );
}

/* ------------------------------------------------------------------------- */
/* Subnavegación de ajustes (C21, C23)                                       */
/* ------------------------------------------------------------------------- */

export type EntradaAjustes = 'perfil' | 'privacidad' | 'intereses' | 'cuenta';

const ENTRADAS: { id: EntradaAjustes; texto: string; href: string }[] = [
  { id: 'perfil', texto: 'Mi perfil', href: '/perfil' },
  { id: 'privacidad', texto: 'Privacidad', href: '/perfil/privacidad' },
  { id: 'intereses', texto: 'Intereses', href: '/perfil/intereses' },
  { id: 'cuenta', texto: 'Cuenta y soporte', href: '/perfil/cuenta' },
];

export function SubnavAjustes({
  activa,
  alSalir,
}: {
  activa: EntradaAjustes;
  /** Si hay cambios sin guardar: recibe la ruta y decide (C23). */
  alSalir?: (href: string) => boolean;
}) {
  return (
    <nav className="cw-c3 cw-subnav cw-f3-subnav" aria-label="Ajustes de perfil">
      {ENTRADAS.map((e) => (
        <Link
          key={e.id}
          href={e.href}
          aria-current={e.id === activa ? 'page' : undefined}
          onClick={(ev) => {
            if (alSalir && e.id !== activa && !alSalir(e.href)) ev.preventDefault();
          }}
        >
          {e.texto}
        </Link>
      ))}
    </nav>
  );
}

/** Pestañas de sección del celular y la tableta para los ajustes (base.md §0.4). */
export function PestanasAjustes({ activa }: { activa: EntradaAjustes }) {
  return (
    <nav className="cl-pestanas cw-f3-pestanas-ajustes" aria-label="Ajustes de perfil">
      {ENTRADAS.map((e) => (
        <Link key={e.id} href={e.href} aria-current={e.id === activa ? 'page' : undefined}>
          {e.texto}
        </Link>
      ))}
    </nav>
  );
}
