'use client';

/**
 * Piezas comunes de Mensajes (C24 a C31): contexto del marco de tres paneles, cabecera de la
 * conversación, hilo, burbujas con datos ocultos, Barra de escritura y panel de contexto.
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { fecha, hora, pareceTelefono, trozos, type Conversacion, type Mensaje } from '@clover/datos-compradores';
import { Icono } from '@/locales';
import { useHidratado } from '@/datos/hidratado';
import { guardarBorrador, leerBorrador } from '@/locales/borrador';
import { avisar, copiar, MenuMas } from './comunes';

/* ------------------------------------------------------------------------- */
/* Contexto del marco de Mensajes                                            */
/* ------------------------------------------------------------------------- */

export interface ContextoMensajes {
  /** Panel de contexto abierto en escritorio (se recuerda entre conversaciones). */
  panel: boolean;
  /** Panel como hoja lateral en tableta y celular. */
  hoja: boolean;
  mostrarPanel: () => void;
  cerrarPanel: () => void;
  /** Vuelve a leer la bandeja (vista previa, no leídos). */
  refrescarBandeja: () => void;
  conversaciones: Conversacion[];
}

export const Contexto = createContext<ContextoMensajes>({
  panel: true,
  hoja: false,
  mostrarPanel: () => undefined,
  cerrarPanel: () => undefined,
  refrescarBandeja: () => undefined,
  conversaciones: [],
});

export const useMensajes = () => useContext(Contexto);

const angosto = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 1279px)').matches;
const CLAVE_PANEL = 'clover-panel-contexto';

const oyentesPanel = new Set<() => void>();
function leerPanel(): boolean {
  try {
    return window.localStorage.getItem(CLAVE_PANEL) !== 'cerrado';
  } catch {
    return true;
  }
}
const guardar = (abierto: boolean) => {
  try {
    window.localStorage.setItem(CLAVE_PANEL, abierto ? 'abierto' : 'cerrado');
  } catch {
    /* sin almacenamiento: no se recuerda */
  }
  oyentesPanel.forEach((o) => o());
};

export function usePanelContexto() {
  const panel = useSyncExternalStore(
    (o) => {
      oyentesPanel.add(o);
      return () => oyentesPanel.delete(o);
    },
    leerPanel,
    () => true,
  );
  const [hoja, setHoja] = useState(false);
  const mostrarPanel = useCallback(() => (angosto() ? setHoja(true) : guardar(true)), []);
  const cerrarPanel = useCallback(() => (angosto() ? setHoja(false) : guardar(false)), []);
  return { panel, hoja, setHoja, mostrarPanel, cerrarPanel };
}

/* ------------------------------------------------------------------------- */
/* Cabecera de la conversación                                               */
/* ------------------------------------------------------------------------- */

export function CabeceraChat({
  avatar,
  nombre,
  subtitulo,
  href,
  acciones,
  silenciado,
}: {
  avatar: ReactNode;
  nombre: ReactNode;
  subtitulo?: ReactNode;
  href?: string;
  acciones?: ReactNode;
  silenciado?: boolean;
}) {
  const { panel, mostrarPanel } = useMensajes();
  const router = useRouter();
  const contenido = (
    <>
      {avatar}
      <div>
        <b>
          {nombre}
          {silenciado && <Icono nombre="silencio" tam={16} etiqueta="Silenciado" />}
        </b>
        {subtitulo}
      </div>
    </>
  );
  return (
    <div className="cw-conversacion__cabeza cw-f3-cabeza-chat">
      <button type="button" className="cl-btn-icono cw-f3-solo-celular" aria-label="Volver a Mensajes" onClick={() => router.push('/mensajes')}>
        <Icono nombre="atras" />
      </button>
      {href ? (
        <Link className="cw-f3-cabeza-chat__id" href={href}>
          {contenido}
        </Link>
      ) : (
        <div className="cw-f3-cabeza-chat__id">{contenido}</div>
      )}
      <div className="cw-f3-cabeza-chat__acciones">
        {acciones}
        <button
          type="button"
          className={`cl-btn-icono cw-f3-mostrar-panel${panel ? ' cw-f3-solo-angosto' : ''}`}
          aria-label="Mostrar el panel"
          data-tip="Mostrar el panel"
          onClick={mostrarPanel}
        >
          <Icono nombre="info" />
        </button>
      </div>
    </div>
  );
}

/** Botón de ícono con tooltip que repite su nombre accesible. */
export function BotonIcono({ icono, etiqueta, alElegir }: { icono: string; etiqueta: string; alElegir: () => void }) {
  return (
    <button type="button" className="cl-btn-icono" aria-label={etiqueta} data-tip={etiqueta} onClick={alElegir}>
      <Icono nombre={icono} />
    </button>
  );
}

/* ------------------------------------------------------------------------- */
/* Panel de contexto                                                         */
/* ------------------------------------------------------------------------- */

export function PanelContexto({ titulo, children, className }: { titulo: string; children: ReactNode; className?: string }) {
  const { panel, hoja, cerrarPanel } = useMensajes();
  const caja = useRef<HTMLElement>(null);
  useEffect(() => {
    if (hoja) caja.current?.querySelector<HTMLElement>('button')?.focus();
  }, [hoja]);
  if (!panel && !hoja) return null;
  return (
    <aside
      ref={caja}
      className={['cw-contexto cw-f3-contexto', hoja ? 'is-hoja' : '', className ?? ''].filter(Boolean).join(' ')}
      aria-label={titulo}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          cerrarPanel();
        }
      }}
    >
      <div className="cw-f3-contexto__cabeza">
        <h2 className="cl-h3">{titulo}</h2>
        <button type="button" className="cl-btn-icono" aria-label="Cerrar el panel" data-tip="Cerrar el panel" onClick={cerrarPanel}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      <div className="cw-f3-contexto__cuerpo">{children}</div>
    </aside>
  );
}

/* ------------------------------------------------------------------------- */
/* Hilo                                                                      */
/* ------------------------------------------------------------------------- */

/** Texto con «teléfono oculto» y «enlace de pago oculto» pintados como Dato oculto. */
export function TextoChat({ texto }: { texto: string }) {
  return (
    <>
      {trozos(texto).map((t, i) =>
        t.oculto ? (
          <span key={i} className="cl-dato-oculto">
            {t.texto}
          </span>
        ) : (
          <span key={i}>{t.texto}</span>
        ),
      )}
    </>
  );
}

/** Texto plano sin corchetes (vistas previas y portapapeles). */
export function textoPlano(texto: string): string {
  return trozos(texto)
    .map((t) => t.texto)
    .join('');
}

/** «Hoy · 30/11/2026» o la fecha sola. */
export function textoDia(iso: string): string {
  const dia = fecha(iso);
  return dia === fecha(new Date()) ? `Hoy · ${dia}` : dia;
}

/** Hilo con desplazamiento propio que baja al último mensaje cuando llega uno nuevo. */
export function Hilo({
  children,
  etiqueta,
  rol = 'log',
  clase,
  cuenta,
}: {
  children: ReactNode;
  etiqueta: string;
  rol?: 'log' | 'feed';
  clase?: string;
  /** Cambia cuando hay mensajes nuevos. */
  cuenta: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Pegado abajo mientras la persona no suba a leer; sigue pegado si el hilo cambia de alto.
  const pegado = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
    pegado.current = true;
  }, [cuenta]);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => {
      if (pegado.current) el.scrollTop = el.scrollHeight;
    });
    obs.observe(el);
    Array.from(el.children).forEach((c) => obs.observe(c));
    return () => obs.disconnect();
  }, [cuenta]);
  return (
    <div
      ref={ref}
      onScroll={(e) => {
        const el = e.currentTarget;
        pegado.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
      }}
      className={['cw-conversacion__hilo cw-f3-hilo', clase ?? ''].filter(Boolean).join(' ')}
      role={rol}
      aria-live={rol === 'log' ? 'polite' : undefined}
      aria-label={etiqueta}
      tabIndex={0}
    >
      {children}
    </div>
  );
}

/** Separadores de día entre mensajes. */
export function conDias<T extends { fecha: string }>(lista: T[], pintar: (m: T) => ReactNode, clave: (m: T) => string): ReactNode[] {
  const salida: ReactNode[] = [];
  let ultimo = '';
  for (const m of lista) {
    const dia = fecha(m.fecha);
    if (dia !== ultimo) {
      salida.push(
        <p key={`dia-${dia}-${clave(m)}`} className="cw-f3-dia">
          {textoDia(m.fecha)}
        </p>,
      );
      ultimo = dia;
    }
    salida.push(pintar(m));
  }
  return salida;
}

export const AVISO_TELEFONO_REMITENTE = 'No enviamos el teléfono. En Clover no se comparten datos de contacto ni de pago por el chat.';
export const AVISO_ENLACE_REMITENTE = 'No enviamos el enlace. En Clover no se comparten datos de contacto ni de pago por el chat.';

export interface MensajeLocal extends Mensaje {
  /** Error al enviar: se puede reintentar. */
  fallido?: boolean;
  /** Imagen elegida (solo en este navegador). */
  imagen?: string;
  /** Texto escrito, para reintentar. */
  original?: string;
}

/** Burbuja de texto con su menú (Copiar · Reportar mensaje), hora y estado. */
export function Burbuja({
  m,
  autor,
  alReportar,
  alReintentar,
}: {
  m: MensajeLocal;
  autor?: ReactNode;
  alReportar?: () => void;
  alReintentar?: () => void;
}) {
  const propia = m.autor === 'yo';
  const enviando = m.estado === 'enviando';
  return (
    <div className={`cw-f3-msj${propia ? ' cw-f3-msj--propia' : ''} cw-f3-msj--menu`}>
      {autor}
      <div className="cw-f3-msj__fila">
        <div className={`cl-burbuja ${propia ? 'cl-burbuja--propia' : 'cl-burbuja--ajena'}${m.fallido ? ' cw-f3-burbuja-error' : ''}`}>
          {m.imagen ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="cw-f3-burbuja-imagen" src={m.imagen} alt="Foto que enviaste" />
          ) : (
            <TextoChat texto={m.texto} />
          )}
        </div>
        <MenuMas
          className="cw-f3-msj__mas"
          tam={20}
          opciones={[
            { texto: 'Copiar', alElegir: () => void copiar(textoPlano(m.texto), 'Copiamos el mensaje.') },
            ...(alReportar && !propia ? [{ texto: 'Reportar mensaje', alElegir: alReportar }] : []),
          ]}
        />
      </div>
      {m.fallido ? (
        <span className="cw-f3-hora cw-f3-fila" style={{ gap: 8 }}>
          No se envió.
          <button type="button" className="cl-btn cl-btn--texto cw-f3-plano" onClick={alReintentar}>
            Reintentar
          </button>
        </span>
      ) : enviando ? (
        <span className="cw-f3-hora cw-f3-fila" style={{ gap: 4 }}>
          <Icono nombre="reloj" tam={16} />
          Enviando…
        </span>
      ) : (
        <span className="cw-f3-hora">
          {hora(m.fecha)}
          {propia && m.estado === 'visto' ? ' · Visto' : ''}
        </span>
      )}
      {propia && m.ocultos?.includes('telefono') && <p className="cw-f3-nota cw-f3-remitente">{AVISO_TELEFONO_REMITENTE}</p>}
      {propia && m.ocultos?.includes('enlace_pago') && <p className="cw-f3-nota cw-f3-remitente">{AVISO_ENLACE_REMITENTE}</p>}
    </div>
  );
}

/** Aviso de bloqueo en chat (lo ve quien recibe el mensaje). */
export function AvisoBloqueo({ texto, acciones }: { texto: string; acciones?: ReactNode }) {
  return (
    <div className="cl-chat__bloqueo cw-f3-bloqueo" role="note">
      <Icono nombre="candado" tam={20} />
      {acciones ? (
        <div>
          <p>{texto}</p>
          <div className="cl-grupo-botones">{acciones}</div>
        </div>
      ) : (
        <p>{texto}</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------- */
/* Barra de escritura                                                        */
/* ------------------------------------------------------------------------- */

export function Redactar({
  marcador,
  alEnviar,
  adjuntar,
  deshabilitado,
  ocupado,
  alDetener,
  avisoTelefono = true,
  bloqueoExterno,
  textoSinConexion = 'Sin conexión. Tus mensajes se enviarán cuando vuelvas a tener internet.',
  borrador,
}: {
  marcador: string;
  /** Devuelve false si el texto no se debe borrar. */
  alEnviar: (texto: string) => unknown;
  adjuntar?: { alElegirFoto: (f: File) => void; alCompartirRifa: () => void };
  deshabilitado?: boolean;
  /** Mientras el asistente piensa: el botón pasa a «Detener». */
  ocupado?: boolean;
  alDetener?: () => void;
  avisoTelefono?: boolean;
  bloqueoExterno?: ReactNode;
  textoSinConexion?: string;
  /**
   * Clave del borrador en la pestaña (por defecto, la ruta y el marcador): lo escrito y no enviado sobrevive a una
   * recarga o a volver a ingresar (sesión única). `false`: sin borrador.
   */
  borrador?: string | false;
}) {
  const ruta = usePathname();
  const claveBorrador = borrador === false ? null : (borrador ?? `chat:${ruta ?? ''}:${marcador}`);
  // El borrador se lee después de hidratar (el servidor pinta el campo vacío); lo escrito vale solo en su clave.
  const hidratado = useHidratado();
  const guardado = useMemo(() => (hidratado && claveBorrador ? (leerBorrador<string>(claveBorrador) ?? '') : ''), [hidratado, claveBorrador]);
  const [escrito, setEscrito] = useState<{ clave: string | null; texto: string } | null>(null);
  const texto = escrito && escrito.clave === claveBorrador ? escrito.texto : guardado;
  const setTexto = (t: string) => {
    setEscrito({ clave: claveBorrador, texto: t });
    if (claveBorrador) guardarBorrador(claveBorrador, t);
  };
  const [enLinea, setEnLinea] = useState(true);
  const campo = useRef<HTMLTextAreaElement>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    const actualizar = () => setEnLinea(window.navigator.onLine);
    actualizar();
    window.addEventListener('online', actualizar);
    window.addEventListener('offline', actualizar);
    return () => {
      window.removeEventListener('online', actualizar);
      window.removeEventListener('offline', actualizar);
    };
  }, []);

  // Crece hasta 5 líneas.
  useLayoutEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 24 * 5 + 22)}px`;
  }, [texto]);

  const enviar = () => {
    const limpio = texto.trim();
    if (!limpio || deshabilitado) return;
    if (alEnviar(limpio) !== false) setTexto('');
  };

  const telefono = avisoTelefono && pareceTelefono(texto);

  return (
    <>
      {!enLinea && (
        <div className="cl-aviso cl-aviso--exito cw-f3-aviso-barra" role="status">
          <Icono nombre="info" />
          <p className="cl-cuerpo">{textoSinConexion}</p>
        </div>
      )}
      {telefono && (
        <div className="cl-aviso cl-aviso--exito cw-f3-aviso-barra" role="status" id={`${id}-tel`}>
          <Icono nombre="info" />
          <p className="cl-cuerpo">Parece un número de teléfono. Lo ocultaremos al enviar.</p>
        </div>
      )}
      {bloqueoExterno}
      <div className="cl-redactar cw-f3-redactar">
        {adjuntar && (
          <MenuMas
            etiqueta="Adjuntar"
            icono="mas"
            opciones={[
              { texto: 'Elegir una foto', alElegir: () => archivo.current?.click() },
              { texto: 'Compartir una rifa', alElegir: adjuntar.alCompartirRifa },
            ]}
          />
        )}
        {adjuntar && (
          <input
            ref={archivo}
            type="file"
            accept="image/jpeg,image/png"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) adjuntar.alElegirFoto(f);
              e.target.value = '';
            }}
          />
        )}
        <label className="cl-entrada">
          <textarea
            ref={campo}
            rows={1}
            value={texto}
            placeholder={marcador}
            aria-label={marcador}
            aria-describedby={telefono ? `${id}-tel` : undefined}
            disabled={deshabilitado}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                enviar();
              }
            }}
          />
        </label>
        {ocupado ? (
          <button type="button" className="cl-btn-icono cl-btn-icono--tinta" aria-label="Detener" data-tip="Detener" onClick={alDetener}>
            <span className="cw-f3-cuadro" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="cl-btn-icono cl-btn-icono--tinta"
            aria-label="Enviar"
            data-tip="Enviar"
            disabled={!texto.trim() || deshabilitado}
            onClick={enviar}
          >
            <Icono nombre="enviar" />
          </button>
        )}
      </div>
    </>
  );
}

/** Franja que reemplaza la Barra de escritura (bloqueado, fuera del grupo…). */
export function FranjaSinEscribir({ texto, accion }: { texto: string; accion?: ReactNode }) {
  return (
    <div className="cw-f3-sin-escribir" role="status">
      <p className="cl-cuerpo">{texto}</p>
      {accion}
    </div>
  );
}

/** Aviso cuando algo no se pudo hacer en el chat. */
export function avisarError(texto = 'No pudimos hacerlo. Intenta de nuevo.') {
  avisar(texto, 'error');
}
