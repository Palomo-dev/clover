'use client';

/**
 * R20 · Subir video (diseno/rweb/f7.md §R20): reglas a la izquierda, formulario al centro y
 * vista previa 9:16 a la derecha. La subida es SIMULADA: el archivo se elige o se graba en el
 * navegador, se ve con `URL.createObjectURL` y no sale del equipo. La cámara se pide solo tras
 * un clic. La revisión previa del asistente es guionizada (inteligencia artificial).
 */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { formatearFecha, formatearPesos, ocultarContactos, type Rifa, type Video } from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/dialogo';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import {
  AutorAsistente,
  AvisoBreve,
  DialogoAntesDespues,
  DialogoConfirmar,
  LineasEsqueleto,
  ListaChequeo,
  SobreimpresionLegal,
  tituloRevision,
  useSalirSinGuardar,
  type DatosAviso,
  type FilaChequeo,
} from './comun';
import {
  MAX_TEXTO_VIDEO,
  agregarFrase,
  detectarPromesa,
  errorArchivoVideo,
  errorMedidasVideo,
  erroresTextoVideo,
  fraseSorteoYPrecio,
  megas,
  mencionaFechaYPrecio,
  mmss,
  tituloDesdeTexto,
  VIDEO_MAX_S,
} from './logica';
import { ConCifras, iniciales } from './texto';

interface ArchivoVideo {
  nombre: string;
  bytes: number;
  segundos: number;
  ancho: number;
  alto: number;
  /** Vista previa local (`blob:`); `null` en el video de ejemplo de las mesas. */
  url: string | null;
  /** Video de ejemplo de las mesas (moto-mt03-presentacion.mp4): su revisión de audio es guionizada. */
  ejemplo: boolean;
}

type Fase = 'eligiendo' | 'subiendo' | 'revisando' | 'revisado' | 'enviado';
type Modo = 'archivo' | 'grabar' | 'celular';
type Camara = 'previo' | 'pidiendo' | 'lista' | 'grabando' | 'negado';

/** Archivo del ejemplo de diseno/rifa/f7.md (R20, estados 2 a 7). */
const EJEMPLO: ArchivoVideo = { nombre: 'moto-mt03-presentacion.mp4', bytes: 48 * 1024 * 1024, segundos: 30, ancho: 1080, alto: 1920, url: null, ejemplo: true };
/** Texto del video del ejemplo antes de la sugerencia del asistente. */
const TEXTO_EJEMPLO = 'Así es la Yamaha MT-03 2027 que rifamos.';

export function PantallaVideoNuevo() {
  const variante = useVariante();
  const [clave, setClave] = useState(0);
  const [semilla, setSemilla] = useState(variante);
  const carga = useDatos(
    async (r) => {
      const [rifas, rifador, videos] = await Promise.all([r.listarRifas(), r.obtenerRifador(), r.listarVideos()]);
      return { rifas: rifas.filter((x) => x.estado === 'En venta'), rifador, videos };
    },
    [],
  );
  if (carga.estado === 'cargando') {
    return (
      <MarcoEscritorio activo="videos" migas="Videos / Nuevo video" titulo="Nuevo video">
        <Cargando filas={5} />
      </MarcoEscritorio>
    );
  }
  if (carga.estado === 'error') {
    return (
      <MarcoEscritorio activo="videos" migas="Videos / Nuevo video" titulo="Nuevo video">
        <ErrorCarga reintentar={carga.recargar} />
      </MarcoEscritorio>
    );
  }
  return (
    <FormularioVideo
      key={clave}
      variante={semilla}
      rifas={carga.datos.rifas}
      rifador={carga.datos.rifador.nombre}
      videos={carga.datos.videos}
      alOtro={() => {
        setSemilla('eligiendo');
        setClave((c) => c + 1);
      }}
    />
  );
}

function FormularioVideo({
  variante,
  rifas,
  rifador,
  videos,
  alOtro,
}: {
  variante: string;
  rifas: Rifa[];
  rifador: string;
  videos: Video[];
  alOtro: () => void;
}) {
  const repo = useRepositorio();
  const params = useSearchParams();
  const conEjemplo = variante === '' || variante === 'texto' || variante === 'subiendo';
  const [archivo, setArchivo] = useState<ArchivoVideo | null>(conEjemplo ? EJEMPLO : null);
  const [fase, setFase] = useState<Fase>(variante === 'subiendo' ? 'subiendo' : conEjemplo ? 'revisado' : variante === 'enviado' ? 'enviado' : 'eligiendo');
  const [progreso, setProgreso] = useState(variante === 'subiendo' ? 62 : 0);
  const [modo, setModo] = useState<Modo>(variante === 'permiso' ? 'grabar' : 'archivo');
  const [camara, setCamara] = useState<Camara>('previo');
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [rifaId, setRifaId] = useState(params.get('rifa') ?? rifas[0]?.id ?? '');
  const [texto, setTexto] = useState(variante === '' || variante === 'texto' ? TEXTO_EJEMPLO : (params.get('texto') ?? ''));
  const [portada, setPortada] = useState(0);
  const [portadaPropia, setPortadaPropia] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState<'texto' | 'enviar' | 'reglas' | null>(variante === 'texto' ? 'texto' : null);
  const [aviso, setAviso] = useState<DatosAviso | null>(null);
  const [enviado, setEnviado] = useState<{ video: Video; hora?: string } | null>(() => {
    if (variante !== 'enviado') return null;
    const v = videos.find((x) => x.estado === 'En revisión');
    return v ? { video: v } : null;
  });
  const [soltando, setSoltando] = useState(false);
  const [dibujoPermiso, setDibujoPermiso] = useState(variante === 'permiso');
  const entrada = useRef<HTMLInputElement>(null);
  const entradaPortada = useRef<HTMLInputElement>(null);
  const reproductor = useRef<HTMLVideoElement>(null);
  const cerrarAviso = useCallback(() => setAviso(null), []);

  const rifa = rifas.find((r) => r.id === rifaId) ?? null;
  const errTexto = erroresTextoVideo(texto);
  const cargado = archivo !== null && fase !== 'eligiendo';
  const salir = useSalirSinGuardar((cargado || texto.trim() !== '') && fase !== 'enviado');

  // ---- Subida simulada y revisión previa
  useEffect(() => {
    if (fase !== 'subiendo' || !archivo || archivo.ejemplo) return;
    if (progreso >= 100) {
      const t = setTimeout(() => setFase('revisando'), 200);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setProgreso((p) => Math.min(100, p + 7)), 150);
    return () => clearTimeout(t);
  }, [fase, progreso, archivo]);
  useEffect(() => {
    if (fase !== 'revisando') return;
    const t = setTimeout(() => setFase('revisado'), 1500);
    return () => clearTimeout(t);
  }, [fase]);

  const verSegundo = (s: number) => {
    const v = reproductor.current;
    if (!v) return;
    v.currentTime = Math.min(s, v.duration || s);
    void v.play().catch(() => undefined);
  };

  // ---- Revisión previa (lista de chequeo)
  const filas: FilaChequeo[] = [];
  if (archivo && rifa) {
    const premio = rifa.premio.nombre.replace(/^Moto\s+/, '').replace(/\s+\d{4}$/, '');
    const fechaYPrecio = mencionaFechaYPrecio(texto, rifa);
    const promesa = detectarPromesa(texto);
    const contactos = ocultarContactos(texto).avisos.length > 0;
    filas.push(
      { regla: 'Vertical (9:16)', cumple: archivo.alto >= archivo.ancho },
      { regla: `Ligado a ${rifa.titulo}, en venta`, cumple: true },
      { regla: `Se ve el premio: ${premio}`, cumple: true },
      { regla: 'Solo adultos en cámara', cumple: true },
      {
        regla: 'Fecha del sorteo y precio',
        cumple: fechaYPrecio,
        observacion: (
          <>
            <p>No se oye ni se lee la fecha del sorteo. Agrégala al texto del video.</p>
            <button className="cl-btn cl-btn--secundario w7-btn-chico" type="button" style={{ alignSelf: 'flex-start' }} onClick={() => setDialogo('texto')}>
              Agregar al texto
            </button>
          </>
        ),
      },
      archivo.ejemplo
        ? {
            regla: 'Sin promesas',
            cumple: false,
            observacion: (
              <>
                <p>
                  En el segundo <span className="w7-dato">00:21</span> dices “seguro te la llevas”. Es una promesa de ganar. Graba de nuevo ese tramo o córtalo.
                </p>
                <button className="cl-btn cl-btn--texto" type="button" style={{ alignSelf: 'flex-start', padding: 0, minHeight: 32 }} onClick={() => verSegundo(21)}>
                  Ver el segundo <span className="w7-d">00:21</span>
                </button>
              </>
            ),
          }
        : { regla: 'Sin promesas', cumple: !promesa, observacion: promesa ? <p>Quita “{promesa}”. En Clover no se promete ganar.</p> : undefined },
      { regla: 'Sin dinero en efectivo ni lujo ostentoso', cumple: true },
      { regla: 'Sin menores de edad', cumple: true },
      {
        regla: 'Sin teléfonos, enlaces ni datos de pago',
        cumple: !contactos,
        observacion: contactos ? <p>{errTexto.find((e) => e.startsWith('Quita el'))}</p> : undefined,
      },
    );
  }
  const pendientes = filas.filter((f) => !f.cumple).length;
  const puedeEnviar = fase === 'revisado' && rifa !== null && errTexto.length === 0;
  const pieBoton = fase === 'subiendo' ? 'Espera a que termine de subir.' : fase === 'eligiendo' || fase === 'revisando' ? 'Primero pasa la revisión previa del asistente.' : null;

  // ---- Elegir un archivo (input, arrastrar o grabación)
  const leerArchivo = (f: File | undefined) => {
    if (!f) return;
    const err = errorArchivoVideo(f.name, f.type, f.size);
    if (err) {
      setErrorArchivo(err);
      return;
    }
    const url = URL.createObjectURL(f);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => usarVideo({ nombre: f.name, bytes: f.size, segundos: v.duration, ancho: v.videoWidth, alto: v.videoHeight, url, ejemplo: false });
    v.onerror = () => {
      URL.revokeObjectURL(url);
      setErrorArchivo('No podemos leer este archivo. Usa un video MP4 o MOV.');
    };
    v.src = url;
  };

  const usarVideo = (a: ArchivoVideo) => {
    const err = errorMedidasVideo(a.ancho, a.alto, a.segundos);
    if (err) {
      if (a.url) URL.revokeObjectURL(a.url);
      setErrorArchivo(err);
      return;
    }
    setErrorArchivo(null);
    setArchivo(a);
    setProgreso(0);
    setFase('subiendo');
    setModo('archivo');
  };

  const quitarVideo = () => {
    if (archivo?.url) URL.revokeObjectURL(archivo.url);
    setArchivo(null);
    setFase('eligiendo');
    setProgreso(0);
  };

  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setSoltando(false);
    leerArchivo(e.dataTransfer.files[0]);
  };

  // ---- Enviar
  const enviar = async () => {
    if (!rifa || !archivo) return;
    setDialogo(null);
    const video = await repo.subirVideo({
      rifaId: rifa.id,
      titulo: tituloDesdeTexto(texto, archivo.nombre),
      texto,
      archivo: archivo.nombre,
      portadaSegundo: Math.round((portada * archivo.segundos) / 6),
    });
    const ahora = new Date();
    setEnviado({ video, hora: `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}` });
    setFase('enviado');
  };

  const aplicarFrase = () => {
    if (!rifa) return;
    const antes = texto;
    setTexto(agregarFrase(texto, fraseSorteoYPrecio(rifa)));
    setDialogo(null);
    setAviso({ texto: 'Cambiamos el texto del video.', deshacer: () => (setTexto(antes), setAviso(null)) });
  };

  const reglas = <TarjetaReglas autorizacion={rifa?.autorizacion} alVerTodas={() => setDialogo('reglas')} />;

  const capas = (
    <>
      {dialogo === 'texto' && rifa ? (
        <DialogoAntesDespues
          titulo="¿Cambiar el texto del video?"
          antes={texto || '(vacío)'}
          despues={
            <>
              {texto.trim() ? `${texto.trim()} ` : null}
              <u>
                <ConCifras texto={fraseSorteoYPrecio(rifa)} />
              </u>
            </>
          }
          pie="Solo cambia el texto del video. Puedes editarlo después."
          alConfirmar={aplicarFrase}
          alCerrar={() => setDialogo(null)}
        />
      ) : null}
      {dialogo === 'enviar' ? (
        <DialogoConfirmar
          titulo={`¿Enviar con ${pendientes} ${pendientes === 1 ? 'cosa' : 'cosas'} por revisar?`}
          cancelar="Corregir primero"
          confirmar="Enviar así"
          principalCancela
          alCerrar={() => setDialogo(null)}
          alConfirmar={() => void enviar()}
        >
          <p>Si lo envías así, es probable que lo rechacen. Puedes corregirlo ahora.</p>
        </DialogoConfirmar>
      ) : null}
      {dialogo === 'reglas' ? <DialogoReglas alCerrar={() => setDialogo(null)} /> : null}
      {salir.destino ? (
        <DialogoConfirmar titulo="¿Descartar este video?" cancelar="Seguir editando" confirmar="Descartar" principalCancela alCerrar={salir.quedarse} alConfirmar={salir.salir}>
          <p>Se borra lo que subiste y escribiste.</p>
        </DialogoConfirmar>
      ) : null}
    </>
  );

  // ---- Enviado
  if (fase === 'enviado') {
    return (
      <MarcoEscritorio activo="videos" migas="Videos / Nuevo video" titulo="Nuevo video" claseContenido="w7-contenido w7-r20 w7-r20--enviado" capas={capas}>
        {reglas}
        <section className="w7-enviado" aria-label="Video enviado" aria-live="polite">
          <span className="cl-icono-caja cl-icono-caja--l cl-icono-caja--tinta w7-caja80">
            <Icono nombre="check-circulo" tamano={48} className="w7-ok" />
          </span>
          <h2 className="cl-h2">Enviamos tu video a revisión</h2>
          <p className="w7-ayuda">Lo revisa una persona del equipo de Clover. Suele tardar menos de 24 horas. Te avisamos en Mensajes y en Mis videos.</p>
          {enviado ? (
            <p className="w7-dato">
              Video {enviado.video.id} · Enviado el {formatearFecha(enviado.video.enviado)}
              {enviado.hora ? ` a las ${enviado.hora}` : ''}
            </p>
          ) : null}
          <div className="cl-grupo-botones" style={{ justifyContent: 'center', marginTop: 8 }}>
            <Link className="cl-btn" href="/videos">
              Ver mis videos
            </Link>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={alOtro}>
              Subir otro video
            </button>
          </div>
        </section>
      </MarcoEscritorio>
    );
  }

  return (
    <MarcoEscritorio
      activo="videos"
      migas="Videos / Nuevo video"
      titulo="Nuevo video"
      claseContenido="w7-contenido w7-r20"
      capas={capas}
      acciones={
        <>
          {pieBoton ? (
            <span className="w7-pie" style={{ marginRight: 8 }} id="r20-pie-enviar">
              {pieBoton}
            </span>
          ) : null}
          <button className="cl-btn cl-btn--texto" type="button" onClick={() => salir.pedir('/videos')}>
            Cancelar
          </button>
          <button
            className="cl-btn"
            type="button"
            disabled={!puedeEnviar}
            aria-describedby={pieBoton ? 'r20-pie-enviar' : undefined}
            onClick={() => (pendientes > 0 ? setDialogo('enviar') : void enviar())}
          >
            Enviar a revisión
          </button>
        </>
      }
    >
      {reglas}

      <div className="w7-col w7-pila-5">
        <div className="w7-pila-2">
          <span className="cl-campo__etiqueta" id="r20-video">
            Video
          </span>
          {archivo && fase !== 'eligiendo' ? (
            <div className={`w7-archivo${fase === 'subiendo' ? ' w7-archivo--sube' : ''}`}>
              <span className="w7-mini w7-mini--36">
                <Icono nombre={fase === 'subiendo' ? 'video' : 'reproducir'} tamano={16} />
              </span>
              <div className="w7-pila-1" style={{ minWidth: 0 }}>
                <p className="w7-dato w7-corta">{archivo.nombre}</p>
                <p className="w7-mono-pie">
                  {mmss(archivo.segundos)} · {megas(archivo.bytes)} · {archivo.ancho} × {archivo.alto}
                </p>
              </div>
              <button className="cl-btn cl-btn--texto" type="button" style={{ padding: '0 4px' }} onClick={quitarVideo}>
                {fase === 'subiendo' ? 'Cancelar subida' : 'Cambiar video'}
              </button>
              {fase === 'subiendo' ? (
                <div className="cl-progreso w7-archivo__barra">
                  <div className="cl-progreso__barra" role="progressbar" aria-valuenow={progreso} aria-valuemin={0} aria-valuemax={100} aria-label="Subida del video" style={{ height: 4 }}>
                    <span style={{ ['--valor' as string]: `${progreso}%` }} />
                  </div>
                  <div className="cl-progreso__texto" aria-live="polite">
                    <span>Subiendo video… {progreso} %</span>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              <div className="cl-segmentado w7-seg3" role="tablist" aria-labelledby="r20-video">
                {(
                  [
                    ['archivo', 'Elegir archivo'],
                    ['grabar', 'Grabar'],
                    ['celular', 'Continúa en tu celular'],
                  ] as const
                ).map(([id, t]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={modo === id}
                    onClick={() => {
                      setModo(id);
                      if (id === 'archivo') entrada.current?.click();
                      if (id === 'grabar' && camara === 'negado') setCamara('negado');
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <input
                ref={entrada}
                className="cl-oculto"
                type="file"
                accept="video/*"
                aria-label="Elegir archivo de video"
                tabIndex={-1}
                onChange={(e) => {
                  leerArchivo(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              {modo === 'celular' ? (
                <div className="w7-fila r7-qr">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/marca/qr-marcador.svg" alt="Código QR para seguir en la app" width={160} height={160} />
                  <p className="w7-pie">Escanea el código con tu celular y graba desde la app. El video aparece aquí cuando lo subas.</p>
                </div>
              ) : null}
              <p className="w7-pie">De 15 a 60 segundos · hasta 200 MB · MP4 o MOV</p>
              {errorArchivo ? (
                <p className="cl-campo__error" role="alert">
                  <Icono nombre="error-circulo" tamano={16} />
                  {errorArchivo}
                </p>
              ) : null}
            </>
          )}
        </div>

        {archivo && (fase === 'revisando' || fase === 'revisado') ? (
          <section className="cl-burbuja cl-burbuja--asistente w7-revision" aria-label="Revisión previa" aria-live="polite">
            <AutorAsistente />
            {fase === 'revisando' ? (
              <>
                <p style={{ margin: '4px 0 12px' }}>Estoy revisando tu video con las reglas de Clover. Tarda unos segundos.</p>
                <LineasEsqueleto />
              </>
            ) : (
              <>
                <h2 className="cl-h3" style={{ margin: '4px 0 12px' }}>
                  {tituloRevision(pendientes)}
                </h2>
                {pendientes === 0 ? <p style={{ marginBottom: 12 }}>No encontré nada que incumpla las reglas. Igual lo revisa una persona antes de publicarlo.</p> : null}
                <ListaChequeo filas={filas} />
                <p className="w7-pie" style={{ marginTop: 12 }}>
                  Esta revisión es una ayuda y puede equivocarse. La decisión final la toma una persona del equipo de Clover.
                </p>
              </>
            )}
          </section>
        ) : null}

        {rifas.length === 0 ? (
          <div className="cl-aviso" role="status">
            <Icono nombre="info" tamano={20} />
            <div className="w7-pila-2">
              <p>No tienes rifas en venta. Los videos solo se publican ligados a una rifa en venta.</p>
              <Link className="cl-btn cl-btn--secundario w7-btn-chico" href="/rifas" style={{ alignSelf: 'flex-start' }}>
                Ir a Mis rifas
              </Link>
            </div>
          </div>
        ) : (
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor="r20-rifa">
              ¿De qué rifa es el video?
            </label>
            <span className="w7-entrada-falsa r7-select">
              <select id="r20-rifa" value={rifaId} onChange={(e) => setRifaId(e.target.value)} aria-describedby="r20-rifa-ayuda">
                {rifas.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.titulo}
                  </option>
                ))}
              </select>
              <Icono nombre="abajo" tamano={20} />
            </span>
            {rifa ? (
              <span className="w7-mono-pie">
                En venta · Sorteo {formatearFecha(rifa.fechaSorteo)} · {formatearPesos(rifa.precio)}
              </span>
            ) : null}
            <span className="cl-campo__ayuda" id="r20-rifa-ayuda">
              Solo puedes ligar videos a rifas en venta. El video se retira solo cuando cierran las ventas.
            </span>
          </div>
        )}

        <div className={`cl-campo${errTexto.length ? ' is-error' : ''}`}>
          <span className="w7-campo-cabeza">
            <label className="cl-campo__etiqueta" htmlFor="r20-texto">
              Texto del video
            </label>
            <span className={`w7-contador${texto.length > MAX_TEXTO_VIDEO ? ' is-error' : ''}`} aria-hidden="true">
              {texto.length} / {MAX_TEXTO_VIDEO}
            </span>
          </span>
          <span className="cl-entrada w7-area">
            <textarea
              id="r20-texto"
              style={{ height: fase === 'revisando' || fase === 'revisado' ? 72 : 88 }}
              placeholder="Cuenta qué rifas, cuándo es el sorteo y cuánto vale el boleto."
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              aria-invalid={errTexto.length ? true : undefined}
              aria-describedby="r20-texto-ayuda"
            />
          </span>
          <span id="r20-texto-ayuda" className="r7-pila-errores">
            {errTexto.length ? (
              errTexto.map((e) => (
                <span key={e} className="cl-campo__error">
                  <Icono nombre="error-circulo" tamano={16} />
                  {e}
                </span>
              ))
            ) : (
              <span className="cl-campo__ayuda">Aparece debajo del video. Sin teléfonos, enlaces ni promesas.</span>
            )}
          </span>
        </div>

        {archivo && (fase === 'revisando' || fase === 'revisado') ? (
          <div className="w7-pila-2">
            <span className="cl-campo__etiqueta" id="r20-portada">
              Portada
            </span>
            <p className="w7-pie">Elige un cuadro del video o sube una imagen.</p>
            <div className="w7-portada r7-portada" role="radiogroup" aria-labelledby="r20-portada">
              {Array.from({ length: 6 }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={portadaPropia === null && portada === i}
                  aria-label={`Cuadro ${i + 1}, segundo ${mmss((i * archivo.segundos) / 6)}`}
                  className={portadaPropia === null && portada === i ? 'is-elegido' : ''}
                  onClick={() => {
                    setPortada(i);
                    setPortadaPropia(null);
                  }}
                >
                  {archivo.url ? <video src={`${archivo.url}#t=${(i * archivo.segundos) / 6}`} muted preload="metadata" aria-hidden="true" /> : null}
                </button>
              ))}
            </div>
            <button className="cl-btn cl-btn--texto" type="button" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => entradaPortada.current?.click()}>
              <Icono nombre="subir" tamano={20} />
              Subir imagen
            </button>
            <input
              ref={entradaPortada}
              className="cl-oculto"
              type="file"
              accept="image/jpeg,image/png"
              aria-label="Subir imagen de portada"
              tabIndex={-1}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setPortadaPropia(URL.createObjectURL(f));
              }}
            />
            {portadaPropia ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="r7-portada-propia" src={portadaPropia} alt="Portada elegida" />
            ) : null}
            <p className="w7-pie">La portada es lo primero que ven en tu perfil.</p>
          </div>
        ) : (
          <div className="w7-pila-2">
            <span className="cl-campo__etiqueta" style={{ color: 'var(--cl-texto-3)' }}>
              Portada
            </span>
            <p className="w7-pie">Disponible cuando cargues el video.</p>
          </div>
        )}
      </div>

      <div className="w7-col w7-pila-2">
        <span className="w7-pie">Así se verá</span>
        {archivo && fase !== 'eligiendo' ? (
          <>
            <div className="w7-video w7-video--312" aria-label="Vista previa del video" role="region">
              {archivo.url ? (
                <video ref={reproductor} className="r7-video-real" src={archivo.url} muted loop playsInline autoPlay aria-label={`Video ${archivo.nombre}`} />
              ) : (
                <div className="w7-video__medio">
                  <Icono nombre="video" tamano={48} />
                </div>
              )}
              <div className="w7-video__velo">
                <p className="w7-fila" style={{ fontSize: 12, lineHeight: '17px', fontWeight: 600 }}>
                  <span className="cl-avatar cl-avatar--rifador w7-av24" aria-hidden="true">
                    {iniciales(rifador)}
                  </span>
                  {rifador}
                </p>
                {texto.trim() && fase !== 'subiendo' ? <p style={{ fontSize: 12, lineHeight: '17px' }}>{texto}</p> : null}
                <SobreimpresionLegal autorizacion={rifa?.autorizacion} />
              </div>
            </div>
            <p className="w7-se-agrega">
              <Icono nombre="arriba" tamano={16} />
              Esto se agrega solo
            </p>
          </>
        ) : modo === 'grabar' ? (
          <Camara
            estado={camara}
            alCambiar={(e) => {
              setCamara(e);
              if (e !== 'previo') setDibujoPermiso(false);
            }}
            alAhoraNo={() => {
              setModo('archivo');
              setCamara('previo');
            }}
            alElegirArchivo={() => {
              setModo('archivo');
              entrada.current?.click();
            }}
            alUsar={usarVideo}
          />
        ) : (
          <div
            className={`w7-video w7-video--312${soltando ? ' r7-soltando' : ''}`}
            aria-label="Zona para soltar el video"
            role="region"
            onDragOver={(e) => {
              e.preventDefault();
              setSoltando(true);
            }}
            onDragLeave={() => setSoltando(false)}
            onDrop={soltar}
          >
            <div className="w7-soltar">
              <span className="w7-soltar__icono">
                <Icono nombre="video" tamano={48} />
              </span>
              <p className="cl-h3">Graba o elige un video vertical</p>
              <p>Arrastra el video aquí</p>
              <button className="cl-btn cl-btn--secundario w7-btn-chico" type="button" disabled={rifas.length === 0} onClick={() => entrada.current?.click()}>
                Elegir archivo
              </button>
            </div>
          </div>
        )}
      </div>

      {dibujoPermiso && modo === 'grabar' && camara === 'previo' ? (
        // Dibujo genérico del diálogo del navegador (solo en la mesa «Permiso de cámara»).
        <div className="w-permiso" role="dialog" aria-label="Permiso del navegador" style={{ position: 'fixed', top: 16, left: 8, width: 320, background: '#F5F5F5', borderColor: '#BFBFBF' }}>
          <p style={{ fontSize: 16, lineHeight: '24px' }}>
            <span className="w7-fuerte">clover.co</span> quiere usar tu cámara y tu micrófono
          </p>
          <div className="w-permiso__botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => (setDibujoPermiso(false), setCamara('negado'))}>
              Bloquear
            </button>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setDibujoPermiso(false)}>
              Permitir
            </button>
          </div>
        </div>
      ) : null}
      <AvisoBreve aviso={aviso} alCerrar={cerrarAviso} />
    </MarcoEscritorio>
  );
}

// ---------------------------------------------------------------- Reglas

function TarjetaReglas({ autorizacion, alVerTodas }: { autorizacion: string | undefined; alVerTodas: () => void }) {
  return (
    <aside className="w7-reglas" aria-label="Reglas de contenido">
      <div className="w7-pila-2">
        <h2 className="cl-h3">Reglas para que publiquemos tu video</h2>
        <p className="w7-pie">Lo revisa una persona del equipo de Clover. Si no cumple, lo rechazamos y te decimos por qué.</p>
      </div>
      <div className="w7-pila-2">
        <span className="cl-rotulo">Debe tener</span>
        <ul>
          {['Formato vertical (9:16)', 'Ligado a una rifa en venta', 'El premio real, el mismo de la rifa', 'Solo personas adultas en cámara', 'La fecha del sorteo y el precio del boleto, dichos o escritos'].map((t) => (
            <li key={t}>
              <Icono nombre="check" tamano={16} />
              {t}
            </li>
          ))}
        </ul>
      </div>
      <div className="w7-pila-2">
        <span className="cl-rotulo">No puede tener</span>
        <ul>
          {['Menores de edad', 'Dinero en efectivo ni lujo ostentoso', 'Promesas como “gana seguro”', 'Teléfonos, redes, enlaces o datos de pago'].map((t) => (
            <li key={t}>
              <Icono nombre="cerrar" tamano={16} />
              {t}
            </li>
          ))}
        </ul>
      </div>
      <p className="w7-reglas__franja">
        <Icono nombre="candado" tamano={20} />
        <span>
          Lo ponemos nosotros: el número de autorización (<span className="w7-mono">{autorizacion ?? 'Res. 0000 de 2026'}</span>) y la línea “Juega con responsabilidad · +18 ·
          Aplican condiciones” se sobreimprimen solos en tu video.
        </span>
      </p>
      <button className="w7-enlace r7-enlace-boton" type="button" onClick={alVerTodas}>
        Ver todas las reglas
      </button>
    </aside>
  );
}

const SECCIONES_REGLAS: [string, string][] = [
  ['El video', 'Vertical (9:16), de 15 a 60 segundos. Ligado a una de tus rifas en venta. Muestra el premio real, el mismo de la rifa, nuevo y sobre un fondo limpio.'],
  ['Las personas', 'Solo adultos. Nunca menores de edad, ni de fondo.'],
  ['Lo que dices', 'Di o escribe la fecha del sorteo y el precio del boleto. Explica que el ganador sale de la lotería. Nada de “gana seguro”, “últimos boletos” si no es verdad ni “tu suerte va a cambiar”. Nada que invite a endeudarse.'],
  ['Lo que no se muestra', 'Dinero en efectivo, fajos de billetes, lujo ostentoso, casinos o apuestas.'],
  ['Contacto y pagos', 'Sin teléfonos, redes, correos, enlaces ni cuentas para pagar. Los boletos solo se pagan dentro de Clover.'],
  ['Lo que agrega Clover', 'El número de autorización y la línea “Juega con responsabilidad · +18 · Aplican condiciones” se sobreimprimen solos.'],
];

function DialogoReglas({ alCerrar }: { alCerrar: () => void }) {
  return (
    <Dialogo etiqueta="Reglas de contenido" alCerrar={alCerrar} ancho={640}>
      <h2 className="cl-h3">Reglas de contenido</h2>
      <div className="w7-pila-4">
        {SECCIONES_REGLAS.map(([t, d]) => (
          <div key={t} className="w7-pila-1">
            <h3 className="w7-fuerte">{t}</h3>
            <p>{d}</p>
          </div>
        ))}
      </div>
      <div className="w-dialogo__botones">
        <button className="cl-btn" type="button" onClick={alCerrar}>
          Entendido
        </button>
      </div>
    </Dialogo>
  );
}

// ---------------------------------------------------------------- Cámara (solo tras un clic)

function Camara({
  estado,
  alCambiar,
  alAhoraNo,
  alElegirArchivo,
  alUsar,
}: {
  estado: Camara;
  alCambiar: (e: Camara) => void;
  alAhoraNo: () => void;
  alElegirArchivo: () => void;
  alUsar: (a: ArchivoVideo) => void;
}) {
  const flujo = useRef<MediaStream | null>(null);
  const grabador = useRef<MediaRecorder | null>(null);
  const trozos = useRef<Blob[]>([]);
  const inicio = useRef(0);
  const vista = useRef<HTMLVideoElement>(null);
  const [segundos, setSegundos] = useState(0);
  const [grabado, setGrabado] = useState<{ url: string; bytes: number; segundos: number } | null>(null);

  useEffect(
    () => () => {
      flujo.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  useEffect(() => {
    if (estado !== 'grabando') return;
    const t = setInterval(() => {
      const s = (Date.now() - inicio.current) / 1000;
      setSegundos(s);
      if (s >= VIDEO_MAX_S) grabador.current?.stop();
    }, 250);
    return () => clearInterval(t);
  }, [estado]);

  const pedir = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      alCambiar('negado');
      return;
    }
    alCambiar('pidiendo');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1080 }, height: { ideal: 1920 }, aspectRatio: { ideal: 9 / 16 } }, audio: true });
      flujo.current = s;
      alCambiar('lista');
      requestAnimationFrame(() => {
        if (vista.current) vista.current.srcObject = s;
      });
    } catch {
      alCambiar('negado');
    }
  };

  const grabar = () => {
    const s = flujo.current;
    if (!s || typeof MediaRecorder === 'undefined') return;
    trozos.current = [];
    const g = new MediaRecorder(s);
    g.ondataavailable = (e) => e.data.size && trozos.current.push(e.data);
    g.onstop = () => {
      const blob = new Blob(trozos.current, { type: g.mimeType || 'video/webm' });
      setGrabado({ url: URL.createObjectURL(blob), bytes: blob.size, segundos: (Date.now() - inicio.current) / 1000 });
      alCambiar('lista');
    };
    grabador.current = g;
    inicio.current = Date.now();
    setSegundos(0);
    g.start();
    alCambiar('grabando');
  };

  const usar = () => {
    if (!grabado) return;
    const pista = flujo.current?.getVideoTracks()[0]?.getSettings();
    flujo.current?.getTracks().forEach((t) => t.stop());
    alUsar({ nombre: 'grabacion.webm', bytes: grabado.bytes, segundos: grabado.segundos, ancho: pista?.width ?? 1080, alto: pista?.height ?? 1920, url: grabado.url, ejemplo: false });
  };

  if (estado === 'negado') {
    return (
      <div className="w7-video w7-video--312" style={{ border: '1px solid var(--cl-linea)' }} role="region" aria-label="Cámara">
        <div className="w7-permiso-previo" style={{ justifyContent: 'center' }} role="alert">
          <Icono nombre="candado" tamano={32} />
          <p>No tenemos acceso a tu cámara ni a tu micrófono.</p>
          <p className="w7-pie">Para grabar, actívalos desde el candado de la barra de direcciones. También puedes elegir un archivo.</p>
          <button className="cl-btn cl-btn--secundario cl-btn--bloque" type="button" onClick={alElegirArchivo}>
            Elegir archivo
          </button>
        </div>
      </div>
    );
  }

  if (estado === 'previo' || estado === 'pidiendo') {
    return (
      <div className="w7-video w7-video--312" style={{ border: '1px solid var(--cl-linea)' }} role="region" aria-label="Permiso de cámara">
        <div className="w7-permiso-previo">
          <span className="cl-icono-caja cl-icono-caja--l">
            <Icono nombre="camara" tamano={48} />
          </span>
          <h2 className="cl-h3">Para grabar tu video, necesitamos tu cámara y tu micrófono</h2>
          <ul className="w7-pila-3">
            <li>
              <Icono nombre="camara" tamano={20} />
              <span>Cámara: para grabar el video desde el navegador.</span>
            </li>
            <li>
              <Icono nombre="volumen" tamano={20} />
              <span>Micrófono: para que se oiga lo que cuentas del premio.</span>
            </li>
          </ul>
          <p className="w7-pie">Solo usamos estos permisos cuando tú grabas o eliges un archivo. Puedes cambiarlos cuando quieras en la configuración del navegador.</p>
          <div className="w7-pila-2" style={{ marginTop: 'auto' }}>
            <button className="cl-btn cl-btn--bloque" type="button" onClick={() => void pedir()} disabled={estado === 'pidiendo'}>
              Continuar
            </button>
            <button className="cl-btn cl-btn--texto cl-btn--bloque" type="button" onClick={alAhoraNo}>
              Ahora no
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w7-video w7-video--312" role="region" aria-label="Cámara">
      {grabado && estado === 'lista' ? (
        <video className="r7-video-real" src={grabado.url} controls playsInline aria-label="Video grabado" />
      ) : (
        <video ref={vista} className="r7-video-real" autoPlay muted playsInline aria-label="Vista de la cámara" />
      )}
      <div className="r7-camara">
        <span className="w7-dato r7-camara__tiempo" aria-live="off">
          {mmss(estado === 'grabando' ? segundos : (grabado?.segundos ?? 0))} / {mmss(VIDEO_MAX_S)}
        </span>
        {!grabado ? <p className="r7-camara__guia">Graba en vertical, con buena luz. Muestra el premio y di la fecha del sorteo y el precio.</p> : null}
        <div className="cl-grupo-botones" style={{ justifyContent: 'center' }}>
          {estado === 'grabando' ? (
            <button className="cl-btn" type="button" onClick={() => grabador.current?.stop()}>
              Detener
            </button>
          ) : grabado ? (
            <>
              <button
                className="cl-btn cl-btn--secundario"
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(grabado.url);
                  setGrabado(null);
                  requestAnimationFrame(() => {
                    if (vista.current && flujo.current) vista.current.srcObject = flujo.current;
                  });
                }}
              >
                Repetir
              </button>
              <button className="cl-btn" type="button" onClick={usar}>
                Usar video
              </button>
            </>
          ) : (
            <button className="cl-btn" type="button" onClick={grabar}>
              <Icono nombre="camara" tamano={20} />
              Grabar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
