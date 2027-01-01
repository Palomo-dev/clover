'use client';

/**
 * Piezas comunes de Mensajes (C24 a C31): contexto de las tres tarjetas, cabecera de la conversación, hilo,
 * burbujas con datos ocultos, barra de escribir y lateral. Estilos en `src/estilos/mensajes.css`.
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
  type ReactNode, type ChangeEvent } from 'react';
import { Aviso } from '@clover/ui-web';
import { AVISO_TARJETA, fecha, hora, pareceTarjeta, pareceTelefono, trozos, type Conversacion, type Mensaje } from '@clover/datos-compradores';
import { Dialogo, Esqueleto, Icono } from '@/locales';
import { useConsulta } from '@/datos/consulta';
import { useMedia, useSinRed } from '@/locales/f1/comun';
import { useHidratado } from '@/datos/hidratado';
import { guardarBorrador, leerBorrador } from '@/locales/borrador';
import { copiar, MenuMas, type OpcionMenu } from './comunes';
import { Circulo, HojaOpciones, Menu, useCelular, useLargo } from './celular';

/* ------------------------------------------------------------------------- */
/* Contexto del marco de Mensajes                                            */
/* ------------------------------------------------------------------------- */

export interface ContextoMensajes {
  /** Lateral abierto en escritorio (se recuerda entre conversaciones). */
  panel: boolean;
  /** Lateral abierto en un diálogo, donde no cabe al lado (menos de 1280). */
  hoja: boolean;
  mostrarPanel: () => void;
  cerrarPanel: () => void;
  /** Vuelve a leer la bandeja (vista previa, no leídos). */
  refrescarBandeja: () => void;
  conversaciones: Conversacion[];
  estado: 'cargando' | 'listo' | 'error';
  /** Lo que está filtrando la bandeja: el centro lo acompaña. */
  filtro: Filtro;
  busqueda: string;
  /** Abre «Nuevo»: escribirle a un rifador, crear un grupo o preguntarle al Asistente. */
  abrirNuevo: () => void;
}

export type Filtro = 'todos' | 'rifador' | 'comprador' | 'grupo' | 'canal';

export const Contexto = createContext<ContextoMensajes>({
  panel: true,
  hoja: false,
  mostrarPanel: () => undefined,
  cerrarPanel: () => undefined,
  refrescarBandeja: () => undefined,
  conversaciones: [],
  estado: 'listo',
  filtro: 'todos',
  busqueda: '',
  abrirNuevo: () => undefined,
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
  opciones,
  silenciado,
  textoPanel = 'Ver detalles',
  tituloMenu,
  hrefCelular = href,
  enCelular = opciones,
}: {
  avatar: ReactNode;
  nombre: ReactNode;
  subtitulo?: ReactNode;
  href?: string;
  opciones: OpcionMenu[];
  /** En celular se dice al lado de quién es: «Silenciada», o la palabra que llegue. */
  silenciado?: boolean | string;
  /** Cómo se llama el lateral cuando no cabe al lado y se abre en un diálogo. */
  textoPanel?: string;
  /** En celular no hay lateral: el menú es una hoja con este título y la cabecera puede llevar a otra parte. */
  tituloMenu?: string;
  hrefCelular?: string | null | undefined;
  enCelular?: OpcionMenu[];
}) {
  const { panel, mostrarPanel, cerrarPanel } = useMensajes();
  const router = useRouter();
  const sinLateral = useMedia('(max-width: 1279px)');
  const celular = useCelular();
  if (celular) {
    const quien = (
      <>
        {avatar}
        <span className="cw-m-cabeza__texto">
          <h1>{nombre}</h1>
          <small>
            {subtitulo}
            {silenciado && ` · ${silenciado === true ? 'Silenciada' : silenciado}`}
          </small>
        </span>
      </>
    );
    return (
      <header className="cw-m-cabeza cs-chat-cabeza">
        <Circulo icono="atras" etiqueta="Volver a Mensajes" href="/mensajes" />
        {hrefCelular ? (
          <Link className="cw-m-cabeza__id" href={hrefCelular}>
            {quien}
          </Link>
        ) : (
          <div className="cw-m-cabeza__id">{quien}</div>
        )}
        <Menu titulo={tituloMenu ?? (typeof nombre === 'string' ? nombre : 'Opciones')} opciones={enCelular} />
      </header>
    );
  }
  const contenido = (
    <>
      {avatar}
      <span className="cw-m-cabeza__texto">
        <b>
          <span>{nombre}</span>
          {silenciado && <Icono nombre="silencio" tam={16} etiqueta="Silenciado" />}
        </b>
        {subtitulo && <small>{subtitulo}</small>}
      </span>
    </>
  );
  const delPanel: OpcionMenu = sinLateral
    ? { texto: textoPanel, icono: 'info', alElegir: mostrarPanel }
    : panel
      ? { texto: 'Ocultar el panel', icono: 'info', alElegir: cerrarPanel }
      : { texto: 'Mostrar el panel', icono: 'info', alElegir: mostrarPanel };
  return (
    <header className="cw-m-cabeza">
      <button type="button" className="cl-btn-icono cw-solo-celular" aria-label="Volver a Mensajes" onClick={() => router.push('/mensajes')}>
        <Icono nombre="atras" />
      </button>
      {href ? (
        <Link className="cw-m-cabeza__id" href={href}>
          {contenido}
        </Link>
      ) : sinLateral ? (
        <button type="button" className="cw-m-cabeza__id" onClick={mostrarPanel}>
          {contenido}
        </button>
      ) : (
        <div className="cw-m-cabeza__id">{contenido}</div>
      )}
      <MenuMas clase="cl-btn-icono cw-m-contorno" ancho={288} opciones={[...opciones, delPanel]} />
    </header>
  );
}

/* ------------------------------------------------------------------------- */
/* Lateral: al lado desde 1280; antes, en un diálogo                         */
/* ------------------------------------------------------------------------- */

export function PanelContexto({ titulo, children }: { titulo: string; children: ReactNode }) {
  const { panel, hoja, cerrarPanel } = useMensajes();
  // En celular, como en la app, lo del lateral está en el perfil, en la rifa o en «Miembros».
  if (useCelular()) return null;
  return (
    <>
      {panel && (
        <aside className="cw-m-lado" aria-label={titulo}>
          {children}
        </aside>
      )}
      <Dialogo abierto={hoja} alCerrar={cerrarPanel} titulo={titulo}>
        <div className="cw-m-lado cw-m-lado--dialogo">{children}</div>
      </Dialogo>
    </>
  );
}

/* ------------------------------------------------------------------------- */
/* Hilo                                                                      */
/* ------------------------------------------------------------------------- */

/** Texto con «teléfono oculto» y «enlace de pago oculto» en su píldora. */
export function TextoChat({ texto }: { texto: string }) {
  return (
    <>
      {trozos(texto).map((t, i) =>
        t.oculto ? (
          <span key={i} className="cl-dato-oculto cw-oculto">
            <Icono nombre="ojo-tachado" tam={16} />
            <span>{t.texto}</span>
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
  desdeArriba,
  cuenta,
  enviados = cuenta,
}: {
  children: ReactNode;
  etiqueta: string;
  rol?: 'log' | 'feed';
  clase?: string;
  /** Lo más reciente va de primero: no baja solo. */
  desdeArriba?: boolean;
  /** Cambia cuando hay mensajes nuevos. */
  cuenta: number;
  /** Los que mandó la persona: con uno propio se baja siempre; con uno ajeno, solo si no estaba leyendo arriba. */
  enviados?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Pegado abajo mientras la persona no suba a leer; sigue pegado si el hilo cambia de alto.
  const pegado = useRef(true);
  const altura = useRef(0);
  // Mientras cargan las fotos el navegador también mueve el hilo: eso no es una persona subiendo a leer.
  const toco = useRef(false);
  const tocar = () => {
    toco.current = true;
  };
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = desdeArriba ? 0 : el.scrollHeight;
    pegado.current = !desdeArriba;
  }, [enviados, desdeArriba]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && pegado.current) el.scrollTop = el.scrollHeight;
  }, [cuenta]);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => {
      if (pegado.current) el.scrollTop = el.scrollHeight;
    });
    const vigilar = () => Array.from(el.children).forEach((c) => obs.observe(c));
    obs.observe(el);
    vigilar();
    // Un renglón que se reemplaza por otro («pensando» por la respuesta) no cambia la cuenta.
    const cambios = new MutationObserver(vigilar);
    cambios.observe(el, { childList: true });
    return () => {
      obs.disconnect();
      cambios.disconnect();
    };
  }, [cuenta]);
  return (
    <div
      ref={ref}
      onScroll={(e) => {
        const el = e.currentTarget;
        // Se despega solo si la persona sube: si lo que creció fue el hilo, sigue pegado.
        const subio = el.scrollTop < altura.current;
        altura.current = el.scrollTop;
        if (desdeArriba) return;
        if (el.scrollHeight - el.scrollTop - el.clientHeight < 48) pegado.current = true;
        else if (subio && toco.current) pegado.current = false;
      }}
      onWheel={tocar}
      onTouchMove={tocar}
      onPointerDown={tocar}
      onKeyDown={tocar}
      className={['cw-m-hilo', clase ?? ''].filter(Boolean).join(' ')}
      role={rol}
      aria-live={rol === 'log' ? 'polite' : undefined}
      aria-label={etiqueta}
      tabIndex={0}
    >
      {children}
    </div>
  );
}

/** Lo que va abajo flota sobre el hilo en celular: el hilo deja libre su alto (`--cs-pie`). */
export function medirPie(el: HTMLElement | null) {
  const caja = el?.closest<HTMLElement>('.cw-m-chat');
  if (!el || !caja || typeof ResizeObserver === 'undefined') return;
  const obs = new ResizeObserver(() => window.requestAnimationFrame(() => caja.style.setProperty('--cs-pie', `${el.offsetHeight}px`)));
  obs.observe(el);
  return () => obs.disconnect();
}

/** Separadores de día entre mensajes. */
export function conDias<T extends { fecha: string }>(lista: T[], pintar: (m: T) => ReactNode, clave: (m: T) => string): ReactNode[] {
  const salida: ReactNode[] = [];
  let ultimo = '';
  for (const m of lista) {
    const dia = fecha(m.fecha);
    if (dia !== ultimo) {
      salida.push(
        <p key={`dia-${dia}-${clave(m)}`} className="cw-m-dia">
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

/** Foto de un mensaje: el servidor solo la entrega con sesión, así que se baja con el repositorio. */
function FotoMensaje({ ruta }: { ruta: string }) {
  const foto = useConsulta(async (r) => URL.createObjectURL((await r.descargar(ruta)).contenido), [ruta]);
  if (foto.estado === 'error') return <TextoChat texto="No pudimos cargar la foto." />;
  if (foto.estado === 'cargando') return <Esqueleto alto={160} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="cw-m-imagen" src={foto.datos} alt="Foto del mensaje" />;
}

/** «Enviando…» solo si se demora: con buena red el mensaje sale de una vez y la burbuja no cambia de tamaño. */
function useDemora(enviando: boolean): boolean {
  const [demora, setDemora] = useState(false);
  useEffect(() => {
    if (!enviando) return;
    const t = setTimeout(() => setDemora(true), 1200);
    return () => {
      clearTimeout(t);
      setDemora(false);
    };
  }, [enviando]);
  return enviando && demora;
}

/** Burbuja con la hora adentro y su menú (Copiar · Reportar mensaje). */
export function Burbuja({
  m,
  avatar,
  autor,
  alReportar,
  alReintentar,
}: {
  m: MensajeLocal;
  /** En los grupos, abajo a la izquierda. */
  avatar?: ReactNode;
  autor?: ReactNode;
  alReportar?: () => void;
  alReintentar?: () => void;
}) {
  const propia = m.autor === 'yo';
  const demora = useDemora(m.estado === 'enviando' && !m.fallido);
  const celular = useCelular();
  const [menu, setMenu] = useState(false);
  const largo = useLargo(() => setMenu(true));
  const opciones: OpcionMenu[] = [
    { texto: 'Copiar', icono: 'copiar', alElegir: () => void copiar(textoPlano(m.texto), 'Copiamos el mensaje.') },
    ...(alReportar && !propia ? [{ texto: 'Reportar mensaje', icono: 'reportar' as const, alElegir: alReportar }] : []),
  ];
  return (
    <div className={`cw-m-msj${propia ? ' is-propia' : ''}`}>
      {autor && !celular && <span className={`cw-m-autor${avatar ? ' cw-m-autor--sangria' : ''}`}>{autor}</span>}
      <div className="cw-m-msj__fila">
        {avatar}
        <div className={`cl-burbuja ${propia ? 'cl-burbuja--propia' : 'cl-burbuja--ajena'}`} {...(celular ? largo : {})}>
          {autor && celular && <span className="cw-m-autor">{autor}</span>}
          {m.imagen ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="cw-m-imagen" src={m.imagen} alt="Foto que enviaste" />
          ) : (
            <>
              {m.fotos?.map((f) => <FotoMensaje key={f} ruta={f} />)}
              {m.texto && <TextoChat texto={m.texto} />}
            </>
          )}
          {!m.fallido && (
            <span className="cl-burbuja__hora">
              {hora(m.fecha)}
              {demora ? ' · Enviando…' : propia && m.estado === 'visto' ? ' · Visto' : ''}
            </span>
          )}
        </div>
        {celular ? (
          <>
            <button type="button" className="cs-al-foco" onClick={() => setMenu(true)}>
              Opciones del mensaje
            </button>
            <HojaOpciones abierto={menu} alCerrar={() => setMenu(false)} titulo="Mensaje" opciones={opciones} />
          </>
        ) : (
          <MenuMas className="cw-m-msj__mas" clase="cl-btn-icono cw-m-chico" ancho={240} lado={propia ? 'derecha' : 'izquierda'} opciones={opciones} />
        )}
      </div>
      {m.fallido && (
        <p className="cw-m-fallo" role="alert">
          {!celular && <Icono nombre="alerta" tam={16} />}
          {celular ? 'No se envió ·' : 'No se envió'}
          <button type="button" className="cl-enlace" onClick={alReintentar}>
            Reintentar
          </button>
        </p>
      )}
      {propia && m.ocultos?.includes('telefono') && (celular ? <AvisoCandado texto={AVISO_TELEFONO_REMITENTE} /> : <p className="cw-m-nota-msj">{AVISO_TELEFONO_REMITENTE}</p>)}
      {propia && m.ocultos?.includes('enlace_pago') && (celular ? <AvisoCandado texto={AVISO_ENLACE_REMITENTE} /> : <p className="cw-m-nota-msj">{AVISO_ENLACE_REMITENTE}</p>)}
    </div>
  );
}

/** En celular: candado y la primera frase en negrita. */
export function AvisoCandado({ texto }: { texto: string }) {
  const i = texto.indexOf('. ');
  return (
    <div className="cs-candado" role="note">
      <Icono nombre="candado" tam={20} />
      <p>
        {i > 0 && <b>{texto.slice(0, i + 1)} </b>}
        {i > 0 ? texto.slice(i + 2) : texto}
      </p>
    </div>
  );
}

/** Aviso bajo un mensaje con un dato que ocultamos (lo ve quien lo recibe) o sobre la barra de escribir. */
export function AvisoBloqueo({ texto, acciones }: { texto: string; acciones?: ReactNode }) {
  return (
    <p className="cw-m-bloqueo" role="note">
      {texto} {acciones}
    </p>
  );
}

/* ------------------------------------------------------------------------- */
/* Barra de escribir                                                         */
/* ------------------------------------------------------------------------- */

export function Redactar({
  marcador,
  ayuda = marcador,
  alEnviar,
  adjuntar,
  deshabilitado,
  ocupado,
  alDetener,
  avisoTelefono = true,
  bloqueoExterno,
  sugerencias,
  pie,
  borrador,
}: {
  /** Nombre accesible del campo. */
  marcador: string;
  /** Texto gris del campo, si es distinto del nombre. */
  ayuda?: string;
  /** Devuelve false si el texto no se debe borrar. */
  alEnviar: (texto: string) => unknown;
  adjuntar?: { alElegirFoto: (f: File) => void; alCompartirRifa: () => void };
  deshabilitado?: boolean;
  /** Mientras el asistente piensa: el botón pasa a «Detener». */
  ocupado?: boolean;
  alDetener?: () => void;
  avisoTelefono?: boolean;
  bloqueoExterno?: ReactNode;
  /** Chips encima de la barra. */
  sugerencias?: ReactNode;
  /** Línea pequeña debajo de la barra. */
  pie?: ReactNode;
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
    setConTarjeta(false);
    if (claveBorrador) guardarBorrador(claveBorrador, t);
  };
  const tactil = useMedia('(pointer: coarse)');
  const celular = useCelular();
  /** En el celular se avisa antes de mandarlo, como en la app; el servidor tampoco lo deja pasar. */
  const [conTarjeta, setConTarjeta] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const camara = useRef<HTMLInputElement>(null);
  const id = useId();

  // Crece hasta 5 líneas.
  useLayoutEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 24 * 5 + 20)}px`;
  }, [texto]);

  const enviar = () => {
    const limpio = texto.trim();
    if (!limpio || deshabilitado) return;
    if (celular && avisoTelefono && pareceTarjeta(limpio)) return setConTarjeta(true);
    if (alEnviar(limpio) !== false) setTexto('');
  };

  const telefono = avisoTelefono && pareceTelefono(texto);
  const elegir = (f?: File) => {
    if (f) adjuntar?.alElegirFoto(f);
  };
  const entradaImagen = {
    type: 'file',
    accept: 'image/jpeg,image/png',
    hidden: true,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      elegir(e.target.files?.[0]);
      e.target.value = '';
    },
  };

  return (
    <div className="cw-m-pie" ref={medirPie}>
      {celular && sugerencias}
      {conTarjeta && <AvisoCandado texto={AVISO_TARJETA} />}
      {telefono && celular && !conTarjeta && (
        <div role="status" id={`${id}-tel`}>
          <Aviso>Parece un número de teléfono. Lo ocultaremos al enviar.</Aviso>
        </div>
      )}
      {telefono && !celular && (
        <p className="cw-m-aviso-barra" role="status" id={`${id}-tel`}>
          <Icono nombre="ojo-tachado" tam={16} />
          Parece un número de teléfono. Lo ocultaremos al enviar.
        </p>
      )}
      {bloqueoExterno}
      {!celular && sugerencias}
      <div className="cw-m-redactar">
        {adjuntar && celular && (
          <Menu
            titulo="Compartir"
            etiqueta="Adjuntar"
            icono="mas"
            opciones={[
              { texto: 'Tomar una foto', icono: 'camara', alElegir: () => camara.current?.click() },
              { texto: 'Elegir de la galería', icono: 'imagen', alElegir: () => archivo.current?.click() },
              { texto: 'Compartir una rifa', icono: 'rifas', alElegir: adjuntar.alCompartirRifa },
            ]}
          />
        )}
        {adjuntar && !celular && (
          <MenuMas
            etiqueta="Adjuntar"
            icono="mas"
            lado="izquierda"
            opciones={[
              { texto: 'Subir una imagen', icono: 'imagen', alElegir: () => archivo.current?.click() },
              ...(tactil ? [{ texto: 'Usar la cámara', icono: 'camara' as const, alElegir: () => camara.current?.click() }] : []),
              { texto: 'Compartir una rifa', icono: 'boleto', alElegir: adjuntar.alCompartirRifa },
            ]}
          />
        )}
        {adjuntar && (
          <>
            <input ref={archivo} {...entradaImagen} />
            <input ref={camara} capture="environment" {...entradaImagen} />
          </>
        )}
        <textarea
          ref={campo}
          rows={1}
          value={texto}
          placeholder={ayuda}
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
        {ocupado ? (
          <button type="button" className="cl-btn-icono cl-btn-icono--tinta" aria-label="Detener" onClick={alDetener}>
            <span className="cw-m-cuadro" aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className="cl-btn-icono cl-btn-icono--compra" aria-label="Enviar" disabled={!texto.trim() || deshabilitado} onClick={enviar}>
            <Icono nombre={celular ? 'enviar' : 'arriba'} />
          </button>
        )}
      </div>
      {pie && <p>{pie}</p>}
    </div>
  );
}

/** Franja amarilla bajo la cabecera cuando no hay internet. */
export function FranjaSinRed({ texto = 'Sin conexión. Esto es lo último que cargó.' }: { texto?: string }) {
  const sinRed = useSinRed();
  if (!sinRed) return null;
  return (
    <p className="cw-m-sinred" role="status">
      <Icono nombre="sin-red" tam={20} />
      {texto}
    </p>
  );
}

/** Lo que va en lugar de la barra de escribir (bloqueado, fuera del grupo…). */
export function FranjaSinEscribir({ texto, accion }: { texto: string; accion?: ReactNode }) {
  return (
    <div className="cw-m-cerrado" role="status" ref={medirPie}>
      <p>{texto}</p>
      {accion}
    </div>
  );
}
