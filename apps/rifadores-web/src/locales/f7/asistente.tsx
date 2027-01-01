'use client';

/**
 * Asistente de Clover (R27): la conversación que comparten la página `/asistente` y el panel que se abre desde cualquier
 * pantalla. Las respuestas y sus tarjetas salen del repositorio. Siempre dice que es una inteligencia artificial y nada
 * cambia sin que se confirme viendo el antes y el después.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import {
  ErrorRepositorio,
  formatearFecha,
  formatearHora,
  formatearPorcentaje,
  frasePendientes,
  pendientesDeBorrador,
  simular,
  type BloqueAsistente,
  type BorradorRifa,
  type DatoBloque,
  type MensajeAsistente,
  type PasoAsistente,
  type Rifa,
  type SugerenciaAsistente,
  type Video,
} from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { AreaTexto, Boton, BotonIcono, Campo, Chip, Icono } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo, EstadoCentrado, MiniaturaPremio, horaAhora, useCelular } from '@/locales/kit';
import { AvatarIA, Caja, Confirmar, ErrorPagina, HojaFilas, MenuMas, copiar, errorArchivo, useAvisos, useEstable } from '@/locales/f7m/comun';
import { Compositor } from '@/locales/f7m/compositor';
import { AntesDespues } from '@/locales/f7m/dialogos';
import { sinCortar } from '@/locales/f5/comun';
import { topesDe } from '@/locales/f5/minima';
import { nombreEnCelular, pasoGuardado, PASOS, pasosDe } from '@/locales/f5/pasos';
import { preguntaPorMinimo, TarjetaMinimo, textoMinimo } from './asistente-minimo';
import type { PremioConFoto } from '@/datos/fotos';

export const NOTA_ASISTENTE = 'El asistente es una inteligencia artificial y puede equivocarse. No cambia nada sin tu confirmación.';
export const SOPORTE = '/historial?estado=soporte';

// ---------------------------------------------------------------- De qué se habla

export type Contexto = 'crear-rifa' | 'video' | 'chat' | 'pregunta';
export type Juego = 'crear' | 'video';
type Pendientes = BloqueAsistente & { tipo: 'pendientes' };

/** «Paso 4 de 6»: sin el de la garantía en una «Verificada por Clover». */
export function textoPaso(n: number, conPoliza: boolean): string {
  const pasos = pasosDe(conPoliza);
  return `${Math.max(1, pasos.filter((p) => p.n <= n).length)} de ${pasos.length}`;
}

/** Paso de crear rifa según la ruta (`/crear/evidencias` → 5). */
export function pasoDeRuta(ruta: string): number {
  return PASOS.find((p) => ruta.startsWith(p.ruta))?.n ?? 5;
}

export const rutaPaso = (n: number): string => PASOS[n - 1]?.ruta ?? '/crear/evidencias';
/** Los pasos del servidor en los de la web («Dónde» y «Sorteo» van juntos allá). */
const PASO_WEB: Record<PasoAsistente, number> = { premio: 1, numeros: 2, sorteo: 4, evidencias: 5, poliza: 6, resumen: 7 };
const PASO_API: PasoAsistente[] = ['premio', 'numeros', 'sorteo', 'sorteo', 'evidencias', 'poliza', 'resumen'];

export interface Escena {
  /** Sin rifas ni borrador: la conversación es general. */
  general: boolean;
  titulo: string;
  premio: PremioConFoto | undefined;
  porcentajeMinimo: number;
  /** Precio del boleto de la rifa que se arma y hasta dónde llega una compra mínima. */
  precio: number | undefined;
  topes: { topeBoletos: number; topePesos: number };
  /** Video en revisión. */
  video: Video | null;
  rifa: Rifa | null;
  borrador: BorradorRifa | null;
  /** Se está armando una rifa: hay borrador, o es el ejemplo. */
  creando: boolean;
  paso: number;
  conPoliza: boolean;
  pendientes: Pendientes;
  sugerencias: Record<Contexto, SugerenciaAsistente[]>;
  ejemplo: boolean;
}

export function useEscena() {
  return useDatos(async (r): Promise<Escena> => {
    const [rifas, reglas, b, videos, crear, video, chat, pregunta] = await Promise.all([
      r.listarRifas(),
      r.obtenerReglas(),
      r.obtenerBorrador(),
      r.listarVideos(),
      r.sugerenciasAsistente('crear-rifa'),
      r.sugerenciasAsistente('video'),
      r.sugerenciasAsistente('chat'),
      r.sugerenciasAsistente('pregunta'),
    ]);
    const rifa = rifas.find((x) => x.estado === 'En venta') ?? rifas[0] ?? null;
    const ejemplo = r.origen !== 'api';
    const conPoliza = !reglas.porcentajes.sinPagoPrevio;
    const boletos = b?.boletos ?? (ejemplo ? rifa?.boletos : undefined);
    const precio = b?.precio ?? (ejemplo ? rifa?.precio : undefined);
    const valorPremio = b?.premio.valor ?? (ejemplo ? rifa?.premio.valor : undefined) ?? 0;
    const adelanto = conPoliza && boletos && precio ? simular({ boletos, precio, valorPremio, porcentajes: reglas.porcentajes }).adelanto.total : 0;
    return {
      general: !rifa && !b,
      titulo: b?.premio.nombre || (b ? 'Tu rifa' : (rifa?.titulo ?? 'Tu rifa')),
      premio: b?.premio ?? rifa?.premio,
      porcentajeMinimo: reglas.porcentajes.premioMinimo.valor,
      precio,
      topes: topesDe(reglas),
      video: videos.find((v) => v.estado === 'En revisión') ?? null,
      rifa,
      borrador: b,
      creando: Boolean(b) || (ejemplo && Boolean(rifa)),
      paso: b ? pasoGuardado(b, conPoliza).n : 5,
      conPoliza,
      pendientes: pendientesDeBorrador(b, adelanto, !b && ejemplo && Boolean(rifa)),
      sugerencias: { 'crear-rifa': crear, video, chat, pregunta },
      ejemplo,
    };
  }, []);
}

// ---------------------------------------------------------------- Conversación

interface Adjunto {
  icono: NombreIcono;
  texto: string;
}

export type Item =
  | { id: number; k: 'presentacion' }
  | { id: number; k: 'propia'; texto: string; hora: string; adjunto?: Adjunto; archivo?: File; /** Por qué no salió. */ error?: string }
  | { id: number; k: 'mensaje'; mensaje: MensajeAsistente }
  | { id: number; k: 'falta' }
  /** ¿Conviene una compra mínima? `precio`, si no es el de la rifa que se está viendo. */
  | { id: number; k: 'minimo'; precio?: number }
  | { id: number; k: 'no-lee' }
  /** Lee la factura, o escucha el video. */
  | { id: number; k: 'leyendo'; video?: boolean }
  | { id: number; k: 'sugeridas'; contexto: Contexto }
  | { id: number; k: 'aplicada'; que: 'descripcion' | 'factura'; texto: string; accionId: string; puedeDeshacer: boolean }
  | { id: number; k: 'texto'; texto: string }
  | { id: number; k: 'espera' };

/** Pieza del hilo antes de tener `id`. */
type SinId<T> = T extends unknown ? Omit<T, 'id'> : never;
export type NuevoItem = SinId<Item>;

/** Lo que se confirma en un diálogo. */
export type DialogoAsistente = (BloqueAsistente & { tipo: 'sugerencia' | 'factura' | 'guion' }) | 'borrar' | 'como' | 'leer' | 'texto' | 'guardadas' | null;

export const CHIPS: Record<Juego, readonly (readonly [string, string])[]> = {
  crear: [
    ['falta', 'Qué me falta'],
    ['descripcion', 'Mejorar la descripción'],
    ['factura', 'Leer mi factura'],
    ['regla', 'La regla del premio'],
    ['minimo', 'Poner una compra mínima'],
  ],
  video: [
    ['guion', 'Un guion de 30 segundos'],
    ['subtitulos', 'Escribir los subtítulos'],
    ['revision', 'Revisar antes de enviar'],
  ],
};

/** Con la rifa ya enviada no hay nada que llenar: sirve lo que ayuda a venderla. */
const CHIPS_PUBLICADA: readonly (readonly [string, string])[] = [
  ['compartir', 'Un texto para compartir'],
  ['guion', 'Un guion de 30 segundos'],
  ['garantias', 'Sus garantías'],
];

/** Lo que pregunta cada atajo. */
const preguntaDe = (chip: string, e: Escena): string =>
  ({
    regla: `¿Cómo funciona la regla del ${formatearPorcentaje(e.porcentajeMinimo)}?`,
    descripcion: 'Ayúdame a mejorar la descripción',
    otra: 'Escribe otra versión de la descripción',
    falta: '¿Qué me falta para enviarla a revisión?',
    minimo: '¿Me conviene poner un mínimo?',
    compartir: 'Escribe un texto para compartir mi rifa',
    garantias: '¿Qué garantías tiene mi rifa?',
    guion: 'Hazme un guion de 30 segundos',
    'otro-guion': 'Escribe otro guion',
    subtitulos: 'Ponle subtítulos a mi video',
    revision: 'Revisa mi video antes de enviarlo',
  })[chip] ?? chip;

const MAX_ARCHIVO = 10 * 1024 * 1024;
const SIN_RED = 'No se envió. Elige para reintentar';
const esVideo = (f: File) => f.type.startsWith('video/') || /\.(mp4|mov)$/i.test(f.name);
/** Lo que se le pide con cada archivo. */
const pedidoDe = (f: File) => (esVideo(f) ? 'Ponle subtítulos a mi video' : 'Lee mi factura');
const porQue = (e: unknown, siNo: string) => (e instanceof ErrorRepositorio && e.codigoApi && e.codigo !== 'red' ? e.message : siNo);
const iconoArchivo = (nombre: string): NombreIcono => (/\.pdf$/i.test(nombre) ? 'factura' : /\.(mp4|mov)$/i.test(nombre) ? 'video' : 'imagen');

/** Un mensaje guardado, como pieza del hilo. */
const itemDe = (m: MensajeAsistente): NuevoItem => (m.autor === 'yo' ? { k: 'propia', texto: m.texto, hora: m.instante ? formatearHora(m.instante) : '' } : { k: 'mensaje', mensaje: m });

interface OpcionesConversacion {
  juego?: Juego;
  /** Conversación guardada que se sigue. */
  charla?: { id: string; mensajes: MensajeAsistente[] };
  /** Paso de crear en el que se abrió. */
  paso?: number;
  /** Empieza otra; la que está abierta queda guardada. */
  alNueva?: () => void;
  /** Cambió la lista: empezó una o se borró. */
  alCambiar?: () => void;
  alBorrar?: () => void;
}

export function useConversacion(escena: Escena, inicial: NuevoItem[], { juego = 'crear', charla, paso, alNueva, alCambiar, alBorrar }: OpcionesConversacion = {}) {
  const repo = useRepositorio();
  const celular = useCelular();
  const router = useRouter();
  const avisos = useAvisos();
  const { mostrar } = avisos;
  const primeros = charla ? charla.mensajes.map(itemDe) : inicial;
  const sec = useRef(primeros.length);
  const [items, setItems] = useState<Item[]>(() => primeros.map((x, i) => ({ ...x, id: i }) as Item));
  const [dialogo, setDialogo] = useState<DialogoAsistente>(null);
  const [ocupado, setOcupado] = useState(false);
  /** Propuestas que ya se resolvieron en esta visita: sus botones se apagan. */
  const [resueltas, setResueltas] = useState<string[]>([]);
  const [enUso, setEnUso] = useState<string | null>(null);
  const [deshechas, setDeshechas] = useState<string[]>([]);
  /** Lo aplicado cambió la rifa guardada en el servidor. */
  const [aplico, setAplico] = useState(false);
  /** La conversación se crea con el primer mensaje: abrir el asistente no deja una vacía. */
  const idCharla = useRef<Promise<string> | null>(charla ? Promise.resolve(charla.id) : null);

  const conId = (n: NuevoItem) => ({ ...n, id: ++sec.current }) as Item;
  const agregar = useCallback((...nuevos: NuevoItem[]) => setItems((xs) => [...xs, ...nuevos.map(conId)]), []);

  const abrir = () => {
    if (!idCharla.current) {
      const rifaId = escena.borrador?.id ?? escena.rifa?.id;
      const pasoApi = escena.creando ? PASO_API[(paso ?? escena.paso) - 1] : undefined;
      const nueva = repo.crearCharlaAsistente(rifaId ? { rifaId, ...(pasoApi ? { paso: pasoApi } : {}) } : undefined).then((x) => x.id);
      nueva.catch(() => (idCharla.current = null));
      idCharla.current = nueva;
    }
    return idCharla.current;
  };

  const consultar = async (texto: string, idPropia: number, archivo?: File) => {
    const id = ++sec.current;
    const primera = !idCharla.current;
    setItems((xs) => [...xs.map((x) => (x.id === idPropia && x.k === 'propia' ? { id: x.id, k: x.k, texto: x.texto, hora: x.hora, ...(x.adjunto ? { adjunto: x.adjunto } : {}), ...(x.archivo ? { archivo: x.archivo } : {}) } : x)), archivo ? { id, k: 'leyendo', ...(esVideo(archivo) ? { video: true } : {}) } : { id, k: 'espera' }]);
    try {
      const mensaje = await repo.enviarAlAsistente(await abrir(), texto, archivo ? { archivo, nombre: archivo.name, ...(esVideo(archivo) ? { proposito: 'video_contenido' as const } : {}) } : undefined);
      // La respuesta llena la misma burbuja que decía «Escribiendo»: si fuera otra, el chat daría un salto.
      setItems((xs) => xs.map((x) => (x.id === id ? { id, k: 'mensaje', mensaje } : x)));
      if (primera) alCambiar?.();
    } catch (e) {
      const error = porQue(e, SIN_RED);
      setItems((xs) => xs.filter((x) => x.id !== id).map((x) => (x.id === idPropia && x.k === 'propia' ? { ...x, error } : x)));
    }
  };

  const preguntar = (texto: string) => {
    const t = texto.trim();
    if (!t) return;
    const id = ++sec.current;
    setItems((xs) => [...xs, { id, k: 'propia', texto: t, hora: horaAhora() }]);
    if (preguntaPorMinimo(t)) return agregar({ k: 'minimo' });
    void consultar(t, id);
  };

  const adjuntar = (f: File | undefined) => {
    if (!f) return;
    const mal = esVideo(f) ? errorArchivo('video_contenido', f) : '';
    if (mal) return mostrar(mal, { icono: 'alerta' });
    const legible = esVideo(f) || (/\.(pdf|jpe?g|png)$/i.test(f.name) && f.size <= MAX_ARCHIVO);
    const id = ++sec.current;
    setItems((xs) => [...xs, { id, k: 'propia', texto: '', hora: horaAhora(), adjunto: { icono: iconoArchivo(f.name), texto: f.name }, archivo: f }]);
    if (legible) void consultar(pedidoDe(f), id, f);
    else agregar({ k: 'no-lee' });
  };

  /** Con datos reales, «Lee mi factura» abre el selector; con el ejemplo se usa la del ejemplo. */
  const elegirFactura = useRef<() => void>(() => undefined);
  /** El compositor dice cómo abrir su selector de archivos. */
  const alElegirFactura = useCallback((abrir: () => void) => void (elegirFactura.current = abrir), []);
  const elegirVideo = useRef<() => void>(() => undefined);
  const alElegirVideo = useCallback((abrir: () => void) => void (elegirVideo.current = abrir), []);
  const chip = (c: string) => {
    // En celular, como en la app: los subtítulos piden el video, y la revisión, el texto que se va a revisar.
    if (celular && !escena.ejemplo && c === 'subtitulos') return elegirVideo.current();
    if (celular && !escena.ejemplo && c === 'revision') return setDialogo('texto');
    if (celular && c === 'factura' && !escena.ejemplo) return setDialogo('leer');
    if (c !== 'factura') return preguntar(preguntaDe(c, escena));
    if (escena.ejemplo) adjuntar(new File(['ejemplo'], 'factura-moto.pdf', { type: 'application/pdf' }));
    else elegirFactura.current();
  };

  const aplicar = async (b: BloqueAsistente & { tipo: 'sugerencia' | 'factura' | 'guion' }) => {
    setOcupado(true);
    try {
      const r = await repo.confirmarCambioAsistente(b.accionId);
      setResueltas((x) => [...x, b.accionId]);
      if (b.tipo !== 'factura') setEnUso(b.accionId);
      if (b.tipo === 'guion') {
        if (escena.rifa) router.push(`/videos/nuevo?estado=eligiendo&rifa=${encodeURIComponent(escena.rifa.id)}&texto=${encodeURIComponent(b.resumen)}`);
      } else {
        setAplico(true);
        agregar({ k: 'aplicada', que: b.tipo === 'factura' ? 'factura' : 'descripcion', texto: r.aviso, accionId: b.accionId, puedeDeshacer: r.puedeDeshacer });
      }
    } catch (e) {
      mostrar(porQue(e, 'No pudimos aplicar el cambio. Todo sigue como estaba.'), { icono: 'alerta' });
    }
    setOcupado(false);
    setDialogo(null);
  };

  return {
    items,
    juego,
    chip,
    preguntar,
    adjuntar,
    alElegirFactura,
    alElegirVideo,
    dialogo,
    setDialogo,
    ocupado,
    aplicar,
    aplico,
    resuelta: (accionId: string) => resueltas.includes(accionId),
    /** La que la persona aceptó y sigue puesta. */
    usada: (accionId: string) => accionId === enUso && !deshechas.includes(accionId),
    deshecha: (accionId: string) => deshechas.includes(accionId),
    agregar,
    descartar: (accionId: string) => {
      setResueltas((x) => [...x, accionId]);
      agregar({ k: 'texto', texto: 'Listo. No cambié nada.' });
      // Si no llega, la propuesta igual vence sola.
      repo.descartarCambioAsistente(accionId).catch(() => undefined);
    },
    empezarOtra: () => {
      if (alNueva) return alNueva();
      idCharla.current = null;
      setItems([]);
    },
    textoDelVideo: escena.video?.texto ?? '',
    deshacer: async (accionId: string) => {
      try {
        mostrar(await repo.deshacerCambioAsistente(accionId));
        setDeshechas((x) => [...x, accionId]);
      } catch (e) {
        mostrar(porQue(e, 'No pudimos deshacer el cambio. Inténtalo de nuevo.'), { icono: 'alerta' });
      }
    },
    pausar: async () => {
      try {
        agregar({ k: 'texto', texto: await repo.pausarAsistente() });
      } catch (e) {
        mostrar(porQue(e, 'No pudimos guardarlo. Inténtalo de nuevo.'), { icono: 'alerta' });
      }
    },
    reintentar: (it: Item & { k: 'propia' }) => void consultar(it.archivo ? pedidoDe(it.archivo) : it.texto, it.id, it.archivo),
    copiarTexto: async (t: string, dicho = 'Copiaste el texto.') => mostrar((await copiar(t)) ? dicho : 'Tu navegador no dejó copiar el texto.', { icono: 'copiar' }),
    avisos: avisos.dibujo,
    borrar: async () => {
      setOcupado(true);
      try {
        if (idCharla.current) await repo.borrarCharlaAsistente(await idCharla.current);
        idCharla.current = null;
        setItems([]);
        alCambiar?.();
        alBorrar?.();
      } catch (e) {
        mostrar(porQue(e, 'No pudimos borrar la conversación. Inténtalo de nuevo.'), { icono: 'alerta' });
      }
      setOcupado(false);
      setDialogo(null);
    },
  };
}

export type Conversacion = ReturnType<typeof useConversacion>;

// ---------------------------------------------------------------- Piezas del hilo

/** Respuesta del asistente: su firma y el contenido sobre la página, sin burbuja. */
function Respuesta({ texto, equipo, children }: { texto?: ReactNode; equipo?: boolean; children?: ReactNode }) {
  return (
    <div className="rw-ia-respuesta">
      <p className="rw-ia-firma">
        {equipo ? null : <AvatarIA lado={22} />}
        <span>{equipo ? 'Equipo de Clover' : <>Asistente · <span>Inteligencia artificial</span></>}</span>
      </p>
      {texto ? <p>{typeof texto === 'string' ? sinCortar(texto) : texto}</p> : null}
      {children}
    </div>
  );
}

const Botones = ({ children }: { children: ReactNode }) => <div className="rw-ia-botones">{children}</div>;

export function ListaFalta({ b, conPoliza }: { b: Pendientes; conPoliza: boolean }) {
  const celular = useCelular();
  const { listos, total } = b;
  const primera = b.filas.find((p) => !p.listo);
  return (
    <>
      <div className="rw-ia-avance">
        <p>
          <b>
            Llevas {listos} de {total}
          </b>
          <span>{total === listos ? (celular ? '' : 'Todo listo') : celular && total - listos === 1 ? 'Falta 1' : `Faltan ${total - listos}`}</span>
        </p>
        <progress value={listos} max={total} aria-label={`Llevas ${listos} de ${total}`} />
      </div>
      <ul className="rw-m-lista">
        {b.filas.map((p) => {
          const n = PASO_WEB[p.paso];
          // «Premio: Sube al menos 3 fotos.» llega en una sola línea.
          const [titulo = p.texto, ...detalle] = celular && !p.listo ? p.texto.split(': ') : [p.texto];
          return (
            <li key={p.texto}>
              {p.listo ? (
                <div>
                  <span>
                    <b>{p.texto}</b>
                  </span>
                  <Icono nombre="check" tamano={20} etiqueta="Listo" />
                </div>
              ) : (
                <Link href={rutaPaso(n)}>
                  <span>
                    <b>{titulo}</b>
                    {celular ? (
                      <small>{detalle.join(': ') || nombreEnCelular(PASOS[n - 1]?.n ?? 7, !conPoliza)}</small>
                    ) : (
                      <small>
                        Paso {textoPaso(n, conPoliza).split(' ')[0]} · {PASOS[n - 1]?.nombre}
                      </small>
                    )}
                  </span>
                  <Icono nombre="adelante" tamano={20} />
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {b.pie ? <p className="rw-m-apoyo">{b.pie}</p> : null}
      <Boton bloque href={rutaPaso(primera ? PASO_WEB[primera.paso] : 7)} comoEnlace={Link}>
        {!primera ? 'Revisar y enviar' : primera.texto === 'Factura del premio' ? 'Subir la factura' : 'Seguir donde ibas'}
      </Boton>
    </>
  );
}

function TablaDatos({ filas }: { filas: readonly DatoBloque[] }) {
  return (
    <dl className="rw-ia-datos">
      {filas.map((f) => (
        <div key={f.etiqueta}>
          <dt>
            {f.etiqueta}
            {f.nota ? (
              <small>
                {f.revisar ? <Icono nombre="alerta" tamano={16} /> : null}
                {sinCortar(f.nota)}
              </small>
            ) : null}
          </dt>
          <dd>{sinCortar(f.valor)}</dd>
        </div>
      ))}
    </dl>
  );
}

const conAlerta = (cumple: boolean) => <Caja icono={cumple ? 'check' : 'alerta'} lado={44} />;

/** Una tarjeta de la respuesta. */
function Bloque({ b, e, c }: { b: BloqueAsistente; e: Escena; c: Conversacion }) {
  const celular = useCelular();
  const lista = 'accionId' in b && c.resuelta(b.accionId);
  const usada = 'accionId' in b && c.usada(b.accionId);
  switch (b.tipo) {
    case 'calculo':
      return (
        <>
          <div className="rw-ia-regla">
            <b>Tu premio debe valer al menos</b>
            <strong>{sinCortar(b.minimo)}</strong>
            <span>{sinCortar(b.detalle)}</span>
          </div>
          <p className="rw-ia-cumple">
            <Icono nombre={b.cumple ? 'check' : 'alerta'} tamano={20} />
            {sinCortar(b.estado)}
          </p>
          {e.creando ? (
            <Botones>
              <Boton compacto variante="secundario" href={rutaPaso(2)} comoEnlace={Link}>
                Ver números y precio
              </Boton>
            </Botones>
          ) : null}
        </>
      );
    case 'pendientes':
      return <ListaFalta b={b} conPoliza={e.conPoliza} />;
    case 'sugerencia':
      return (
        <>
          <p className="rw-ia-propuesta">{sinCortar(b.texto)}</p>
          <Botones>
            {b.cambio ? (
              <>
                <Boton compacto icono={usada ? 'check' : undefined} deshabilitado={lista} onClick={() => c.setDialogo(b)}>
                  {usada ? 'Ya usas este texto' : 'Usar este texto'}
                </Boton>
                <Boton compacto variante="secundario" onClick={() => c.chip('otra')}>
                  Escribir otra
                </Boton>
              </>
            ) : null}
            <Boton compacto variante={b.cambio ? 'secundario' : 'principal'} icono="copiar" onClick={() => void c.copiarTexto(b.texto)}>
              {b.cambio ? 'Copiar' : 'Copiar este texto'}
            </Boton>
          </Botones>
        </>
      );
    case 'factura':
      return (
        <>
          {b.filas.length ? <TablaDatos filas={b.filas} /> : null}
          {b.nota ? <p>{sinCortar(b.nota)}</p> : null}
          <Botones>
            <Boton compacto deshabilitado={lista} onClick={() => c.setDialogo(b)}>
              {celular ? 'Llenar evidencias' : 'Llenar pruebas'}
            </Boton>
            <Boton compacto variante="secundario" deshabilitado={lista} onClick={() => c.descartar(b.accionId)}>
              No, gracias
            </Boton>
            <ElegirArchivo alElegir={c.adjuntar} secundario />
          </Botones>
        </>
      );
    case 'guion':
      return (
        <>
          <ol className="rw-ia-guion">
            {b.tramos.map((f) => (
              <li key={f.tiempo}>
                <b>{f.tiempo}</b>
                <span>
                  {f.dices}
                  <small>Se ve: {f.imagen}</small>
                </span>
              </li>
            ))}
          </ol>
          <Botones>
            {e.rifa?.estado === 'En venta' ? (
              <Boton compacto icono={usada ? 'check' : undefined} deshabilitado={lista} onClick={() => c.setDialogo(b)}>
                {usada ? 'Ya usas este texto' : 'Usar como texto'}
              </Boton>
            ) : null}
            <Boton compacto variante="secundario" onClick={() => c.chip('otro-guion')}>
              Escribir otro
            </Boton>
            <Boton compacto variante="secundario" icono="copiar" onClick={() => void c.copiarTexto(b.tramos.map((f) => `${f.tiempo}: ${f.dices} (se ve: ${f.imagen})`).join('\n'))}>
              Copiar
            </Boton>
          </Botones>
        </>
      );
    case 'subtitulos':
      return (
        <>
          <div className="rw-ia-subtitulos">
            <span className="rw-ia-video">
              <MiniaturaPremio premio={e.premio} tono="pino" className="rw-ia-video__foto" />
              {e.video?.duracion ? <b>{e.video.duracion}</b> : null}
            </span>
            <ol>
              {b.lineas.map((f) => (
                <li key={f.tiempo}>
                  <small>
                    {f.tiempo}
                    {f.alerta ? <Icono nombre="alerta" tamano={16} etiqueta="Revisar" /> : null}
                  </small>
                  {sinCortar(f.texto)}
                </li>
              ))}
            </ol>
          </div>
          {b.observaciones.map((o) => (
            <p key={o}>{o}</p>
          ))}
          <p className="rw-m-apoyo">Léelos antes de usarlos: una palabra puede quedar mal. Cópialos y ponlos con tu editor de video; Clover todavía no los pega al video.</p>
          <Botones>
            <Boton compacto icono="copiar" onClick={() => void c.copiarTexto(b.lineas.map((f) => `${f.tiempo} ${f.texto}`).join('\n'), 'Copiaste los subtítulos.')}>
              Copiar los subtítulos
            </Boton>
            <Boton compacto variante="secundario" href="/videos/nuevo?estado=eligiendo" comoEnlace={Link}>
              Cambiar el video
            </Boton>
          </Botones>
        </>
      );
    case 'revision':
      return (
        <>
          <ul className="rw-m-lista">
            {b.filas.map((f) => (
              <li key={f.regla}>
                <div>
                  {conAlerta(f.cumple)}
                  <span>
                    <b>{f.regla}</b>
                    {f.observacion ? <small>{f.observacion}</small> : null}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <p className="rw-m-apoyo">{b.pie}</p>
          <Botones>
            <Boton compacto href="/videos/nuevo" comoEnlace={Link}>
              Cambiar el video
            </Boton>
          </Botones>
        </>
      );
    case 'garantias':
      return (
        <>
          <ul className="rw-m-lista">
            {b.filas.map((f) => (
              <li key={f.titulo}>
                <div>
                  {conAlerta(f.cumple)}
                  <span>
                    <b>{f.titulo}</b>
                    <small>{sinCortar(f.explicacion)}</small>
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {b.aviso ? <p className="rw-m-apoyo">{b.aviso}</p> : null}
          <Botones>
            <Boton compacto variante="secundario" href={`/rifas/${b.rifaId}`} comoEnlace={Link}>
              Ver la rifa
            </Boton>
          </Botones>
        </>
      );
    case 'pausa':
      return (
        <Botones>
          <Boton compacto variante="secundario" onClick={() => void c.pausar()}>
            {b.texto}
          </Boton>
        </Botones>
      );
  }
}

/** Una pieza del hilo. */
export function PiezaHilo({ item, e, c }: { item: Item; e: Escena; c: Conversacion }) {
  const celular = useCelular();
  switch (item.k) {
    case 'presentacion':
      return (
        <Respuesta texto="Hola. Soy el Asistente de Clover, una inteligencia artificial. Te ayudo a crear tu rifa y tus videos. Puedo equivocarme: revisa lo que te sugiero. No cambio nada sin que lo confirmes." />
      );
    case 'propia':
      return (
        <>
          <div className="cl-burbuja cl-burbuja--propia">
            {item.adjunto ? (
              <span className="rw-ia-adjunto">
                <Icono nombre={item.adjunto.icono} tamano={20} />
                {item.adjunto.texto}
              </span>
            ) : null}
            {sinCortar(item.texto)}
            {item.hora ? <span className="cl-burbuja__hora">{item.hora}</span> : null}
          </div>
          {item.error === SIN_RED ? (
            <button className="rw-m-reintentar" type="button" onClick={() => c.reintentar(item)}>
              <Icono nombre="alerta" tamano={celular ? 16 : 20} />
              {celular ? 'No se envió. Toca para reintentar' : SIN_RED}
            </button>
          ) : item.error ? (
            // El servidor dijo por qué (tope del mes, número de tarjeta): repetirlo igual no sirve.
            <p className="rw-m-reintentar rw-at-porque" role="alert">
              <Icono nombre="alerta" tamano={20} />
              {item.error}
            </p>
          ) : null}
        </>
      );
    case 'mensaje':
      return (
        <Respuesta texto={item.mensaje.texto} equipo={item.mensaje.autor === 'equipo'}>
          {item.mensaje.bloques.map((b, i) => (
            <Bloque key={i} b={b} e={e} c={c} />
          ))}
        </Respuesta>
      );
    case 'falta':
      return e.creando || e.general ? (
        <Respuesta texto={frasePendientes(e.pendientes)}>
          <ListaFalta b={e.pendientes} conPoliza={e.conPoliza} />
        </Respuesta>
      ) : (
        <Respuesta texto="No tienes una rifa a medio armar. Si empiezas una, te digo qué le falta para enviarla.">
          <Botones>
            <Boton compacto href="/crear/premio" comoEnlace={Link}>
              Crear una rifa
            </Boton>
          </Botones>
        </Respuesta>
      );
    case 'minimo': {
      const precio = item.precio ?? e.precio;
      return (
        <Respuesta texto={textoMinimo(precio, e.topes)}>
          <TarjetaMinimo precio={precio} topes={e.topes} hayBorrador={Boolean(e.borrador)} ejemplo={e.ejemplo && e.creando} />
        </Respuesta>
      );
    }
    case 'leyendo':
      return (
        <Respuesta texto={item.video ? 'Escuchando tu video…' : 'Leyendo tu factura…'}>
          <div className="rw-ia-leyendo" role="status">
            <i />
            <small>{item.video ? 'Mientras más largo, más tarda.' : 'Suele tardar menos de 20 segundos.'}</small>
          </div>
        </Respuesta>
      );
    case 'no-lee':
      return (
        <Respuesta texto="No alcanzo a leer este archivo. Prueba con el PDF que te dio el vendedor, de máximo 10 MB, o con una foto clara en JPG o PNG.">
          <Botones>
            <ElegirArchivo alElegir={c.adjuntar} />
          </Botones>
        </Respuesta>
      );
    case 'sugeridas':
      return e.sugerencias[item.contexto].length ? (
        <Respuesta texto="Con lo que tienes en pantalla, te propongo:">
          {e.sugerencias[item.contexto].map((s) => (
            <div key={s.id} className="rw-ia-propuesta">
              <b>{s.titulo}</b>
              <p>{sinCortar(s.texto)}</p>
              {s.aplicable ? (
                <Boton compacto variante="secundario" icono="copiar" onClick={() => void c.copiarTexto(s.texto)}>
                  Copiar
                </Boton>
              ) : null}
            </div>
          ))}
        </Respuesta>
      ) : null;
    case 'aplicada':
      return (
        <Respuesta texto={item.texto}>
          <Botones>
            {/* Enlace normal, no de la app: así «crear» vuelve a leer la rifa con el cambio puesto. */}
            <Boton compacto {...(item.que === 'descripcion' ? { href: `${rutaPaso(1)}?sigue=1` } : { href: `${rutaPaso(5)}?sigue=1` })} {...(e.ejemplo ? { comoEnlace: Link } : {})}>
              {item.que === 'descripcion' ? 'Ver el premio' : celular ? 'Ver las evidencias' : 'Ver las pruebas'}
            </Boton>
            {!item.puedeDeshacer ? null : c.deshecha(item.accionId) ? (
              <span className="rw-m-apoyo">Lo deshiciste.</span>
            ) : (
              <Boton compacto variante="secundario" onClick={() => void c.deshacer(item.accionId)}>
                Deshacer
              </Boton>
            )}
          </Botones>
        </Respuesta>
      );
    case 'texto':
      return <Respuesta texto={item.texto} />;
    case 'espera':
      return (
        <Respuesta>
          <div role="status">
            <p>Escribiendo una respuesta…</p>
            <span className="rw-ia-puntos" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        </Respuesta>
      );
  }
}

function ElegirArchivo({ alElegir, secundario }: { alElegir: (f: File | undefined) => void; secundario?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Boton compacto variante={secundario ? 'secundario' : 'principal'} onClick={() => ref.current?.click()}>
        Elegir otro archivo
      </Boton>
      <input
        ref={ref}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        hidden
        onChange={(ev) => {
          alElegir(ev.target.files?.[0]);
          ev.target.value = '';
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------- Inicio, contexto y caja de escribir

/** De qué se está hablando: lleva a esa pantalla. */
export function ContextoAsistente({ e, juego, paso }: { e: Escena; juego: Juego; paso?: number }) {
  const celular = useCelular();
  if (e.general) return null;
  const n = paso ?? e.paso;
  const [icono, texto, href]: [NombreIcono, string, string] =
    juego === 'video'
      ? [celular ? 'reproducir' : 'video', `Video: ${e.video?.titulo ?? e.titulo}`, '/videos']
      : e.creando
        ? ['rifas', `Creando: ${e.titulo} · Paso ${textoPaso(n, e.conPoliza)}`, rutaPaso(n)]
        : ['rifas', `Tu rifa: ${e.titulo}`, `/rifas/${e.rifa?.id ?? ''}`];
  return (
    <Link className="rw-ia-contexto" href={href}>
      <Icono nombre={icono} tamano={celular ? 16 : 20} />
      <span>{texto}</span>
      <Icono nombre="adelante" tamano={20} />
    </Link>
  );
}

/** Lo primero que se ve: qué puede hacer, en filas que ya preguntan. */
export function InicioAsistente({ e, c, nivel = 1 }: { e: Escena; c: Conversacion; nivel?: 1 | 2 }) {
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  const video = c.juego === 'video';
  const filas: [string, NombreIcono, string][] = video
    ? [
        ['guion', 'editar', 'Un guion de 30 segundos'],
        ['subtitulos', 'mensajes', 'Escribir los subtítulos'],
        ['revision', 'check', 'Revisar antes de enviar'],
      ]
    : e.general
      ? [
          ['falta', 'check', '¿Qué necesito para crear una rifa?'],
          ['regla', 'info', `¿Cómo funciona la regla del ${formatearPorcentaje(e.porcentajeMinimo)}?`],
        ]
      : !e.creando
        ? [
            ['compartir', 'compartir', 'Escribe un texto para compartirla'],
            ['guion', 'video', 'Haz el guion de un video'],
            ['garantias', 'documento', '¿Qué garantías tiene?'],
          ]
      : [
          ['falta', 'check', '¿Qué me falta para enviarla?'],
          ['descripcion', 'editar', 'Ayúdame con la descripción'],
          ['factura', 'factura', 'Lee mi factura'],
          ['regla', 'info', `¿Cómo funciona la regla del ${formatearPorcentaje(e.porcentajeMinimo)}?`],
        ];
  return (
    <div className="rw-ia-inicio">
      <AvatarIA lado={64} />
      <Titulo>{video ? '¿Te ayudo con el video?' : '¿En qué te ayudo con tu rifa?'}</Titulo>
      <p>{video ? 'Escribo un guion corto y los subtítulos, y lo reviso antes de que lo envíes.' : e.creando || e.general ? 'Reviso qué te falta, leo tu factura y te ayudo a escribir. Tú decides qué se cambia.' : 'Escribo textos y guiones con los datos de tu rifa. Tú decides qué se publica.'}</p>
      <ul className="rw-m-lista">
        {filas.map(([id, icono, texto]) => (
          <li key={id}>
            <button type="button" onClick={() => c.chip(id)}>
              <Caja icono={icono} lado={44} />
              <span>
                <b>{texto}</b>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Atajos cuando ya hay conversación. */
export function ChipsAsistente({ e, c }: { e: Escena; c: Conversacion }) {
  const ocupado = c.items.some((x) => x.k === 'espera' || x.k === 'leyendo' || (x.k === 'propia' && x.error === SIN_RED));
  if (!c.items.length || ocupado || e.general) return null;
  const ultima = [...c.items].reverse().find((x) => x.k === 'mensaje')?.mensaje.bloques[0]?.tipo;
  return (
    <div className="rw-ia-chips" role="group" aria-label="Preguntas de inicio">
      {(c.juego === 'crear' && !e.creando ? CHIPS_PUBLICADA : CHIPS[c.juego])
        .filter(([id]) => c.juego === 'crear' || id !== ultima)
        .map(([id, texto]) => (
          <Chip key={id} alPresionar={() => c.chip(id)}>
            {id === 'regla' ? `La regla del ${formatearPorcentaje(e.porcentajeMinimo)}` : texto}
          </Chip>
        ))}
    </div>
  );
}

export function Redactar({ c }: { c: Conversacion }) {
  const [texto, setTexto] = useState('');
  const camara = useRef<HTMLInputElement>(null);
  const imagen = useRef<HTMLInputElement>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLInputElement>(null);
  const celular = useCelular();
  const { alElegirFactura, alElegirVideo } = c;
  useEffect(() => alElegirVideo(() => video.current?.click()), [alElegirVideo]);
  useEffect(() => alElegirFactura(() => archivo.current?.click()), [alElegirFactura]);
  const elegido = (ev: React.ChangeEvent<HTMLInputElement>) => {
    c.adjuntar(ev.target.files?.[0]);
    ev.target.value = '';
  };
  return (
    <Compositor
      libre
      etiqueta="Pregunta lo que quieras"
      valor={texto}
      alCambiar={setTexto}
      alEnviar={() => {
        c.preguntar(texto);
        setTexto('');
      }}
      nota={NOTA_ASISTENTE}
      adjuntar={
        <>
          {celular ? (
            <>
              <BotonIcono icono="mas" etiqueta="Adjuntar" onClick={() => (c.juego === 'video' ? video.current?.click() : c.setDialogo('leer'))} />
              {c.dialogo === 'leer' ? (
                <HojaFilas
                  titulo="¿Qué quieres que lea?"
                  alCerrar={() => c.setDialogo(null)}
                  filas={[
                    { icono: 'camara', texto: 'Tomar una foto', alElegir: () => camara.current?.click() },
                    { icono: 'imagen', texto: 'Elegir de la galería', alElegir: () => imagen.current?.click() },
                    { icono: 'documento', texto: 'Elegir un archivo', apoyo: 'PDF, JPG o PNG hasta 10 MB', alElegir: () => archivo.current?.click() },
                  ]}
                />
              ) : null}
            </>
          ) : (
          <MenuMas
            etiqueta="Adjuntar"
            titulo="Adjuntar"
            icono="mas"
            variante="normal"
            lado="izquierda"
            ancho={340}
            filas={[
              { icono: 'camara', texto: 'Tomar una foto', alElegir: () => camara.current?.click() },
              { icono: 'imagen', texto: 'Elegir una imagen', alElegir: () => imagen.current?.click() },
              { icono: 'documento', texto: 'Elegir un archivo', apoyo: 'PDF, JPG o PNG hasta 10 MB', alElegir: () => archivo.current?.click() },
            ]}
          />
          )}
          <input ref={video} type="file" accept="video/mp4,video/quicktime" hidden onChange={elegido} />
          <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={elegido} />
          <input ref={imagen} type="file" accept="image/jpeg,image/png" hidden onChange={elegido} />
          <input ref={archivo} type="file" accept="application/pdf,image/jpeg,image/png" aria-label="Adjuntar un archivo" hidden onChange={elegido} />
        </>
      }
    />
  );
}

/** Soltar un archivo sobre el hilo para que el asistente lo lea. */
export function useSoltarArchivo(c: Conversacion) {
  const [soltando, setSoltando] = useState(false);
  return {
    soltando,
    props: {
      onDragOver: (ev: DragEvent) => {
        ev.preventDefault();
        setSoltando(true);
      },
      onDragLeave: () => setSoltando(false),
      onDrop: (ev: DragEvent) => {
        ev.preventDefault();
        setSoltando(false);
        c.adjuntar(ev.dataTransfer.files[0]);
      },
    },
  };
}

/** «…» de la conversación con el asistente. */
export function MenuAsistente({ c }: { c: Conversacion }) {
  const celular = useCelular();
  const hay = c.items.length > 0;
  return (
    <MenuMas
      etiqueta="Más opciones"
      titulo="Asistente de Clover"
      filas={[
        ...(celular && hay ? [{ icono: 'mas' as const, texto: 'Nueva conversación', alElegir: c.empezarOtra }] : []),
        ...(celular ? [{ icono: 'historial' as const, texto: 'Conversaciones guardadas', alElegir: () => c.setDialogo('guardadas') }] : []),
        { icono: 'info', texto: 'Cómo funciona', alElegir: () => c.setDialogo('como') },
        { icono: 'automatica', texto: 'Respuestas automáticas', href: '/respuestas-automaticas' },
        { icono: 'perfil', texto: 'Hablar con una persona', href: SOPORTE },
        ...(celular && !hay ? [] : [{ icono: 'eliminar' as const, texto: 'Borrar la conversación', alElegir: () => c.setDialogo('borrar'), deshabilitada: !hay }]),
      ]}
    />
  );
}

// ---------------------------------------------------------------- Diálogos

const COMO_FUNCIONA: [NombreIcono, string, string][] = [
  ['mensajes', 'Es una inteligencia artificial', 'No es una persona y puede equivocarse. Revisa lo que te propone.'],
  ['check', 'Tú confirmas cada cambio', 'Te muestra el antes y el después, y lo puedes deshacer.'],
  ['ojo-tachado', 'No ve todo', 'No ve tus datos bancarios, tu cédula ni tus mensajes privados.'],
  ['perfil', 'Siempre hay una persona', 'Si no sabe algo, te pasa con el equipo de Clover. El equipo puede revisar lo que hablas aquí para mejorar el asistente.'],
];

export function DialogosAsistente({ c }: { c: Conversacion }) {
  const cerrar = useEstable(() => c.setDialogo(null));
  const celular = useCelular();
  const d = c.dialogo;
  // «leer» lo pinta la caja de escribir, que tiene los selectores de archivos.
  if (!d || d === 'leer') return null;
  if (d === 'texto') return <DialogoTexto c={c} alCerrar={cerrar} />;
  if (d === 'guardadas') return <Guardadas alCerrar={cerrar} />;
  if (d === 'borrar')
    return <Confirmar titulo="¿Borrar esta conversación?" texto="Se borran las preguntas y las respuestas. Los cambios que ya aplicaste en tu rifa se quedan." si="Borrar" peligro ocupado={c.ocupado} alSi={() => void c.borrar()} alNo={cerrar} />;
  if (d === 'como')
    return (
      <Dialogo abierto alCerrar={cerrar} titulo="Cómo funciona" ancho={600} pie={<Boton onClick={cerrar}>Entendido</Boton>}>
        <ul className="rw-ia-como">
          {COMO_FUNCIONA.map(([icono, titulo, texto]) => (
            <li key={titulo}>
              <Caja icono={icono} lado={44} />
              <div>
                <h3>{titulo}</h3>
                <p>{celular && icono === 'perfil' ? 'Si no sabe algo, te pasa con el equipo de Clover, que puede revisar lo que hablas aquí para mejorarlo.' : texto}</p>
              </div>
            </li>
          ))}
        </ul>
      </Dialogo>
    );
  const comun = { compra: true, hoja: true, ancho: 600, ocupado: c.ocupado, alSi: () => void c.aplicar(d), alNo: cerrar } as const;
  switch (d.tipo) {
    case 'sugerencia':
      return (
        <Confirmar titulo="¿Cambiar la descripción?" si="Aplicar el cambio" no="Dejarla como está" {...comun}>
          <AntesDespues antes={d.cambio?.antes || 'Está vacía.'} despues={d.cambio?.despues ?? d.texto} />
          {celular ? null : <p className="rw-m-apoyo">La puedes editar después en el paso Premio.</p>}
        </Confirmar>
      );
    case 'factura':
      return (
        <Confirmar titulo={celular ? '¿Llenar las evidencias?' : '¿Llenar las pruebas?'} si={celular ? 'Llenar evidencias' : 'Llenar pruebas'} {...comun}>
          <TablaDatos filas={d.cambios} />
          <p className="rw-m-apoyo">{celular ? 'Compara los datos con los del premio antes de enviar. Clover los revisa.' : 'Compara el serial con el del premio antes de enviar. Clover lo revisa. Nada se envía a revisión todavía.'}</p>
        </Confirmar>
      );
    case 'guion':
      return (
        <Confirmar titulo="¿Ponerlo como texto del video?" si="Aplicar el cambio" {...comun}>
          <div className="rw-m-cambio">
            <div className="is-nuevo">
              <b>Va a decir</b>
              <p>{sinCortar(d.resumen)}</p>
            </div>
          </div>
          <p className="rw-m-apoyo">Se abre un video nuevo con este texto.</p>
        </Confirmar>
      );
  }
}

/** El texto del video que se revisa: el servidor mira lo que va entre comillas. */
function DialogoTexto({ c, alCerrar }: { c: Conversacion; alCerrar: () => void }) {
  const [texto, setTexto] = useState(c.textoDelVideo);
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="¿Qué texto reviso?"
      pie={
        <Boton
          deshabilitado={!texto.trim()}
          onClick={() => {
            alCerrar();
            c.preguntar(preguntaDeRevision(texto));
          }}
        >
          Revisar
        </Boton>
      }
    >
      <Campo etiqueta="Lo que dices o escribes en el video">
        <AreaTexto filas={5} maxLength={600} valor={texto} alCambiar={setTexto} />
      </Campo>
    </Dialogo>
  );
}

/** «Revisa el texto de mi video: «…»», sin comillas adentro que lo corten. */
export const preguntaDeRevision = (texto: string) => `Revisa el texto de mi video: «${texto.trim().replace(/[«»"“”]/g, "'").replace(/\s+/g, ' ')}»`;

/** Las conversaciones guardadas, en una hoja: en escritorio están a la izquierda. */
function Guardadas({ alCerrar }: { alCerrar: () => void }) {
  const carga = useDatos((r) => r.listarCharlasAsistente(), []);
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Conversaciones guardadas">
      {carga.estado === 'error' ? (
        <ErrorPagina nivel={2} titulo="No pudimos traerlas" texto="Revisa tu conexión y vuelve a intentar." alReintentar={carga.recargar} />
      ) : carga.estado !== 'listo' ? (
        <p role="status">Buscando tus conversaciones…</p>
      ) : !carga.datos.length ? (
        <EstadoCentrado nivel={2} icono="mensajes" titulo="Aún no hay conversaciones" texto="Cuando le preguntes algo al asistente, queda guardado aquí." />
      ) : (
        <ul className="rw-m-hoja">
          {carga.datos.map((x) => (
            <li key={x.id}>
              <Link href={`/asistente?c=${encodeURIComponent(x.id)}`} onClick={alCerrar}>
                <span>
                  <b>{x.titulo}</b>
                  {x.actividad ? (
                    <small>
                      {formatearFecha(x.actividad)}, {formatearHora(x.actividad)}
                    </small>
                  ) : null}
                </span>
                <Icono nombre="adelante" tamano={20} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Dialogo>
  );
}

/** Piezas ya puestas, para ver un momento de la conversación (`?estado=`). */
export function hiloDe(variante: string, e: Escena): NuevoItem[] {
  if (!e.ejemplo) return [];
  const hora = formatearHora('2026-11-30T09:41:00-05:00');
  const factura: Adjunto = { icono: 'factura', texto: 'factura-moto.pdf' };
  switch (variante) {
    case 'leyendo':
      return [{ k: 'propia', texto: '', hora, adjunto: factura }, { k: 'leyendo' }];
    case 'escribiendo':
      return [{ k: 'propia', texto: 'Escribe otra, más corta', hora }, { k: 'espera' }];
    case 'error':
      return [{ k: 'propia', texto: '¿Qué me falta para enviarla a revisión?', hora, error: SIN_RED }];
    case 'tope':
      return [{ k: 'propia', texto: 'Escribe otra, más corta', hora, error: 'Llegaste al tope de uso del asistente de este mes. Vuelve el 01/12/2026.' }];
    case 'minimo':
      return [{ k: 'propia', texto: '¿Me conviene poner un mínimo?', hora }, { k: 'minimo', precio: 2_000 }];
    case 'no-lee':
      return [{ k: 'propia', texto: '', hora, adjunto: { icono: 'imagen', texto: 'foto-factura.heic' } }, { k: 'no-lee' }];
    default:
      return [];
  }
}

/** `?estado=descripcion` y `?estado=factura` (con el ejemplo): la pregunta ya hecha al entrar. */
export function usePreguntaInicial(variante: string, e: Escena, c: Conversacion) {
  const hacer = useEstable(() => c.chip(variante));
  const toca = e.ejemplo && (variante === 'descripcion' || variante === 'factura');
  const hecha = useRef(false);
  useEffect(() => {
    if (!toca || hecha.current) return;
    hecha.current = true;
    hacer();
  }, [toca, hacer]);
}
