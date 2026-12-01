'use client';

/**
 * Asistente de Clover (R27): conversación guionizada que comparten la página `/asistente` y el
 * panel de 400 de la cabecera. Siempre se identifica como «Inteligencia artificial» y nada
 * cambia sin confirmación (diálogo antes/después). Las cifras salen del repositorio.
 */
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react';
import {
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  formatearPorcentaje,
  loteria,
  simular,
  type BorradorRifa,
  type Rifa,
  type ReglasRifa,
  type Rifador,
  type SugerenciaAsistente,
  type Video,
} from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/dialogo';
import { Icono } from '@/locales/icono';
import { AutorAsistente, DialogoAntesDespues, DialogoConfirmar, LineasEsqueleto, ListaChequeo, tituloRevision, type DatosAviso, type FilaChequeo } from './comun';
import { disponibles, fraseSorteoYPrecio } from './logica';
import { ConCifras } from './texto';

// ---------------------------------------------------------------- Escena (datos de la rifa)

export type Contexto = 'crear-rifa' | 'video' | 'chat' | 'pregunta';

export const PASOS_CREAR = ['Premio', 'Números y precio', 'Sorteo', 'Evidencias', 'Póliza', 'Resumen'] as const;
const RUTAS_PASOS = ['premio', 'numeros', 'sorteo', 'evidencias', 'poliza', 'resumen'] as const;

/** Paso de crear rifa según la ruta (`/crear/evidencias` → 4). */
export function pasoDeRuta(ruta: string): number {
  const i = RUTAS_PASOS.findIndex((p) => ruta.startsWith(`/crear/${p}`));
  return i >= 0 ? i + 1 : 4;
}

export function rutaPaso(n: number): string {
  return `/crear/${RUTAS_PASOS[n - 1] ?? 'evidencias'}`;
}

export interface Escena {
  titulo: string;
  producto: string;
  boletos: number;
  precio: number;
  valorPremio: number;
  fechaSorteo: string;
  horaSorteo: string;
  loteria: string;
  porcentajeMinimo: number;
  totalEmitido: number;
  premioMinimo: number;
  adelanto: number;
  disponibles: number;
  rifador: string;
  nit: string;
  ciudad: string;
  factura: string;
  /** Descripción actual del premio en el borrador (o la del ejemplo de creación). */
  descripcionAntes: string;
  /** Video en revisión para los subtítulos (variante B). */
  video: Video | null;
  rifa: Rifa;
  borrador: BorradorRifa | null;
  sugerencias: Record<Contexto, SugerenciaAsistente[]>;
}

/** Descripción del premio del ejemplo de creación (10/11/2026, diseno/rifa/f7.md R27). */
const DESCRIPCION_EJEMPLO = 'Moto MT03 nueva modelo 2027.';

function armarEscena(rifa: Rifa, reglas: ReglasRifa, rifador: Rifador, borrador: BorradorRifa | null, videos: Video[], sugerencias: Record<Contexto, SugerenciaAsistente[]>): Escena {
  const b = borrador;
  const boletos = b?.boletos ?? rifa.boletos;
  const precio = b?.precio ?? rifa.precio;
  const valorPremio = b?.premio.valor ?? rifa.premio.valor;
  const s = simular({ boletos, precio, valorPremio, porcentajes: reglas.porcentajes });
  const titulo = b?.premio.nombre ?? rifa.titulo;
  return {
    titulo,
    producto: titulo.replace(/^Moto\s+/, ''),
    boletos,
    precio,
    valorPremio,
    fechaSorteo: b?.fechaSorteo ?? rifa.fechaSorteo,
    horaSorteo: rifa.horaSorteo,
    loteria: loteria(b?.loteria ?? rifa.loteria).nombre,
    porcentajeMinimo: reglas.porcentajes.premioMinimo.valor,
    totalEmitido: s.totalEmitido,
    premioMinimo: s.premioMinimo,
    adelanto: s.adelanto.total,
    disponibles: disponibles(rifa),
    rifador: rifador.nombre,
    nit: rifador.nit ?? '',
    ciudad: rifador.ciudad,
    factura: rifa.evidencias.find((e) => e.id === 'factura')?.archivo ?? 'factura.pdf',
    descripcionAntes: b?.premio.descripcion || DESCRIPCION_EJEMPLO,
    video: videos.find((v) => v.estado === 'En revisión') ?? null,
    rifa,
    borrador: b,
    sugerencias,
  };
}

export function useEscena() {
  return useDatos(async (r) => {
    const [rifas, reglas, rifador, borrador, videos, crear, video, chat, pregunta] = await Promise.all([
      r.listarRifas(),
      r.obtenerReglas(),
      r.obtenerRifador(),
      r.obtenerBorrador(),
      r.listarVideos(),
      r.sugerenciasAsistente('crear-rifa'),
      r.sugerenciasAsistente('video'),
      r.sugerenciasAsistente('chat'),
      r.sugerenciasAsistente('pregunta'),
    ]);
    const rifa = rifas.find((x) => x.estado === 'En venta') ?? rifas[0];
    if (!rifa) throw new Error('No encontramos tu rifa.');
    return armarEscena(rifa, reglas, rifador, borrador, videos, { 'crear-rifa': crear, video, chat, pregunta });
  }, []);
}

// ---------------------------------------------------------------- Textos guionizados

export function textoDescripcion(e: Escena): string {
  return `${e.titulo}, nueva, 0 kilómetros. Se entrega matriculada a nombre de quien gane, con SOAT por un año y garantía de fábrica. Factura a nombre de ${e.rifador.replace(/\.$/, '')}. Valor del premio: ${formatearPesos(e.valorPremio)}. Entrega en nuestra sede de ${e.ciudad}.`;
}

/** «Otra versión»: la propuesta del repositorio (sugerenciasAsistente('crear-rifa')). */
function otraDescripcion(e: Escena): string {
  return e.sugerencias['crear-rifa'].find((s) => s.aplicable)?.texto ?? textoDescripcion(e);
}

function filasGuion(e: Escena): [string, string, string][] {
  return [
    ['00:00–00:05', 'La moto completa, de frente.', `Esta es la ${e.producto} que rifamos en Clover.`],
    ['00:05–00:15', 'Detalles: tablero, llantas, factura en la mano.', 'Es nueva, 0 kilómetros, y se entrega matriculada y con SOAT.'],
    ['00:15–00:25', 'Tú a cuadro, junto a la moto.', `Son ${formatearCantidad(e.boletos)} boletos a ${formatearPesos(e.precio)}. El sorteo es el ${formatearFecha(e.fechaSorteo)} con la ${e.loteria}.`],
    ['00:25–00:30', 'La moto de lado.', 'La autorización y la póliza están en la ficha. Solo para mayores de 18. Juega con responsabilidad.'],
  ];
}

function filasSubtitulos(e: Escena): [string, string, boolean][] {
  const corto = e.producto.replace(/^Yamaha\s+/, '');
  return [
    ['00:00', `Hoy probamos la ${corto} que rifamos.`, false],
    ['00:06', `Mírenla en la vía, en ${e.ciudad}.`, false],
    ['00:12', `Boleto a ${formatearPesos(e.precio)}. Sorteo el ${formatearFecha(e.fechaSorteo)}.`, false],
    ['00:18', `${e.loteria}. ${formatearCantidad(e.boletos)} boletos.`, false],
    ['00:21', 'Seguro te la llevas.', true],
    ['00:24', 'Juega con responsabilidad. Solo mayores de 18.', false],
  ];
}

/** Texto del video que propone el guion (resumen). */
export function textoVideoDelGuion(e: Escena): string {
  return `Así es la ${e.producto} que rifamos. ${fraseSorteoYPrecio({ fechaSorteo: e.fechaSorteo, loteria: e.rifa.loteria, precio: e.precio })}`;
}

function filasRevision(e: Escena): FilaChequeo[] {
  return [
    { regla: 'Vertical (9:16)', cumple: true },
    { regla: `Ligado a ${e.titulo}, en venta`, cumple: true },
    { regla: `Se ve el premio: ${e.producto.replace(/\s+\d{4}$/, '')}`, cumple: true },
    { regla: 'Solo adultos en cámara', cumple: true },
    { regla: 'Fecha del sorteo y precio', cumple: false, observacion: <p>No se oye ni se lee la fecha del sorteo. Agrégala al texto del video.</p> },
    { regla: 'Sin promesas', cumple: false, observacion: <p>En el segundo <span className="w7-dato">00:21</span> dices “seguro te la llevas”. Es una promesa de ganar. Graba de nuevo ese tramo o córtalo.</p> },
    { regla: 'Sin dinero en efectivo ni lujo ostentoso', cumple: true },
    { regla: 'Sin menores de edad', cumple: true },
    { regla: 'Sin teléfonos, enlaces ni datos de pago', cumple: true },
  ];
}

// ---------------------------------------------------------------- Conversación

type Adjunto = { tipo: 'factura' | 'video'; texto: string };

export type Item =
  | { id: number; k: 'dia'; texto: string }
  | { id: number; k: 'presentacion' }
  | { id: number; k: 'chips'; juego: 'crear' | 'video' }
  | { id: number; k: 'propia'; texto: string; adjunto?: Adjunto }
  | { id: number; k: 'calculo' }
  | { id: number; k: 'descripcion'; texto: string }
  | { id: number; k: 'factura'; archivo: string }
  | { id: number; k: 'falta' }
  | { id: number; k: 'guion' }
  | { id: number; k: 'subtitulos' }
  | { id: number; k: 'revision' }
  | { id: number; k: 'sugeridas'; contexto: Contexto }
  | { id: number; k: 'texto'; texto: string; usar?: string }
  | { id: number; k: 'espera'; texto: string };

/** Pieza del hilo antes de tener `id`. */
type SinId<T> = T extends unknown ? Omit<T, 'id'> : never;
export type NuevoItem = SinId<Item>;

export type Aplicable = 'descripcion' | 'factura' | 'guion' | 'subtitulos';
type DialogoAsistente = Aplicable | 'borrar' | 'como' | null;

const RE_FUERA_DE_REGLAS = /compren\s+r[aá]pido|quedan\s+poquitos|[uú]ltimos\s+boletos|que\s+compren\s+ya/i;

export function useConversacion(escena: Escena, inicial: NuevoItem[], dialogoInicial: DialogoAsistente = null) {
  const repo = useRepositorio();
  const router = useRouter();
  const sec = useRef(inicial.length);
  const [items, setItems] = useState<Item[]>(() => inicial.map((x, i) => ({ ...x, id: i }) as Item));
  const [dialogo, setDialogo] = useState<DialogoAsistente>(dialogoInicial);
  const [aplicadas, setAplicadas] = useState<Aplicable[]>([]);
  const [descripcion, setDescripcion] = useState(escena.descripcionAntes);
  const [propuesta, setPropuesta] = useState(textoDescripcion(escena));
  const [aviso, setAviso] = useState<DatosAviso | null>(null);
  const [error, setError] = useState<string | null>(null);

  const agregar = useCallback((...nuevos: NuevoItem[]) => {
    setItems((xs) => [...xs, ...nuevos.map((n) => ({ ...n, id: ++sec.current }) as Item)]);
  }, []);
  const conEspera = useCallback(
    (texto: string, ms: number, despues: NuevoItem[]) => {
      const id = ++sec.current;
      setItems((xs) => [...xs, { id, k: 'espera', texto }]);
      setTimeout(() => {
        setItems((xs) => [...xs.filter((x) => x.id !== id), ...despues.map((n) => ({ ...n, id: ++sec.current }) as Item)]);
      }, ms);
    },
    [],
  );

  const chip = (c: string) => {
    switch (c) {
      case 'regla':
        agregar({ k: 'propia', texto: `Explícame la regla del ${formatearPorcentaje(escena.porcentajeMinimo)}.` });
        conEspera('Escribiendo…', 600, [{ k: 'calculo' }]);
        break;
      case 'descripcion':
        agregar({ k: 'propia', texto: 'Redacta la descripción.' });
        conEspera('Escribiendo…', 600, [{ k: 'descripcion', texto: propuesta }]);
        break;
      case 'factura':
        agregar({ k: 'propia', texto: 'Lee mi factura.', adjunto: { tipo: 'factura', texto: escena.factura } });
        conEspera(`Leyendo ${escena.factura}…`, 1200, [{ k: 'factura', archivo: escena.factura }]);
        break;
      case 'falta':
        agregar({ k: 'propia', texto: '¿Qué me falta?' });
        conEspera('Escribiendo…', 600, [{ k: 'falta' }]);
        break;
      case 'guion':
        agregar({ k: 'propia', texto: 'Hazme un guion de 30 segundos para un video de la moto.' });
        conEspera('Escribiendo…', 600, [{ k: 'guion' }]);
        break;
      case 'subtitulos':
        agregar({ k: 'propia', texto: 'Hazle subtítulos.', adjunto: { tipo: 'video', texto: `prueba-manejo.mp4 · ${escena.video?.duracion ?? '00:28'}` } });
        conEspera('Escribiendo…', 900, [{ k: 'subtitulos' }]);
        break;
      case 'revision':
        agregar({ k: 'propia', texto: 'Revisa mi video antes de enviarlo.' });
        conEspera('Escribiendo…', 900, [{ k: 'revision' }]);
        break;
    }
  };

  const preguntar = async (texto: string) => {
    const t = texto.trim();
    if (!t) return;
    setError(null);
    agregar({ k: 'propia', texto: t });
    if (RE_FUERA_DE_REGLAS.test(t)) {
      const usar = `Quedan ${formatearCantidad(escena.disponibles)} boletos de ${formatearCantidad(escena.boletos)}. Sorteo el ${formatearFecha(escena.fechaSorteo)}.`;
      conEspera('Escribiendo…', 600, [
        { k: 'texto', texto: `No puedo escribir que quedan pocos si no es exacto, ni presionar a comprar. Puedo ayudarte con un texto claro: “${usar}”`, usar },
      ]);
      return;
    }
    const id = ++sec.current;
    setItems((xs) => [...xs, { id, k: 'espera', texto: 'Escribiendo…' }]);
    try {
      const m = await repo.preguntarAsistente(t);
      setItems((xs) => [...xs.filter((x) => x.id !== id), { id: ++sec.current, k: 'texto', texto: m.texto }]);
    } catch {
      setItems((xs) => xs.filter((x) => x.id !== id));
      setError('No se envió. Toca para reintentar.');
    }
  };

  const adjuntar = (f: File | undefined) => {
    if (!f) return;
    const legible = /\.(pdf|jpe?g|png)$/i.test(f.name) && f.size <= 10 * 1024 * 1024;
    agregar({ k: 'propia', texto: 'Lee mi factura.', adjunto: { tipo: 'factura', texto: f.name } });
    conEspera(`Leyendo ${f.name}…`, 1200, [
      legible ? { k: 'factura', archivo: f.name } : { k: 'texto', texto: 'No pude leer este archivo. Sube una foto nítida o un PDF de la factura, de máximo 10 MB.' },
    ]);
  };

  const aplicar = async (que: Aplicable) => {
    setDialogo(null);
    if (que === 'descripcion') {
      const antes = descripcion;
      setDescripcion(propuesta);
      if (escena.borrador) await repo.guardarBorrador({ ...escena.borrador, premio: { ...escena.borrador.premio, descripcion: propuesta } });
      agregar({ k: 'texto', texto: 'Listo. Cambié la descripción del premio.' });
      setAplicadas((a) => [...a, 'descripcion']);
      setAviso({
        texto: 'Cambiamos la descripción.',
        deshacer: () => {
          setDescripcion(antes);
          setAplicadas((a) => a.filter((x) => x !== 'descripcion'));
          if (escena.borrador) void repo.guardarBorrador({ ...escena.borrador, premio: { ...escena.borrador.premio, descripcion: antes } });
          setAviso({ texto: 'Volvimos a la descripción anterior.' });
        },
      });
      return;
    }
    if (que === 'guion') {
      router.push(`/videos/nuevo?estado=eligiendo&rifa=${encodeURIComponent(escena.rifa.id)}&texto=${encodeURIComponent(textoVideoDelGuion(escena))}`);
      return;
    }
    setAplicadas((a) => [...a, que]);
  };

  const deshacer = (que: Aplicable) => {
    if (que === 'descripcion') {
      setDescripcion(escena.descripcionAntes);
      setAviso({ texto: 'Volvimos a la descripción anterior.' });
    }
    setAplicadas((a) => a.filter((x) => x !== que));
  };

  const borrar = () => {
    setDialogo(null);
    setItems([
      { id: ++sec.current, k: 'presentacion' },
      { id: ++sec.current, k: 'chips', juego: items.some((x) => x.k === 'chips' && x.juego === 'video') ? 'video' : 'crear' },
    ]);
  };

  return {
    items,
    chip,
    preguntar,
    adjuntar,
    dialogo,
    setDialogo,
    aplicar,
    deshacer,
    aplicadas,
    descripcion,
    propuesta,
    otraVersion: () => {
      const nueva = propuesta === textoDescripcion(escena) ? otraDescripcion(escena) : textoDescripcion(escena);
      setPropuesta(nueva);
      agregar({ k: 'descripcion', texto: nueva });
    },
    aviso,
    setAviso,
    error,
    borrar,
  };
}

export type Conversacion = ReturnType<typeof useConversacion>;

// ---------------------------------------------------------------- Piezas del hilo

function Burbuja({ children }: { children: ReactNode }) {
  return (
    <div className="cl-burbuja cl-burbuja--asistente">
      <AutorAsistente />
      {children}
    </div>
  );
}

export function ListaFalta({ e, sinMargen }: { e: Escena; sinMargen?: boolean }) {
  const ir = (paso: number) => rutaPaso(paso);
  const filas: { texto: ReactNode; listo: boolean; paso: number }[] = [
    { texto: 'Premio, fotos y video', listo: true, paso: 1 },
    {
      texto: (
        <>
          Números y precio: <span className="w7-d">{formatearCantidad(e.boletos)}</span> boletos a <span className="w7-d">{formatearPesos(e.precio)}</span>
        </>
      ),
      listo: true,
      paso: 2,
    },
    {
      texto: (
        <>
          Sorteo: <span className="w7-d">{`${formatearFecha(e.fechaSorteo)} · ${e.horaSorteo}`}</span> · {e.loteria}
        </>
      ),
      listo: true,
      paso: 3,
    },
    { texto: 'Factura', listo: true, paso: 4 },
    { texto: 'Serial y número de motor', listo: false, paso: 4 },
    { texto: 'Prueba de propiedad (tarjeta de propiedad o certificado)', listo: false, paso: 4 },
    {
      texto: (
        <>
          Póliza por <span className="w7-d">{formatearPesos(e.valorPremio)}</span>: cotízala o sube la tuya
        </>
      ),
      listo: false,
      paso: 5,
    },
  ];
  const listos = filas.filter((f) => f.listo).length;
  return (
    <>
      <div className="cl-progreso" style={sinMargen ? undefined : { margin: '12px 0 4px' }}>
        <div className="cl-progreso__barra" role="progressbar" aria-valuenow={listos} aria-valuemin={0} aria-valuemax={filas.length} aria-label="Lo que falta" style={{ height: 6 }}>
          <span style={{ ['--valor' as string]: `${Math.round((listos * 100) / filas.length)}%` }} />
        </div>
        <div className="cl-progreso__texto">
          <span>
            {listos} de {filas.length} listos
          </span>
        </div>
      </div>
      <div>
        {filas.map((f, i) => (
          <div key={i} className="w7-pendiente">
            {f.listo ? <Icono nombre="check-circulo" tamano={20} className="w7-ok" /> : <span className="w7-circulo" aria-hidden="true" />}
            <span>
              {f.texto}
              {f.listo ? null : (
                <>
                  <br />
                  <a className="cl-btn cl-btn--texto" href={ir(f.paso)}>
                    Ir al paso
                  </a>
                </>
              )}
            </span>
            <b>{f.listo ? 'Listo' : 'Falta'}</b>
          </div>
        ))}
      </div>
    </>
  );
}

export function PieAdelanto({ e, estilo }: { e: Escena; estilo?: CSSProperties }) {
  return (
    <p className="w7-pie" style={estilo}>
      Al final pagas por adelantado <span className="w7-mono">{formatearPesos(e.adelanto)}</span> en derechos, comisión y póliza. Porcentajes de ejemplo. Los valores finales los
      confirma Clover.
    </p>
  );
}

export function BloqueGuion({ e, compacto }: { e: Escena; compacto?: boolean }) {
  return (
    <div className={`w7-guion${compacto ? ' w7-guion--compacto' : ''}`}>
      {filasGuion(e).map(([t, imagen, dices]) => (
        <div key={t} className="w7-guion__fila">
          <span className="w7-dato">{t}</span>
          <div className="w7-pila-1">
            <p className="w7-pie">Imagen: {imagen}</p>
            <p>
              <span className="w7-fuerte">Dices:</span> <ConCifras texto={dices} />
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function BloqueSubtitulos({ e }: { e: Escena }) {
  return (
    <div className="w7-subs">
      {filasSubtitulos(e).map(([t, s, alerta]) => (
        <div key={t} className={`w7-subs__fila${alerta ? ' is-alerta' : ''}`}>
          <span className="w7-dato">{t}</span>
          <span>
            <ConCifras texto={s} />
          </span>
          {alerta ? <Icono nombre="alerta" tamano={16} etiqueta="Promesa de ganar" /> : <span />}
        </div>
      ))}
    </div>
  );
}

export function ListaRevision({ e, lado }: { e: Escena; lado?: boolean }) {
  return <ListaChequeo filas={filasRevision(e)} lado={lado} />;
}

export { tituloRevision };

function TarjetaDatosFactura({ e }: { e: Escena }) {
  const filas: [string, ReactNode, string, boolean][] = [
    ['Vendedor', 'Distribuidora de motos (marcador)', 'Leído', true],
    ['A nombre de', `${e.rifador} · NIT ${e.nit}`, 'Coincide con tu cuenta', true],
    ['Producto', e.producto, 'Coincide con tu rifa', true],
    ['Estado', 'Nueva, 0 kilómetros', 'Cumple la regla', true],
    ['Fecha', <span key="f" className="w7-mono" style={{ fontSize: 14 }}>05/11/2026</span>, 'Leído', true],
    ['Valor con IVA', <span key="v" className="w7-mono" style={{ fontSize: 14 }}>{formatearPesos(e.valorPremio)}</span>, 'Coincide con tu rifa', true],
    ['Serial (VIN)', <span key="s" className="w7-mono" style={{ fontSize: 14 }}>000000000000000?0</span>, 'Revisar', false],
    ['Número de motor', <span key="m" className="w7-mono" style={{ fontSize: 14 }}>000000?00</span>, 'Revisar', false],
  ];
  return (
    <div className="w7-datos" aria-label="Datos detectados en la factura">
      {filas.map(([etq, valor, estado, ok]) => (
        <FilaDato key={etq} etiqueta={etq} valor={valor} estado={estado} ok={ok} />
      ))}
    </div>
  );
}

function FilaDato({ etiqueta, valor, estado, ok }: { etiqueta: string; valor: ReactNode; estado: string; ok: boolean }) {
  return (
    <>
      <span>{etiqueta}</span>
      <span>{valor}</span>
      <span>
        <Icono nombre={ok ? 'check' : 'alerta'} tamano={16} />
        {estado}
      </span>
    </>
  );
}

/** Una pieza del hilo. */
export function PiezaHilo({ item, e, c, compacto }: { item: Item; e: Escena; c: Conversacion; compacto?: boolean }) {
  switch (item.k) {
    case 'dia':
      return <span className="cl-chat__dia">{item.texto}</span>;
    case 'presentacion':
      return (
        <Burbuja>
          <p>Hola. Soy el Asistente de Clover, una inteligencia artificial. Te ayudo a crear tu rifa y tus videos. Puedo equivocarme: revisa lo que te sugiero. No cambio nada sin que lo confirmes.</p>
        </Burbuja>
      );
    case 'chips': {
      const lista =
        item.juego === 'video'
          ? [
              ['guion', 'Guion para un video'],
              ['subtitulos', 'Subtítulos para mi video'],
              ['revision', 'Revisa mi video'],
            ]
          : [
              ['regla', `Explícame la regla del ${formatearPorcentaje(e.porcentajeMinimo)}`],
              ['descripcion', 'Redacta la descripción'],
              ['factura', 'Lee mi factura'],
              ['falta', '¿Qué me falta?'],
            ];
      return (
        <div className="cl-chips" style={{ flexWrap: 'wrap' }} role="group" aria-label="Preguntas de inicio">
          {lista.map(([id, t]) => (
            <button key={id} className="cl-chip" type="button" onClick={() => c.chip(id ?? '')}>
              <ConCifras texto={t ?? ''} />
            </button>
          ))}
        </div>
      );
    }
    case 'propia':
      return (
        <div className="cl-burbuja cl-burbuja--propia">
          {item.adjunto ? (
            <span className="w7-adjunto">
              {item.adjunto.tipo === 'video' ? (
                <span className="w7-mini w7-mini--48 w7-mini--adjunto">
                  <Icono nombre="reproducir" tamano={16} />
                </span>
              ) : (
                <Icono nombre="factura" tamano={20} />
              )}
              <span className="w7-mono-pie" style={{ color: '#fff' }}>
                {item.adjunto.tipo === 'factura' ? `${item.adjunto.texto} · 1 página · 820 KB` : item.adjunto.texto}
              </span>
            </span>
          ) : null}
          {item.texto}
        </div>
      );
    case 'calculo': {
      const filas: [string, string][] = [
        ['Boletos', formatearCantidad(e.boletos)],
        ['Precio del boleto', formatearPesos(e.precio)],
        ['Total emitido', formatearPesos(e.totalEmitido)],
        [`Premio mínimo (${formatearPorcentaje(e.porcentajeMinimo)})`, formatearPesos(e.premioMinimo)],
        ['Tu premio', formatearPesos(e.valorPremio)],
      ];
      const otroPrecio = e.precio + 10_000;
      const otroMinimo = Math.round((e.boletos * otroPrecio * e.porcentajeMinimo) / 100);
      return (
        <Burbuja>
          <p style={{ marginBottom: 12 }}>
            El premio debe valer al menos el {formatearPorcentaje(e.porcentajeMinimo)} del total de boletos emitidos. Así queda tu rifa:
          </p>
          <div className="r7-calculo">
            {filas.map(([a, b]) => (
              <FilaCalculo key={a} a={a} b={b} />
            ))}
          </div>
          <p className="w7-fila" style={{ margin: '12px 0' }}>
            <Icono nombre="check" tamano={16} />
            {e.valorPremio === e.premioMinimo ? 'Cumples, justo en el mínimo.' : 'Cumples.'}
          </p>
          <p>
            <ConCifras
              texto={`Si subes el precio a ${formatearPesos(otroPrecio)}, el premio tendría que valer al menos ${formatearPesos(otroMinimo)}. Es una regla legal: si no se cumple, no se puede enviar la rifa a revisión.`}
            />
          </p>
        </Burbuja>
      );
    }
    case 'descripcion':
      return (
        <Burbuja>
          <p style={{ marginBottom: 12 }}>Esta es una propuesta con los datos de tu rifa. Revísala:</p>
          <div className="w7-tarjeta-sug">
            <span className="cl-campo__etiqueta w7-fuerte">Sugerencia · Descripción del premio</span>
            <p>
              <ConCifras texto={item.texto} />
            </p>
            <div className="cl-grupo-botones">
              <button className="cl-btn" type="button" onClick={() => c.setDialogo('descripcion')}>
                Aplicar a la descripción
              </button>
              <button className="cl-btn cl-btn--texto" type="button" onClick={c.otraVersion}>
                Otra versión
              </button>
              <button className="cl-btn cl-btn--texto" type="button" onClick={() => void navigator.clipboard?.writeText(item.texto)}>
                <Icono nombre="copiar" tamano={20} />
                Copiar
              </button>
            </div>
          </div>
        </Burbuja>
      );
    case 'factura':
      return (
        <Burbuja>
          <p style={{ marginBottom: 12 }}>Leí la factura. Confirma que estos datos estén bien antes de usarlos:</p>
          <TarjetaDatosFactura e={e} />
          <p style={{ margin: '12px 0' }}>No pude leer bien el serial ni el número de motor: esa parte de la foto está borrosa. Compáralos con la moto o sube una foto más nítida.</p>
          <div className="cl-grupo-botones">
            <button className="cl-btn" type="button" onClick={() => c.setDialogo('factura')}>
              Usar estos datos
            </button>
            <a className="cl-btn cl-btn--secundario" href={rutaPaso(4)}>
              Corregir un dato
            </a>
            <a className="cl-btn cl-btn--texto" href={rutaPaso(4)}>
              Subir otra foto
            </a>
          </div>
        </Burbuja>
      );
    case 'falta':
      return (
        <Burbuja>
          <p>Llevas 4 de 7. Esto es lo que falta para enviar la rifa a revisión:</p>
          <ListaFalta e={e} />
          <PieAdelanto e={e} estilo={{ marginTop: 8 }} />
        </Burbuja>
      );
    case 'guion':
      return (
        <Burbuja>
          <p style={{ marginBottom: 12 }}>Este guion cumple las reglas de contenido. Grábalo en vertical, con buena luz y sin dinero en cámara.</p>
          <BloqueGuion e={e} compacto={compacto} />
          <div className="cl-grupo-botones" style={{ marginTop: 16 }}>
            <button className="cl-btn" type="button" onClick={() => c.setDialogo('guion')}>
              Usar este guion en un video
            </button>
            <button className="cl-btn cl-btn--texto" type="button" onClick={() => void navigator.clipboard?.writeText(filasGuion(e).map((f) => f.join(' · ')).join('\n'))}>
              <Icono nombre="copiar" tamano={20} />
              Copiar guion
            </button>
            <button className="cl-btn cl-btn--texto" type="button" onClick={() => c.chip('guion')}>
              Otra versión
            </button>
          </div>
        </Burbuja>
      );
    case 'subtitulos':
      return (
        <Burbuja>
          <p style={{ marginBottom: 12 }}>Escuché tu video. Estos son los subtítulos:</p>
          <BloqueSubtitulos e={e} />
          <p style={{ marginTop: 12 }}>
            Ojo: en el <span className="w7-d">00:21</span> dices “seguro te la llevas”. Es una promesa de ganar y el video puede ser rechazado. Te sugiero grabar de nuevo ese tramo o
            cortarlo.
          </p>
          <div className="cl-grupo-botones" style={{ marginTop: 16 }}>
            <button className="cl-btn" type="button" onClick={() => c.setDialogo('subtitulos')}>
              Agregar subtítulos al video
            </button>
            <a className="cl-btn cl-btn--texto" href="/videos/nuevo?estado=eligiendo">
              Editar subtítulos
            </a>
          </div>
        </Burbuja>
      );
    case 'revision':
      return (
        <Burbuja>
          <h3 className="cl-h3" style={{ margin: '4px 0 12px' }}>
            {tituloRevision(2)}
          </h3>
          <ListaRevision e={e} />
          <p className="w7-pie" style={{ marginTop: 12 }}>
            Esta revisión es una ayuda y puede equivocarse. La decisión final la toma una persona del equipo de Clover.
          </p>
          <a className="cl-btn cl-btn--secundario" href="/videos/nuevo" style={{ marginTop: 12 }}>
            Volver al video
          </a>
        </Burbuja>
      );
    case 'sugeridas':
      return e.sugerencias[item.contexto].length ? (
        <div className="w7-pila-2">
          <span className="w7-sugeridas__cabeza">
            <Icono nombre="asistente" tamano={16} />
            Sugerida por el asistente · Inteligencia artificial
          </span>
          {e.sugerencias[item.contexto].map((s) => (
            <div key={s.id} className="w7-tarjeta-sug">
              <span className="cl-campo__etiqueta w7-fuerte">{s.titulo}</span>
              <p>
                <ConCifras texto={s.texto} />
              </p>
              {s.aplicable ? (
                <button className="cl-btn cl-btn--texto" type="button" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => void navigator.clipboard?.writeText(s.texto)}>
                  <Icono nombre="copiar" tamano={20} />
                  Copiar
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null;
    case 'texto':
      return (
        <Burbuja>
          <p>{item.texto}</p>
          {item.usar ? (
            <button className="cl-btn cl-btn--secundario w7-btn-chico" type="button" style={{ marginTop: 12 }} onClick={() => void navigator.clipboard?.writeText(item.usar ?? '')}>
              Usar este texto
            </button>
          ) : null}
        </Burbuja>
      );
    case 'espera':
      return (
        <div className="cl-burbuja cl-burbuja--asistente" role="status">
          <AutorAsistente />
          <p className="w7-pie" style={{ margin: '4px 0 8px' }}>
            {item.texto}
          </p>
          <LineasEsqueleto lineas={2} />
        </div>
      );
  }
}

function FilaCalculo({ a, b }: { a: string; b: string }) {
  return (
    <>
      <span>{a}</span>
      <span className="w7-mono" style={{ fontSize: 14 }}>
        {b}
      </span>
    </>
  );
}

// ---------------------------------------------------------------- Redactar

export function Redactar({ c, compacto }: { c: Conversacion; compacto?: boolean }) {
  const [texto, setTexto] = useState('');
  const archivo = useRef<HTMLInputElement>(null);
  const enviar = () => {
    if (!texto.trim()) return;
    void c.preguntar(texto);
    setTexto('');
  };
  return (
    <form
      className="w7-redactar"
      onSubmit={(ev) => {
        ev.preventDefault();
        enviar();
      }}
    >
      <button className="cl-btn-icono" type="button" aria-label="Adjuntar" onClick={() => archivo.current?.click()}>
        <Icono nombre="adjuntar" />
      </button>
      <input
        ref={archivo}
        className="cl-oculto"
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        tabIndex={-1}
        aria-label="Adjuntar un archivo"
        onChange={(ev) => {
          c.adjuntar(ev.target.files?.[0]);
          ev.target.value = '';
        }}
      />
      <label className="cl-entrada">
        <textarea
          style={{ height: compacto ? 48 : 72 }}
          placeholder="Pregúntale al asistente"
          aria-label="Pregúntale al asistente"
          value={texto}
          onChange={(ev) => setTexto(ev.target.value)}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter' && !ev.shiftKey) {
              ev.preventDefault();
              enviar();
            }
          }}
        />
      </label>
      {compacto ? (
        <button
          className="cl-btn-icono cl-btn-icono--tinta"
          type="submit"
          aria-label="Enviar"
          disabled={!texto.trim()}
          style={texto.trim() ? undefined : { background: 'var(--cl-superficie-2)', color: 'var(--cl-texto-3)' }}
        >
          <Icono nombre="enviar" />
        </button>
      ) : (
        <button className="cl-btn" type="submit" disabled={!texto.trim()}>
          <Icono nombre="enviar" tamano={20} />
          Enviar
        </button>
      )}
    </form>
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

// ---------------------------------------------------------------- Diálogos

export function DialogosAsistente({ c, e }: { c: Conversacion; e: Escena }) {
  const cerrar = () => c.setDialogo(null);
  switch (c.dialogo) {
    case 'descripcion':
      return (
        <DialogoAntesDespues
          titulo="¿Cambiar la descripción del premio?"
          ancho={640}
          donde={
            <>
              <Icono nombre="premio" tamano={20} />
              <span>Paso 1 · Premio · Descripción</span>
            </>
          }
          antes={c.descripcion}
          despues={
            <u>
              <ConCifras texto={c.propuesta} />
            </u>
          }
          pie="Puedes editarla después en el paso Premio."
          alConfirmar={() => void c.aplicar('descripcion')}
          alCerrar={cerrar}
        />
      );
    case 'factura':
      return (
        <Dialogo etiqueta="¿Llenar el paso Evidencias con estos datos?" alCerrar={cerrar} ancho={640}>
          <h2 className="cl-h3">¿Llenar el paso Evidencias con estos datos?</h2>
          <ul className="w7-lista-dialogo">
            <li>
              <Icono nombre="factura" tamano={20} />
              <span>
                Factura: <span className="w7-d">{e.factura}</span>
              </span>
            </li>
            <li>
              <Icono nombre="premio" tamano={20} />
              <span>
                Valor del premio en la factura: <span className="w7-d">{formatearPesos(e.valorPremio)}</span>
              </span>
            </li>
            <li>
              <Icono nombre="fecha" tamano={20} />
              <span>
                Fecha de la factura: <span className="w7-d">05/11/2026</span>
              </span>
            </li>
            <li>
              <Icono nombre="alerta" tamano={20} />
              <span>Serial y número de motor: quedan vacíos para que los escribas tú.</span>
            </li>
          </ul>
          <p className="w7-pie">Nada se envía a revisión todavía.</p>
          <div className="w-dialogo__botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={cerrar}>
              Cancelar
            </button>
            <button className="cl-btn" type="button" data-foco-inicial onClick={() => void c.aplicar('factura')}>
              Sí, llenar
            </button>
          </div>
        </Dialogo>
      );
    case 'guion':
      return (
        <DialogoAntesDespues
          titulo="¿Poner el guion como texto del video?"
          antes="(vacío)"
          despues={
            <u>
              <ConCifras texto={textoVideoDelGuion(e)} />
            </u>
          }
          pie="El guion completo queda en tus notas del video; el texto del video es el resumen."
          confirmar="Sí, usar"
          alConfirmar={() => void c.aplicar('guion')}
          alCerrar={cerrar}
        />
      );
    case 'subtitulos':
      return (
        <DialogoConfirmar titulo="¿Agregar estos subtítulos?" confirmar="Sí, agregar" alCerrar={cerrar} alConfirmar={() => void c.aplicar('subtitulos')}>
          <p>Se sobreimprimen en “{e.video?.titulo ?? 'tu video'}”. Puedes quitarlos antes de enviarlo a revisión.</p>
        </DialogoConfirmar>
      );
    case 'borrar':
      return (
        <DialogoConfirmar titulo="¿Borrar la conversación con el asistente?" confirmar="Borrar" alCerrar={cerrar} alConfirmar={c.borrar}>
          <p>Se borra este historial. Lo que ya aplicaste a tu rifa no cambia.</p>
        </DialogoConfirmar>
      );
    case 'como':
      return (
        <Dialogo etiqueta="Cómo funciona el asistente" alCerrar={cerrar}>
          <h2 className="cl-h3">Cómo funciona el asistente</h2>
          <p>
            El Asistente de Clover es una inteligencia artificial. Lee los datos de tu rifa y los archivos que le envías para ayudarte. No ve tus datos bancarios. Puede equivocarse:
            todo lo que cambia algo te pide confirmación. Lo que hablas aquí lo puede revisar el equipo de Clover para mejorar el asistente.
          </p>
          <div className="w-dialogo__botones">
            <button className="cl-btn" type="button" onClick={cerrar}>
              Entendido
            </button>
          </div>
        </Dialogo>
      );
    default:
      return null;
  }
}
