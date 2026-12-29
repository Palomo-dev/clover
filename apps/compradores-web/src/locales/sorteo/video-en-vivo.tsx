/**
 * El video del sorteo en vivo. Safari lo reproduce solo; los demás navegadores necesitan `hls.js`, que se baja apenas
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

/** Mientras el video está a la vista, avisa que hay alguien mirando. */
export function usePresencia(rifaId: string, activo: boolean) {
  const [sesion] = useState(sesionReproductor);
  useEffect(() => {
    if (!activo) return;
    const avisar = () => {
      if (document.visibilityState === 'visible') void obtenerRepositorio().presenciaSorteo(rifaId, { sesion, destino: 'pagina', dispositivo: dispositivo() }).catch(() => undefined);
    };
    avisar();
    const reloj = setInterval(avisar, PRESENCIA_MS);
    return () => clearInterval(reloj);
  }, [rifaId, activo, sesion]);
}

export function VideoEnVivo({ fuente, silencio, alCambiar }: { fuente: string; silencio: boolean; alCambiar: (seVe: boolean) => void }) {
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

  return <video ref={video} className="cw-video__senal" playsInline autoPlay muted={silencio} aria-label="Video del sorteo en vivo" onPlaying={() => alCambiar(true)} />;
}
