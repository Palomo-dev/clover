/**
 * El video en vivo, del sorteo o de un rifador. Safari lo reproduce solo; los demás navegadores necesitan `hls.js`, que se baja apenas
 * hace falta. Empieza en silencio porque el navegador no deja sonar un video que nadie tocó. Si se corta o se congela, pasa
 * solo al otro camino cuando la transmisión llega por dos; si no, abre el mismo otra vez. Mientras se vea bien, no se toca.
 */
import { useEffect, useRef, useState } from 'react';
import { caminoDeCambio, caminoParaAbrir, caminoQueSigue, esperaReintento, leTocaAvisar, PRESENCIA_MS, REPARTO_CAMBIO_MS, sesionDeEsteAparato, VigiaVideo, type ReproductorSorteo } from '@clover/datos-compradores';
import { obtenerRepositorio } from '@/datos/proveedor';

/**
 * En vivo: arranca en una calidad media y la cambia sola según la red, nunca baja más calidad de la que cabe en la pantalla y
 * guarda poco, para no gastar datos de más. Si se atrasa, se pone al día yendo hasta un 10 % más rápido, sin saltos.
 */
const EN_VIVO = { capLevelToPlayerSize: true, abrEwmaDefaultEstimate: 1_500_000, liveSyncDurationCount: 3, liveMaxLatencyDurationCount: 10, maxLiveSyncPlaybackRate: 1.1, maxBufferLength: 20, maxMaxBufferLength: 30, backBufferLength: 10 };
/**
 * El camino propio manda pedazos parejos de un segundo: se puede ver a 3,5 segundos de lo último. `hls.js` suma un pedazo de
 * atraso con cada tropiezo y no lo devuelve nunca: aquí no, que bastaba el del arranque para quedarse de dos a tres segundos atrás.
 */
const PROPIO = { liveSyncDurationCount: 3.5, liveSyncOnStallIncrease: 0 };
/** Si se atrasa más de esto, salta a lo que está pasando. */
const ATRASO_S = 20;
/** En el propio, antes: con pedazos de un segundo, `hls.js` ya no acelera a quien va a más de 8 segundos y se quedaría atrás. */
const ATRASO_PROPIO_S = 10;

const dispositivo = (): ReproductorSorteo['dispositivo'] => {
  const a = navigator.userAgent;
  return /iPhone|iPad/.test(a) ? 'iphone' : /Android/.test(a) ? 'android' : 'computador';
};

const enElSorteo = (rifaId: string, sesion: string): Promise<void> =>
  obtenerRepositorio().presenciaSorteo(rifaId, { sesion, destino: 'pagina', dispositivo: dispositivo() });

/**
 * Mientras el video está a la vista, avisa que hay alguien mirando. `avisa` no debe cambiar en cada dibujo.
 * `unoDe`: con mucha gente solo avisa 1 de cada tantos, y de ahí se sabe cuántos son.
 */
export function usePresencia(rifaId: string, activo: boolean, avisa: (rifaId: string, sesion: string) => Promise<void> = enElSorteo, unoDe = 1) {
  const [sesion] = useState(sesionDeEsteAparato);
  const muestra = useRef(unoDe);
  useEffect(() => {
    muestra.current = unoDe;
  });
  useEffect(() => {
    if (!activo) return;
    const avisar = () => {
      if (document.visibilityState === 'visible' && leTocaAvisar(sesion, muestra.current)) void avisa(rifaId, sesion).catch(() => undefined);
    };
    avisar();
    const reloj = setInterval(avisar, PRESENCIA_MS);
    return () => clearInterval(reloj);
  }, [rifaId, activo, sesion, avisa]);
}

export function VideoEnVivo({
  fuente,
  respaldo,
  propio,
  sinSenal,
  silencio,
  alCambiar,
  etiqueta = 'Video del sorteo en vivo',
  className = 'cw-video__senal',
  controles,
  alMedir,
}: {
  fuente: string;
  /** La misma transmisión por otro camino. */
  respaldo?: string;
  /** Cuál de los dos sale del servidor de Clover. */
  propio?: string;
  /** A cuáles no les llega video, según el servidor. */
  sinSenal?: string[];
  silencio: boolean;
  alCambiar: (seVe: boolean) => void;
  etiqueta?: string;
  className?: string;
  /** Los del navegador, para una grabación. */
  controles?: boolean;
  /** Si la imagen es más alta que ancha; se avisa otra vez si quien transmite gira el teléfono. */
  alMedir?: (vertical: boolean) => void;
}) {
  const grabacion = controles === true;
  const video = useRef<HTMLVideoElement>(null);
  const [intento, setIntento] = useState(0);
  const fallas = useRef(0);
  const [camino, setCamino] = useState(() => caminoParaAbrir({ fuente, respaldo, sinSenal }));
  const senal = caminoQueSigue(camino, { fuente, respaldo, sinSenal });
  if (senal !== camino) setCamino(senal);
  // Lo que dice el servidor puede cambiar mientras se ve: se consulta al fallar, no rearma el reproductor.
  const caminos = useRef({ fuente, respaldo, sinSenal, propio });
  useEffect(() => {
    caminos.current = { fuente, respaldo, sinSenal, propio };
  });

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let vigente = true;
    let soltar = () => {};
    let espera: ReturnType<typeof setTimeout> | undefined;
    const fallo = () => {
      if (!vigente || espera) return;
      const van = fallas.current++;
      alCambiar(false);
      // Con dos caminos, las dos primeras fallas seguidas prueban el otro de una vez; si ninguno sirve, se espacia.
      const otro = () => caminoDeCambio(senal, caminos.current);
      espera = setTimeout(
        () => {
          setCamino(otro());
          setIntento((n) => n + 1);
        },
        otro() !== senal && van < 2 ? Math.random() * REPARTO_CAMBIO_MS : esperaReintento(van),
      );
    };
    const vigia = new VigiaVideo();
    let guardado = false; // el reproductor del teléfono no dice qué pedazos van: se mira hasta dónde hay guardado
    const ronda = grabacion
      ? undefined
      : setInterval(() => {
          if (el.paused || document.visibilityState !== 'visible') return vigia.descansa();
          vigia.va(el.currentTime);
          if (guardado && el.buffered.length) vigia.llega(el.buffered.end(el.buffered.length - 1));
          if (vigia.quieto) fallo();
          else if (vigia.sano) fallas.current = 0;
        }, 1_000);
    const arrancar = () => void el.play()?.catch(() => undefined);
    const nativo = () => {
      guardado = true;
      el.src = senal;
      el.addEventListener('error', fallo);
      soltar = () => {
        el.removeEventListener('error', fallo);
        el.removeAttribute('src');
        el.load();
      };
      arrancar();
    };
    void import('hls.js').then(({ default: Hls }) => {
      if (!vigente) return;
      if (!Hls.isSupported()) return nativo();
      const esPropio = senal === caminos.current.propio;
      const hls = new Hls(grabacion ? { capLevelToPlayerSize: true } : { ...EN_VIVO, ...(esPropio ? PROPIO : {}) });
      if (!grabacion)
        hls.on(Hls.Events.LEVEL_LOADED, (_, { details }) => {
          vigia.llega(details.endSN, details.targetduration);
          hls.config.liveMaxLatencyDurationCount = Math.max(5, Math.round((esPropio ? ATRASO_PROPIO_S : ATRASO_S) / details.targetduration));
          // `hls.js` cuenta en pedazos. Si los manda de dos segundos, dos pedazos.
          if (esPropio) hls.config.liveSyncDurationCount = Math.max(2, PROPIO.liveSyncDurationCount / details.targetduration);
        });
      hls.on(Hls.Events.MANIFEST_PARSED, arrancar);
      hls.on(Hls.Events.ERROR, (_, datos) => {
        if (datos.fatal) fallo();
      });
      hls.loadSource(senal);
      hls.attachMedia(el);
      soltar = () => hls.destroy();
    }, fallo);
    return () => {
      vigente = false;
      clearTimeout(espera);
      clearInterval(ronda);
      soltar();
      alCambiar(false);
    };
  }, [senal, intento, alCambiar, grabacion]);

  const medir = () => {
    const el = video.current;
    if (el?.videoWidth) alMedir?.(el.videoHeight > el.videoWidth);
  };
  return (
    <video
      ref={video}
      className={className}
      playsInline
      autoPlay
      muted={silencio}
      controls={controles}
      aria-label={etiqueta}
      onPlaying={() => {
        if (grabacion) fallas.current = 0;
        alCambiar(true);
      }}
      onLoadedMetadata={medir}
      onResize={medir}
    />
  );
}
