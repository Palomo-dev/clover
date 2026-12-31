/**
 * El video en vivo, del sorteo o de un rifador. Safari lo reproduce solo; los demás navegadores necesitan `hls.js`, que se baja apenas
 * hace falta. Empieza en silencio porque el navegador no deja sonar un video que nadie tocó. Si se corta, reintenta.
 */
import { useEffect, useRef, useState } from 'react';
import { PRESENCIA_MS, sesionReproductor, type ReproductorSorteo } from '@clover/datos-compradores';
import { obtenerRepositorio } from '@/datos/proveedor';

const REINTENTO_MS = 4_000;

const dispositivo = (): ReproductorSorteo['dispositivo'] => {
  const a = navigator.userAgent;
  return /iPhone|iPad/.test(a) ? 'iphone' : /Android/.test(a) ? 'android' : 'computador';
};

const enElSorteo = (rifaId: string, sesion: string): Promise<void> =>
  obtenerRepositorio().presenciaSorteo(rifaId, { sesion, destino: 'pagina', dispositivo: dispositivo() });

/** Mientras el video está a la vista, avisa que hay alguien mirando. `avisa` no debe cambiar en cada dibujo. */
export function usePresencia(rifaId: string, activo: boolean, avisa: (rifaId: string, sesion: string) => Promise<void> = enElSorteo) {
  const [sesion] = useState(sesionReproductor);
  useEffect(() => {
    if (!activo) return;
    const avisar = () => {
      if (document.visibilityState === 'visible') void avisa(rifaId, sesion).catch(() => undefined);
    };
    avisar();
    const reloj = setInterval(avisar, PRESENCIA_MS);
    return () => clearInterval(reloj);
  }, [rifaId, activo, sesion, avisa]);
}

export function VideoEnVivo({
  fuente,
  silencio,
  alCambiar,
  etiqueta = 'Video del sorteo en vivo',
  className = 'cw-video__senal',
  controles,
  alMedir,
}: {
  fuente: string;
  silencio: boolean;
  alCambiar: (seVe: boolean) => void;
  etiqueta?: string;
  className?: string;
  /** Los del navegador, para una grabación. */
  controles?: boolean;
  /** Si la imagen es más alta que ancha; se avisa otra vez si quien transmite gira el teléfono. */
  alMedir?: (vertical: boolean) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let vigente = true;
    let soltar = () => {};
    let espera: ReturnType<typeof setTimeout> | undefined;
    const fallo = () => {
      if (!vigente || espera) return;
      alCambiar(false);
      espera = setTimeout(() => setIntento((n) => n + 1), REINTENTO_MS);
    };
    const arrancar = () => void el.play()?.catch(() => undefined);
    const nativo = () => {
      el.src = fuente;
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
      const hls = new Hls();
      hls.on(Hls.Events.MANIFEST_PARSED, arrancar);
      hls.on(Hls.Events.ERROR, (_, datos) => {
        if (datos.fatal) fallo();
      });
      hls.loadSource(fuente);
      hls.attachMedia(el);
      soltar = () => hls.destroy();
    }, fallo);
    return () => {
      vigente = false;
      clearTimeout(espera);
      soltar();
      alCambiar(false);
    };
  }, [fuente, intento, alCambiar]);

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
      onPlaying={() => alCambiar(true)}
      onLoadedMetadata={medir}
      onResize={medir}
    />
  );
}
