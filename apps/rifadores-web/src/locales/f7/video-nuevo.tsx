'use client';

/**
 * R20 · Nuevo video. Tableros Subir*: elegir o grabar, subir, la revisión previa del asistente y el envío.
 * Con el ejemplo, la subida y la revisión son simuladas y el archivo no sale del equipo. Con la API, la revisión previa la
 * hace el servidor sobre el texto y las medidas, y el archivo sube al enviar.
 *
 * `?estado=`: corto, largo, horizontal, formato, pesado, camara-no, permiso, grabando, toma, toma-corta, subiendo, fallo, revisando,
 * premios, premios-falta, premios-corregir (en un combo), observaciones, ok, rifa, portada, texto, confirmar, descartar, reglas, sin-rifas, enviado, cargando, error. `?rifa=` y `?texto=` llegan llenos.
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ErrorRepositorio, formatearFecha, formatearPesos, type RevisionPreviaVideo, type Rifa, type Video } from '@clover/datos-rifadores';
import { AreaTexto, Bloque, Boton, Campo, Casilla, Icono, InsigniaVerificado, Logo } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Acciones, Datos } from '@/locales/f6/piezas-sorteo';
import { AvisoFlotante, BarraAccion, Cargando, Dialogo, EstadoCentrado, horaAhora, MiniaturaPremio, useCelular } from '@/locales/kit';
import { PanelAsistente } from '@/locales/panel-asistente';
import { useVariante } from '@/locales/variante';
import { Barrita } from './barrita';
import { ErrorPagina, useEstable } from '@/locales/f7m/comun';
import { useSalirSinGuardar } from './comun';
import { agregarFrase, cuadroDeVideo, MAX_TEXTO_VIDEO, megas, mmss, tituloDesdeTexto } from './logica';
import { errorDeArchivo, errorDeMedidas, errorTextoVideo, fraseFechaYPrecio, NO_SE_LEE, revisar, type ErrorVideo, type Revision } from './reglas-video';
import { CamaraVideo, type EscenaCamara, type Toma } from './video-camara';
import { PremiosDelVideo, QueSaleEnElVideo } from './video-premios';
import { MarcoEnfocado, ReglasCompletas, ReglasCortas, Reproductor, selloVideo } from './video-piezas';
import type { PremioConFoto } from '@/datos/fotos';

interface ArchivoVideo {
  nombre: string;
  bytes: number;
  segundos: number;
  ancho: number;
  alto: number;
  /** Vista previa local (`blob:`); `null` en el video de ejemplo. */
  url: string | null;
}

type Fase = 'eligiendo' | 'subiendo' | 'fallo' | 'revisando' | 'revisado' | 'enviado';

const MB = 1024 * 1024;
const EJEMPLO: ArchivoVideo = { nombre: 'moto-mt03.mp4', bytes: 48 * MB, segundos: 30, ancho: 1080, alto: 1920, url: null };
const AUDIO_EJEMPLO = { frase: 'seguro te la llevas', segundo: 21 };
const TEXTO_EJEMPLO = 'Llegó la moto. Mírala de cerca antes del sorteo.';
/** Cuadros para elegir la portada. */
const CUADROS = 7;

const FASES: Record<string, Fase> = { subiendo: 'subiendo', descartar: 'subiendo', fallo: 'fallo', revisando: 'revisando', enviado: 'enviado' };
for (const v of ['premios', 'premios-falta', 'premios-corregir', 'observaciones', 'ok', 'rifa', 'portada', 'texto', 'confirmar', 'reglas']) FASES[v] = 'revisado';
const ERRORES: Record<string, ErrorVideo | null> = {
  corto: errorDeMedidas({ ancho: 1080, alto: 1920, segundos: 9 }),
  largo: errorDeMedidas({ ancho: 1080, alto: 1920, segundos: 84 }),
  horizontal: errorDeMedidas({ ancho: 1920, alto: 1080, segundos: 30 }),
  formato: NO_SE_LEE,
  pesado: errorDeArchivo('video.mp4', 'video/mp4', 312 * MB),
};
const ESCENAS: Record<string, EscenaCamara> = { permiso: 'grabar', grabando: 'grabando', toma: 'toma', 'toma-corta': 'toma-corta' };

export function PantallaVideoNuevo() {
  const variante = useVariante();
  const router = useRouter();
  const [intento, setIntento] = useState(0);
  const pedida = useSearchParams().get('rifa');
  const carga = useDatos(async (r) => {
    const [rifas, videos] = await Promise.all([r.listarRifas(), r.listarVideos()]);
    const aparte = pedida && !rifas.some((x) => x.id === pedida) ? await r.obtenerRifa(pedida).catch(() => null) : null;
    return { rifas: [...rifas, ...(aparte ? [aparte] : [])].filter((x) => x.estado === 'En venta'), enviado: videos.find((x) => x.estado === 'En revisión') ?? null };
  }, [pedida]);
  const salir = () => router.push('/videos');
  if (variante === 'cargando' || carga.estado === 'cargando') {
    return (
      <MarcoEnfocado titulo="Nuevo video" alCerrar={salir}>
        <Cargando etiqueta="Cargando tus rifas">
          <span className="cl-esqueleto rw-esq-titulo" />
          <span className="cl-esqueleto rw-esq-tabla" />
        </Cargando>
      </MarcoEnfocado>
    );
  }
  if (variante === 'error' || carga.estado === 'error') {
    return (
      <MarcoEnfocado titulo="Nuevo video" alCerrar={salir}>
        <ErrorPagina alReintentar={carga.recargar} />
      </MarcoEnfocado>
    );
  }
  return <Formulario key={`${variante}-${intento}`} variante={intento ? '' : variante} rifas={variante === 'sin-rifas' ? [] : carga.datos.rifas} ejemploEnviado={carga.datos.enviado} alOtro={() => setIntento((n) => n + 1)} />;
}

function Formulario({ variante, rifas, ejemploEnviado, alOtro }: { variante: string; rifas: Rifa[]; ejemploEnviado: Video | null; alOtro: () => void }) {
  const esCelular = useCelular();
  const repo = useRepositorio();
  const router = useRouter();
  const params = useSearchParams();
  const faseInicial = FASES[variante] ?? 'eligiendo';
  const conEjemplo = faseInicial !== 'eligiendo' && faseInicial !== 'enviado';

  const [fase, setFase] = useState<Fase>(faseInicial);
  const [archivo, setArchivo] = useState<ArchivoVideo | null>(conEjemplo ? EJEMPLO : null);
  const [audio, setAudio] = useState(conEjemplo && variante !== 'ok' ? AUDIO_EJEMPLO : undefined);
  const [progreso, setProgreso] = useState(['subiendo', 'fallo', 'descartar'].includes(variante) ? 42 : 0);
  const [error, setError] = useState<ErrorVideo | null>(ERRORES[variante] ?? null);
  const [camara, setCamara] = useState<'cerrada' | 'previa' | 'abierta' | 'negada'>(variante === 'camara-no' ? 'negada' : variante === 'previa' ? 'previa' : ESCENAS[variante] ? 'abierta' : 'cerrada');
  const [escena, setEscena] = useState(ESCENAS[variante]);
  const [rifaId, setRifaId] = useState(() => {
    const pedida = params.get('rifa');
    return rifas.find((r) => r.id === pedida)?.id ?? rifas[0]?.id ?? '';
  });
  const rifa = rifas.find((r) => r.id === rifaId) ?? null;
  const [texto, setTexto] = useState(params.get('texto') ?? (conEjemplo ? (variante === 'ok' && rifa ? agregarFrase(TEXTO_EJEMPLO, fraseFechaYPrecio(rifa)) : TEXTO_EJEMPLO) : ''));
  const [portada, setPortada] = useState(0);
  const [portadaElegida, setPortadaElegida] = useState(0);
  const [imagen, setImagen] = useState<string | null>(null);
  const [imagenElegida, setImagenElegida] = useState<string | null>(null);
  const conApi = repo.origen === 'api';
  const [dialogo, setDialogo] = useState<'rifa' | 'portada' | 'texto' | 'confirmar' | 'reglas' | 'ajustes' | 'descartar' | null>(
    variante === 'rifa' || variante === 'portada' || variante === 'texto' || variante === 'confirmar' || variante === 'reglas' || variante === 'descartar' ? variante : null,
  );
  const [aviso, setAviso] = useState<{ texto: string; deshacer?: () => void } | null>(null);
  const [verCumplen, setVerCumplen] = useState(variante === 'ok');
  const [soltando, setSoltando] = useState(false);
  /** En un combo, antes de enviar se confirma qué premios se ven. */
  const [viendoPremios, setViendoPremios] = useState(variante.startsWith('premios'));
  /** En el celular, qué sale se marca en la misma página, como en la app. */
  const [salen, setSalen] = useState<string[]>([]);
  const [otraCosa, setOtraCosa] = useState(false);
  const [asistente, setAsistente] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<{ video: Video; hora: string } | null>(variante === 'enviado' && ejemploEnviado ? { video: ejemploEnviado, hora: '09:40' } : null);
  const entrada = useRef<HTMLInputElement>(null);
  const entradaPortada = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const cerrar = useEstable(() => setDialogo(null));

  const hayAlgo = fase !== 'enviado' && (archivo !== null || texto.trim() !== '');
  const salida = useSalirSinGuardar(hayAlgo);
  const errorTexto = errorTextoVideo(texto);

  // Subida y revisión simuladas. Sin red, la subida se corta y se puede seguir desde donde iba.
  useEffect(() => {
    if (fase !== 'subiendo' || variante === 'subiendo' || variante === 'descartar') return;
    const t = setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return setFase('fallo');
      if (progreso >= 100) return setFase('revisando');
      setProgreso((p) => Math.min(100, p + 7));
    }, 150);
    return () => clearTimeout(t);
  }, [fase, progreso, variante]);
  useEffect(() => {
    if (fase !== 'revisando' || variante === 'revisando') return;
    const t = setTimeout(() => setFase('revisado'), 1500);
    return () => clearTimeout(t);
  }, [fase, variante]);
  const urlVideo = archivo?.url;
  useEffect(() => () => void (urlVideo && URL.revokeObjectURL(urlVideo)), [urlVideo]);

  // La revisión del servidor, medio segundo después de dejar de escribir.
  const titulo = tituloDesdeTexto(texto, archivo?.nombre ?? '');
  const porRevisar = conApi && fase === 'revisado' && archivo && rifaId && texto.trim() && !errorTexto ? JSON.stringify([rifaId, texto.trim(), archivo.segundos, archivo.ancho, archivo.alto]) : '';
  const [delServidor, setDelServidor] = useState<{ para: string; revision?: RevisionPreviaVideo; falla?: string } | null>(null);
  useEffect(() => {
    if (!porRevisar) return;
    let vivo = true;
    const [rifaRevisada, textoRevisado, duracionSegundos, ancho, alto] = JSON.parse(porRevisar) as [string, string, number, number, number];
    const t = setTimeout(() => {
      repo.revisarVideoAntes({ rifaId: rifaRevisada, titulo, texto: textoRevisado, duracionSegundos, ancho, alto }).then(
        (r) => vivo && setDelServidor({ para: porRevisar, ...(r ? { revision: r } : {}) }),
        (e: unknown) => vivo && setDelServidor({ para: porRevisar, falla: e instanceof ErrorRepositorio && e.codigoApi && e.codigo !== 'red' ? e.message : 'No pudimos hacer la revisión previa. Puedes enviarlo: lo mira una persona.' }),
      );
    }, 500);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [porRevisar, repo, titulo]);
  const suya = delServidor?.para === porRevisar ? delServidor : null;
  const revisandoAhora = conApi ? Boolean(porRevisar) && !suya : fase === 'revisando';

  const usarVideo = (a: ArchivoVideo) => {
    const e = errorDeMedidas(a);
    setCamara('cerrada');
    setEscena(undefined);
    setError(e);
    if (e) {
      if (a.url) URL.revokeObjectURL(a.url);
      setArchivo(null);
      setFase('eligiendo');
      return;
    }
    setAudio(undefined);
    setArchivo(a);
    setPortada(0);
    setImagen(null);
    setProgreso(0);
    // Con datos reales no hay subida de mentira: el archivo sube al enviar.
    setFase(conApi ? 'revisado' : 'subiendo');
    window.scrollTo?.(0, 0);
  };

  const leerArchivo = (f: File | undefined) => {
    if (!f) return;
    setCamara('cerrada');
    const e = errorDeArchivo(f.name, f.type, f.size);
    if (e) {
      setError(e);
      setArchivo(null);
      setFase('eligiendo');
      return;
    }
    const url = URL.createObjectURL(f);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => usarVideo({ nombre: f.name, bytes: f.size, segundos: v.duration, ancho: v.videoWidth, alto: v.videoHeight, url });
    v.onerror = () => {
      URL.revokeObjectURL(url);
      setError(NO_SE_LEE);
      setFase('eligiendo');
    };
    v.src = url;
  };

  const quitarVideo = () => {
    setArchivo(null);
    setError(null);
    setProgreso(0);
    setFase('eligiendo');
  };
  const elegirArchivo = () => entrada.current?.click();
  const abrirCamara = () => {
    setEscena(undefined);
    setCamara('abierta');
  };
  const grabar = async () => {
    setError(null);
    // En el celular primero se cuenta para qué es la cámara, antes de que pregunte el navegador.
    if (esCelular && !(await camaraPermitida())) return setCamara('previa');
    abrirCamara();
  };

  const segundoDe = (i: number) => Math.round(((i + 0.5) * (archivo?.segundos ?? 30)) / CUADROS);
  const delCombo = esCelular && conApi ? (rifa?.combo?.premios ?? []) : [];
  const dijoQueSale = !delCombo.length || otraCosa || salen.length > 0;
  const sePuedeEnviar = dijoQueSale && fase === 'revisado' && rifa !== null && texto.trim() !== '' && !errorTexto && !revisandoAhora;
  const nota =
    fase === 'subiendo' ? 'Espera a que termine de subir.' : fase === 'fallo' ? 'Falta subir el video.' : revisandoAhora ? 'Primero termina la revisión previa.' : errorTexto ? 'Corrige el texto del video.' : !texto.trim() ? 'Falta el texto del video.' : dijoQueSale ? '' : 'Marca qué sale en tu video.';

  const premios = esCelular ? undefined : rifa?.combo?.premios;
  const seguir = () => {
    if (!premios) return void enviar(delCombo.length ? salen : undefined);
    setDialogo(null);
    setViendoPremios(true);
    window.scrollTo?.(0, 0);
  };

  const enviar = async (salen?: string[]) => {
    if (!rifa || !archivo || enviando) return;
    setDialogo(null);
    if (repo.origen === 'api' && !archivo.url) {
      // El video de ejemplo no existe como archivo: no se dice que llegó.
      setAviso({ texto: 'Elige un video de tu equipo. No se envió nada.' });
      return;
    }
    setEnviando(true);
    try {
      // El archivo elegido o grabado vive en su `blob:`; la API lo exige con sus medidas.
      const real = repo.origen === 'api' && archivo.url ? await fetch(archivo.url).then((r) => r.blob()) : null;
      // El servidor guarda la portada como imagen: del cuadro elegido se manda la foto.
      const portadaImagen = !real || !archivo.url ? null : imagen ? await fetch(imagen).then((r) => r.blob()) : await cuadroDeVideo(archivo.url, segundoDe(portada));
      const nuevo = await repo.subirVideo({
        rifaId: rifa.id,
        titulo,
        texto,
        archivo: archivo.nombre,
        portadaSegundo: segundoDe(portada),
        ...(real ? { archivoVideo: real, duracionSegundos: archivo.segundos, ancho: archivo.ancho, alto: archivo.alto } : {}),
        ...(portadaImagen ? { portadaImagen } : {}),
        ...(salen ? { premios: salen } : {}),
      });
      setEnviado({ video: nuevo, hora: horaAhora() });
      setViendoPremios(false);
      setFase('enviado');
      window.scrollTo?.(0, 0);
    } catch (e) {
      setAviso({ texto: e instanceof Error && e.message ? e.message : 'No pudimos enviarlo. Inténtalo de nuevo.' });
    } finally {
      setEnviando(false);
    }
  };

  const usarFrase = () => {
    if (!rifa) return;
    const antes = texto;
    setTexto(agregarFrase(texto, fraseFechaYPrecio(rifa)));
    setDialogo(null);
    setAviso({
      texto: 'Texto actualizado.',
      deshacer: () => {
        setTexto(antes);
        setAviso(null);
      },
    });
  };

  const verSegundo = (s: number) => {
    const v = video.current;
    if (!v) return setAviso({ texto: `Es un video de ejemplo: no se puede ver el segundo ${s}.` });
    v.currentTime = Math.min(s, v.duration || s);
    void v.play().catch(() => undefined);
  };

  const pedirSalida = () => {
    if (hayAlgo) salida.pedir('/videos');
    else router.push('/videos');
  };

  const campos = (
    <>
      <input
        ref={entrada}
        type="file"
        hidden
        accept="video/mp4,video/quicktime,.mp4,.mov"
        aria-label="Elegir archivo de video"
        onChange={(e) => {
          leerArchivo(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={entradaPortada}
        type="file"
        hidden
        accept="image/jpeg,image/png"
        aria-label="Subir imagen de portada"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setImagenElegida(URL.createObjectURL(f));
          e.target.value = '';
        }}
      />
    </>
  );

  const ayuda = () => setAsistente(true);
  const capas = (
    <>
      {asistente ? <PanelAsistente alCerrar={() => setAsistente(false)} /> : null}
      <Dialogo
        abierto={salida.destino !== null || dialogo === 'descartar'}
        alCerrar={() => (dialogo === 'descartar' ? setDialogo(null) : salida.quedarse())}
        titulo="¿Descartar este video?"
        className="rw-cta-centro"
        ancho={520}
        pie={
          <>
            <Boton variante="destructivo" onClick={() => (salida.destino ? salida.salir() : (quitarVideo(), setTexto(''), setDialogo(null)))}>
              Descartar
            </Boton>
            <Boton onClick={() => (dialogo === 'descartar' ? setDialogo(null) : salida.quedarse())}>Seguir editando</Boton>
          </>
        }
      >
        <p>Se pierden el video, el texto y la portada. El original sigue en tu galería.</p>
      </Dialogo>
      <Dialogo abierto={dialogo === 'reglas' && !esCelular} alCerrar={cerrar} titulo="Reglas de los videos" ancho={680} pie={<Boton onClick={cerrar}>Entendido</Boton>}>
        <ReglasCompletas nivel={3} />
      </Dialogo>
      <Dialogo abierto={dialogo === 'ajustes'} alCerrar={cerrar} titulo="Cómo activar la cámara" ancho={520} pie={<Boton onClick={cerrar}>Entendido</Boton>}>
        <ol className="rw-pasos-numero">
          <li>Toca el ícono que está a la izquierda de la dirección de esta página.</li>
          <li>Permite la cámara y el micrófono.</li>
          <li>Vuelve aquí y toca «Grabar con la cámara».</li>
        </ol>
      </Dialogo>
      <Dialogo abierto={dialogo === 'rifa'} alCerrar={cerrar} titulo="¿De qué rifa es el video?" ancho={520} pie={<Boton onClick={cerrar}>Listo</Boton>}>
        <div role="radiogroup" aria-label="Rifas en venta" className="rw-elige-rifa">
          {rifas.map((r) => (
            <label key={r.id} className="rw-renglon">
              <input type="radio" name="rifa-video" checked={r.id === rifaId} onChange={() => setRifaId(r.id)} />
              <MiniaturaPremio premio={r.premio} tono="pino" />
              <span className="rw-renglon__texto">
                <b>{r.titulo}</b>
                <small>{esCelular ? `Sorteo ${formatearFecha(r.fechaSorteo)} · ${formatearPesos(r.precio)}` : selloVideo(r)}</small>
              </span>
              {r.id === rifaId ? <Icono nombre="check" tamano={20} /> : null}
            </label>
          ))}
        </div>
        <p className="rw-nota rw-aire-12">Solo salen las rifas en venta. Cuando cierran las ventas, retiramos el video.</p>
      </Dialogo>
      <Dialogo
        abierto={dialogo === 'portada'}
        alCerrar={cerrar}
        titulo="Elige la portada"
        ancho={600}
        pie={
          <Boton
            onClick={() => {
              setPortada(portadaElegida);
              setImagen(imagenElegida);
              setDialogo(null);
            }}
          >
            Usar esta portada
          </Boton>
        }
      >
        <Cuadro archivo={archivo} segundo={segundoDe(portadaElegida)} imagen={imagenElegida} premio={rifa?.premio} className="is-portada" sinTiempo={esCelular} />
        {esCelular && !imagenElegida ? <p className="rw-portada__segundo">Segundo {mmss(segundoDe(portadaElegida))}</p> : null}
        <div role="radiogroup" aria-label="Cuadros del video" className="rw-cuadros">
          {Array.from({ length: CUADROS }, (_, i) => (
            <label key={i} className={!imagenElegida && i === portadaElegida ? 'is-elegido' : ''}>
              <input
                type="radio"
                name="portada-video"
                aria-label={`Segundo ${segundoDe(i)}`}
                checked={!imagenElegida && i === portadaElegida}
                onChange={() => {
                  setImagenElegida(null);
                  setPortadaElegida(i);
                }}
              />
              <Cuadro archivo={archivo} segundo={segundoDe(i)} imagen={null} premio={rifa?.premio} sinTiempo />
            </label>
          ))}
        </div>
        <button type="button" className="cl-enlace rw-aire-16" onClick={() => entradaPortada.current?.click()}>
          Subir una imagen
        </button>
      </Dialogo>
      <Dialogo
        abierto={dialogo === 'texto' && rifa !== null}
        alCerrar={cerrar}
        titulo="Así queda el texto"
        ancho={600}
        pie={
          <>
            <Boton variante="secundario" onClick={cerrar}>
              Dejarlo como está
            </Boton>
            <Boton onClick={usarFrase}>Usar este texto</Boton>
          </>
        }
      >
        <dl className="rw-antes-ahora">
          <dt>Ahora</dt>
          <dd>{texto.trim() || 'Sin texto'}</dd>
          <dt>Con la fecha y el precio</dt>
          <dd>{!rifa ? '' : esCelular ? <Agregado antes={texto.trim()} despues={agregarFrase(texto, fraseFechaYPrecio(rifa))} /> : agregarFrase(texto, fraseFechaYPrecio(rifa))}</dd>
        </dl>
      </Dialogo>
      {campos}
      {aviso ? <AvisoFlotante texto={aviso.texto} alCerrar={() => setAviso(null)} {...(aviso.deshacer ? { icono: 'check' as const, accion: { etiqueta: 'Deshacer', alPresionar: aviso.deshacer } } : {})} /> : null}
    </>
  );

  // ---- Las reglas completas, a pantalla entera
  if (esCelular && dialogo === 'reglas') {
    return (
      <MarcoEnfocado titulo="Reglas de los videos" alCerrar={cerrar} capas={campos}>
        <h1 className="rw-titulo-video">Reglas de los videos</h1>
        <ReglasCompletas />
        <BarraAccion
          etiqueta="Cerrar las reglas"
          accion={
            <Boton bloque onClick={cerrar}>
              Entendido
            </Boton>
          }
        />
      </MarcoEnfocado>
    );
  }

  // ---- Para qué es la cámara, antes de la pregunta del navegador
  if (camara === 'previa') {
    return (
      <MarcoEnfocado titulo="Nuevo video" alCerrar={() => setCamara('cerrada')} capas={campos}>
        <EstadoCentrado icono="camara" titulo="Vamos a usar tu cámara y tu micrófono" texto="Solo mientras grabas el video de tu rifa.">
          <ul className="rw-vn-puntos">
            {['Puedes repetir la toma', 'No se publica hasta que lo envíes'].map((t) => (
              <li key={t}>
                <Icono nombre="check" tamano={20} />
                {t}
              </li>
            ))}
          </ul>
          <div className="rw-estado__acciones">
            <Boton onClick={abrirCamara}>Continuar</Boton>
            <Boton variante="secundario" onClick={() => setCamara('cerrada')}>
              Ahora no
            </Boton>
          </div>
        </EstadoCentrado>
      </MarcoEnfocado>
    );
  }

  // ---- Enviado
  if (fase === 'enviado') {
    return (
      <MarcoEnfocado titulo="Nuevo video" alCerrar={() => router.push('/videos')} ayuda={ayuda} capas={asistente ? <PanelAsistente alCerrar={() => setAsistente(false)} /> : null} className="con-lado es-enviado">
        <div className="rw-enfocado__principal">
          <Bloque tono="menta" className="rw-video-enviado">
            <h1>Tu video está en revisión</h1>
            <p>{esCelular ? 'Casi siempre tarda unos minutos. Si algo no se entiende, lo mira una persona.' : 'El sistema lo revisa en minutos. Si algo no está claro, lo mira una persona hoy mismo.'}</p>
          </Bloque>
          {enviado ? (
            <div className="rw-filas rw-aire-12">
              <Datos
                filas={[
                  { concepto: 'Código', valor: enviado.video.id },
                  { concepto: 'Rifa', valor: rifas.find((r) => r.id === enviado.video.rifaId)?.titulo ?? enviado.video.rifaId },
                  { concepto: 'Enviado', valor: `${formatearFecha(enviado.video.enviado)} · ${enviado.hora}` },
                ]}
              />
            </div>
          ) : null}
          <Boton className="rw-aire-16" variante="secundario" bloque onClick={alOtro}>
            Subir otro video
          </Boton>
          {esCelular ? (
            <BarraAccion
              etiqueta="Ver mis videos"
              accion={
                <Boton bloque href="/videos" comoEnlace={Link}>
                  Ver mis videos
                </Boton>
              }
            />
          ) : (
            <Acciones>
              <Boton href="/videos" comoEnlace={Link}>
                Ver mis videos
              </Boton>
            </Acciones>
          )}
        </div>
        <aside className="rw-enfocado__lado">
          <h2 className="rw-h2">Lo que revisa el sistema</h2>
          <ul className="rw-filas">
            {(
              [
                ['autorizacion', 'Que sea el premio real de la rifa'],
                ['mensajes', 'Lo que dices, palabra por palabra'],
                ['perfil', 'Que no salgan menores'],
                ['ojo-tachado', 'Que no haya teléfonos ni enlaces'],
              ] as const
            ).map(([icono, t]) => (
              <li key={t} className="rw-renglon">
                <span className="cl-icono-caja">
                  <Icono nombre={icono} tamano={20} />
                </span>
                <span className="rw-renglon__texto">
                  <b>{t}</b>
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </MarcoEnfocado>
    );
  }

  // ---- Sin rifas en venta
  if (rifas.length === 0) {
    return (
      <MarcoEnfocado titulo="Nuevo video" alCerrar={() => router.push('/videos')} ayuda={ayuda} capas={asistente ? <PanelAsistente alCerrar={() => setAsistente(false)} /> : null}>
        <EstadoCentrado
          icono="video"
          titulo="Primero publica una rifa"
          texto="Cada video va con una rifa en venta. Cuando tengas una, lo subes aquí."
          acciones={
            <>
              <Boton href="/crear" comoEnlace={Link}>
                Crear una rifa
              </Boton>
              <Boton variante="secundario" href="/videos" comoEnlace={Link}>
                Ver mis videos
              </Boton>
            </>
          }
        />
      </MarcoEnfocado>
    );
  }

  // ---- Grabar
  if (camara === 'abierta') {
    return (
      <MarcoEnfocado titulo="Grabar" alCerrar={() => setCamara('cerrada')} capas={capas} className="es-camara">
        <CamaraVideo
          rifa={rifa}
          escena={escena}
          alCerrar={() => {
            setCamara('cerrada');
            setEscena(undefined);
          }}
          alGaleria={elegirArchivo}
          alNegar={() => setCamara('negada')}
          alUsar={(t: Toma) => usarVideo({ nombre: t.tipo.includes('mp4') ? 'grabacion.mp4' : 'grabacion.webm', bytes: t.bytes, segundos: t.segundos, ancho: t.ancho, alto: t.alto, url: t.url })}
        />
      </MarcoEnfocado>
    );
  }

  // ---- Elegir
  if (!archivo) {
    return (
      <MarcoEnfocado titulo="Nuevo video" alCerrar={pedirSalida} ayuda={ayuda} capas={capas} className="con-lado es-reglas">
        <div className="rw-enfocado__principal">
          <h1 className="rw-titulo-video">Nuevo video</h1>
          {camara === 'negada' ? (
            <section className="rw-hoja-video rw-aviso-video" role="alert">
              <div className="rw-renglon">
                <span className="cl-icono-caja">
                  <Icono nombre="camara" tamano={20} />
                </span>
                <span className="rw-renglon__texto">
                  <b>Clover no puede usar tu cámara</b>
                  <small>Actívala en los permisos del navegador o elige un video que ya tengas.</small>
                </span>
              </div>
              <div className="rw-mitades">
                <Boton onClick={() => setDialogo('ajustes')}>Ajustes</Boton>
                <Boton variante="secundario" onClick={elegirArchivo}>
                  Galería
                </Boton>
              </div>
            </section>
          ) : error ? (
            <section className="rw-hoja-video rw-aviso-video is-error" role="alert">
              <div className="rw-renglon">
                <span className="cl-icono-caja">
                  <Icono nombre="alerta" tamano={20} />
                </span>
                <span className="rw-renglon__texto">
                  <b>{error.titulo}</b>
                  <small>{error.texto}</small>
                </span>
              </div>
              <div className="rw-mitades">
                <Boton onClick={elegirArchivo}>Elegir otro</Boton>
                <Boton variante="secundario" onClick={() => void grabar()}>
                  Grabar
                </Boton>
              </div>
            </section>
          ) : null}
          <section
            className={`rw-soltar${soltando ? ' is-encima' : ''}${error || camara === 'negada' ? ' is-segunda' : ''}`}
            aria-label="Traer el video"
            onDragOver={(e) => {
              e.preventDefault();
              setSoltando(true);
            }}
            onDragLeave={() => setSoltando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setSoltando(false);
              leerArchivo(e.dataTransfer.files[0]);
            }}
          >
            <span className="cl-icono-caja">
              <Icono nombre="video" />
            </span>
            <div className="rw-soltar__texto">
              <h2>
                <span className="rw-solo-escritorio">{soltando ? 'Suéltalo aquí' : 'Arrastra tu video aquí'}</span>
                <span className="rw-solo-celular">Graba o elige un video</span>
              </h2>
              <p>{esCelular ? 'MP4 o MOV, hasta 200 MB. Lo revisamos antes de publicarlo.' : 'MP4 o MOV, vertical, hasta 200 MB'}</p>
            </div>
            <div className="rw-soltar__botones rw-solo-escritorio">
              <Boton onClick={elegirArchivo}>
                <span className="rw-desde-1024">Buscar en este computador</span>
                <span className="rw-hasta-1023">Buscar en esta tableta</span>
              </Boton>
              <Boton variante="secundario" onClick={() => void grabar()}>
                Grabar con la cámara
              </Boton>
            </div>
            <div className="rw-soltar__botones rw-solo-celular">
              <Boton icono="video" onClick={() => void grabar()}>
                Grabar
              </Boton>
              <Boton variante="secundario" icono="imagen" onClick={elegirArchivo}>
                Galería
              </Boton>
            </div>
          </section>
        </div>
        <aside className="rw-enfocado__lado">
          <ReglasCortas rifa={rifa ?? undefined} {...(esCelular || texto.trim() ? { alVerTodas: () => setDialogo('reglas') } : {})} />
        </aside>
      </MarcoEnfocado>
    );
  }

  // ---- Los premios que salen (combos)
  if (viendoPremios && premios && repo.origen === 'api') return <QueSaleEnElVideo premios={premios} enviando={enviando} capas={capas} alCerrar={() => setViendoPremios(false)} alEnviar={(ids) => void enviar(ids)} />;
  if (viendoPremios && premios)
    return (
      <PremiosDelVideo
        premios={premios}
        segundos={archivo.segundos}
        url={archivo.url}
        faltan={variante === 'premios-falta' ? premios.slice(-1).map((p) => p.id) : []}
        corregir={variante === 'premios-corregir'}
        enviando={enviando}
        capas={capas}
        alCerrar={() => setViendoPremios(false)}
        alGrabar={() => {
          setViendoPremios(false);
          quitarVideo();
          void grabar();
        }}
        alEnviar={() => void enviar()}
        alSinArchivo={() => setAviso({ texto: 'Es un video de ejemplo.' })}
      />
    );

  // ---- Con el video
  const subidos = Math.floor((archivo.bytes / MB) * (progreso / 100));
  const revision: Revision | null = conApi
    ? (suya?.revision ?? null) && {
        cumplen: suya?.revision?.cumplen ?? [],
        observaciones: (suya?.revision?.observaciones ?? []).map((o) => ({ id: o.codigo === 'fecha_y_precio' ? 'fecha' : o.codigo, titulo: o.titulo, texto: o.texto })),
      }
    : fase === 'revisado' && rifa
      ? revisar({ texto, rifa, vertical: archivo.alto >= archivo.ancho, audio })
      : null;
  const porMirar = suya?.revision?.porMirar ?? [];
  const pendientes = revision?.observaciones.length ?? 0;
  const sube = fase === 'subiendo' || fase === 'fallo';

  return (
    <MarcoEnfocado
      titulo="Nuevo video"
      alCerrar={pedirSalida}
      ayuda={ayuda}
      className="con-lado es-previa"
      capas={
        <>
          {capas}
          <Dialogo
            abierto={dialogo === 'confirmar' && pendientes > 0}
            alCerrar={cerrar}
            titulo={`¿Enviar con ${pendientes} ${pendientes === 1 ? 'cosa' : 'cosas'} por revisar?`}
            className="rw-cta-centro"
            ancho={520}
            pie={
              <>
                <Boton variante="secundario" onClick={seguir}>
                  Enviar así
                </Boton>
                <Boton onClick={cerrar}>Corregir primero</Boton>
              </>
            }
          >
            <p>Es posible que el equipo de Clover lo devuelva.</p>
          </Dialogo>
        </>
      }
    >
      <div className="rw-enfocado__principal">
        <h1 className="rw-titulo-video is-antes">Nuevo video</h1>
        <div className="rw-filas is-antes">
          <div className="rw-renglon">
            <span className="cl-icono-caja">
              <Icono nombre="info" tamano={20} />
            </span>
            <span className="rw-renglon__texto">
              <b>Reglas del video</b>
              <small>Vertical, premio real, adultos, sin contactos</small>
            </span>
            <button type="button" className="cl-enlace" aria-label="Ver las reglas del video" onClick={() => setDialogo('reglas')}>
              Ver
            </button>
          </div>
        </div>
        <section className="is-antes" aria-label="Rifa">
          <h2 className="rw-h2 rw-aire-24">Rifa</h2>
          {rifa ? (
            <div className="rw-filas">
              <button type="button" className="rw-renglon rw-rifa-elegida" aria-haspopup="dialog" onClick={() => setDialogo('rifa')}>
                <MiniaturaPremio premio={rifa.premio} tono="pino" />
                <span className="rw-renglon__texto">
                  <b>{rifa.titulo}</b>
                  <small>
                    Sorteo {formatearFecha(rifa.fechaSorteo)} · {formatearPesos(rifa.precio)}
                  </small>
                  <small className="rw-sello-rifa">
                    <InsigniaVerificado tamano={16} decorativo />
                    {selloVideo(rifa)}
                  </small>
                </span>
                <Icono nombre="abajo" tamano={20} />
              </button>
            </div>
          ) : null}
        </section>
        {fase === 'fallo' ? (
          <section className="rw-hoja-video rw-aviso-video is-error is-antes is-corte" role="alert">
            <div className="rw-renglon">
              <span className="cl-icono-caja">
                <Icono nombre="alerta" tamano={20} />
              </span>
              <span className="rw-renglon__texto">
                <b>Se cortó la subida</b>
                <small>Guardamos lo que ya subió, {progreso} %. Sigue desde ahí.</small>
              </span>
            </div>
            <div className="rw-mitades">
              <Boton onClick={() => setFase('subiendo')}>Seguir</Boton>
              <Boton variante="secundario" onClick={quitarVideo}>
                Otro video
              </Boton>
            </div>
          </section>
        ) : null}
        <div className="rw-aire-20">
          <Campo etiqueta="Texto" ayuda={errorTexto ? undefined : `${texto.length} de ${MAX_TEXTO_VIDEO}`} {...(errorTexto ? { error: errorTexto } : {})}>
            <AreaTexto valor={texto} alCambiar={setTexto} filas={3} placeholder={esCelular ? 'Qué rifas, cuándo es el sorteo y cuánto vale el boleto' : 'Cuenta qué rifas, cuándo es el sorteo y cuánto vale el boleto.'} />
          </Campo>
        </div>
        {delCombo.length ? (
          <section aria-label="Qué sale en tu video">
            <h2 className="rw-h2">¿Qué sale en tu video?</h2>
            <div className="rw-filas rw-vn-salen">
              {delCombo.map((p) => (
                <Casilla key={p.id} marcada={salen.includes(p.id)} alCambiar={(si) => setSalen((xs) => (si ? [...xs, p.id] : xs.filter((x) => x !== p.id)))}>
                  {p.nombre}
                </Casilla>
              ))}
              <Casilla marcada={otraCosa} alCambiar={setOtraCosa}>
                Otra cosa de la rifa
              </Casilla>
            </div>
            <p className="rw-nota">Así se lo mostramos a quien le gusta cada premio. Lo confirma quien revisa tu video.</p>
          </section>
        ) : null}
        <section aria-label="Portada" className="rw-aire-24">
          <div className="rw-cabeza-seccion">
            <h2 className="rw-h2">Portada</h2>
            <button
              type="button"
              className="cl-enlace"
              aria-label="Cambiar la portada"
              onClick={() => {
                setPortadaElegida(portada);
                setImagenElegida(imagen);
                setDialogo('portada');
              }}
            >
              Cambiar
            </button>
          </div>
          <div className="rw-portada">
            <Cuadro archivo={archivo} segundo={segundoDe(portada)} imagen={imagen} premio={rifa?.premio} />
            <p className="rw-nota">Es la imagen que se ve antes de reproducir.</p>
          </div>
        </section>
        {suya?.falla ? (
          <p className="rw-nota rw-aire-24" role="status">
            {suya.falla}
          </p>
        ) : null}
        {revisandoAhora || revision ? (
          <section className="rw-aire-24" aria-label="Revisión previa" aria-live="polite">
            <Bloque tono="menta" className="rw-asistente-video">
              <p className="rw-asistente-video__firma">
                <span>
                  <Logo variante="simbolo_negativo_sinfondo" alto={esCelular ? 21 : 16} alt="" />
                </span>
                Asistente · Inteligencia artificial
              </p>
              <h2>{!revision ? 'Mirando tu video…' : pendientes ? `${pendientes} ${pendientes === 1 ? 'cosa' : 'cosas'} por revisar` : 'Todo se ve bien'}</h2>
              <p>{!revision ? 'Tarda unos segundos. Puedes ir escribiendo el texto.' : pendientes ? `${revision.cumplen.length} cumplen` : `${revision.cumplen.length} de ${revision.cumplen.length} cumplen`}</p>
              {revision ? null : (
                <span className="rw-mirando" aria-hidden="true">
                  <i />
                </span>
              )}
            </Bloque>
            {revision ? (
              <>
                {revision.observaciones.map((o) => (
                  <div key={o.id} className="rw-hoja-video rw-observacion">
                    <Icono nombre="alerta" tamano={20} />
                    <div>
                      <h3>{o.titulo}</h3>
                      <p>{o.texto}</p>
                      {o.id === 'fecha' ? (
                        <Boton compacto variante="secundario" onClick={() => setDialogo('texto')}>
                          Agregar al texto
                        </Boton>
                      ) : o.segundo !== undefined ? (
                        <Boton compacto variante="secundario" onClick={() => verSegundo(o.segundo ?? 0)}>
                          Ver el segundo {o.segundo}
                        </Boton>
                      ) : null}
                    </div>
                  </div>
                ))}
                <div className="rw-filas rw-cumplen">
                  <button type="button" className="rw-renglon" aria-expanded={verCumplen} aria-controls="r20-cumplen" onClick={() => setVerCumplen((x) => !x)}>
                    <span className="rw-renglon__texto">
                      <b>{revision.cumplen.length} cosas cumplen</b>
                    </span>
                    <Icono nombre={verCumplen ? 'arriba' : 'abajo'} tamano={20} />
                  </button>
                  {verCumplen ? (
                    <ul id="r20-cumplen">
                      {revision.cumplen.map((c) => (
                        <li key={c}>
                          <Icono nombre="check" tamano={20} />
                          {c}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                {porMirar.length ? <p className="rw-nota rw-aire-8">Esto lo mira una persona: {porMirar.map((t) => t.charAt(0).toLowerCase() + t.slice(1)).join('; ')}.</p> : null}
                <p className="rw-nota rw-aire-8">{suya?.revision?.pie ?? 'Esta revisión es una ayuda y puede equivocarse. Si algo no está claro, lo mira una persona.'}</p>
              </>
            ) : null}
          </section>
        ) : null}
        {esCelular ? (
          <BarraAccion
            etiqueta="Enviar el video"
            accion={
              <Boton bloque variante="compra" cargando={enviando} deshabilitado={!sePuedeEnviar} aria-describedby={nota ? 'r20-nota' : undefined} onClick={() => (pendientes ? setDialogo('confirmar') : seguir())}>
                Enviar a revisión
              </Boton>
            }
          >
            {enviando && conApi ? (
              <p className="rw-m-accion-nota" role="status">
                Subiendo el video ({megas(archivo.bytes)}). No cierres esta página.
              </p>
            ) : nota ? (
              <p id="r20-nota" className="rw-m-accion-nota">
                {nota.replace(/\.$/, '')}
              </p>
            ) : null}
          </BarraAccion>
        ) : (
          <Acciones className="rw-enviar-video">
            <Boton variante="compra" cargando={enviando} deshabilitado={!sePuedeEnviar} aria-describedby={nota ? 'r20-nota' : undefined} onClick={() => (pendientes ? setDialogo('confirmar') : seguir())}>
              {premios ? 'Seguir' : 'Enviar a revisión'}
            </Boton>
            {enviando && conApi ? (
              <p className="rw-nota" role="status">
                Subiendo el video ({megas(archivo.bytes)}). No cierres esta página.
              </p>
            ) : null}
            {nota ? (
              <p id="r20-nota" className="rw-nota">
                {nota}
              </p>
            ) : null}
          </Acciones>
        )}
      </div>

      <aside className="rw-enfocado__lado rw-previa" aria-label="Así se verá">
        <Reproductor
          key={archivo.url ?? 'ejemplo'}
          titulo={archivo.nombre}
          premio={rifa?.premio ?? { categoria: 'motos' }}
          rifa={rifa ?? undefined}
          url={archivo.url}
          alMontar={(v) => {
            video.current = v;
          }}
          apagado={sube}
          {...(sube ? {} : { duracion: mmss(archivo.segundos) })}
          alSinArchivo={() => setAviso({ texto: 'Es un video de ejemplo.' })}
          {...(fase === 'subiendo'
            ? {
                encima: (
                  <div className="rw-subiendo">
                    <b role="status">{progreso} %</b>
                    <Barrita valor={progreso} etiqueta="Subida del video" />
                    <span>
                      {subidos} de {megas(archivo.bytes)}
                    </span>
                  </div>
                ),
              }
            : fase === 'fallo'
              ? { encima: <span /> }
              : {})}
        />
        {fase === 'subiendo' ? (
          <button type="button" className="cl-enlace" onClick={quitarVideo}>
            Cancelar
          </button>
        ) : fase === 'fallo' ? null : (
          <p className="rw-nota">
            {Math.round(archivo.segundos)} s · {megas(archivo.bytes)}{' '}
            <button type="button" className="cl-enlace" onClick={quitarVideo}>
              Cambiar video
            </button>
          </p>
        )}
      </aside>
    </MarcoEnfocado>
  );
}

/** Si el navegador ya dejó usar la cámara y el micrófono. Cuando no se sabe, se cuenta primero para qué es. */
async function camaraPermitida(): Promise<boolean> {
  try {
    const si = await Promise.all(['camera', 'microphone'].map((name) => navigator.permissions.query({ name: name as PermissionName })));
    return si.every((p) => p.state === 'granted');
  } catch {
    return false;
  }
}

/** El texto completo, con lo que se agrega en verde. */
function Agregado({ antes, despues }: { antes: string; despues: string }) {
  if (!antes || !despues.startsWith(antes)) return <>{despues}</>;
  return (
    <>
      {antes}
      <ins>{despues.slice(antes.length)}</ins>
    </>
  );
}

/** Un cuadro del video, para la portada. */
function Cuadro({ archivo, segundo, imagen, premio, sinTiempo, className = '' }: { archivo: ArchivoVideo | null; segundo: number; imagen: string | null; premio?: PremioConFoto | undefined; sinTiempo?: boolean; className?: string }) {
  return (
    <span className={`rw-cuadro is-cuadro${className ? ` ${className}` : ''}`}>
      {imagen ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imagen} alt="Portada elegida" />
      ) : archivo?.url ? (
        <video src={`${archivo.url}#t=${segundo}`} muted playsInline preload="metadata" aria-hidden="true" />
      ) : (
        <MiniaturaPremio premio={premio} tono="pino" />
      )}
      {sinTiempo || imagen ? null : <span className="rw-cuadro__tiempo" data-duracion>{mmss(segundo)}</span>}
    </span>
  );
}
