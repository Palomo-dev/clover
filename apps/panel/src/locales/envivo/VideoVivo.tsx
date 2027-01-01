"use client";
/**
 * El video de un en vivo o su grabación. Safari lo reproduce solo; los demás navegadores necesitan `hls.js`, que se
 * baja apenas hace falta. Empieza en silencio porque el navegador no deja sonar un video que nadie tocó. Si se corta,
 * reintenta. Mientras no se ve nada, queda a la vista lo que haya debajo: la foto del premio.
 */
import { useEffect, useRef, useState } from "react";

const REINTENTO_MS = 4_000;

export function VideoVivo({ fuente, etiqueta, silencio = true, grabacion = false }: { fuente: string; etiqueta: string; silencio?: boolean; /** Con controles y sin arrancar sola. */ grabacion?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [intento, setIntento] = useState(0);
  const [seVe, setSeVe] = useState(false);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let vigente = true;
    let soltar = () => {};
    let espera: ReturnType<typeof setTimeout> | undefined;
    const fallo = () => {
      if (!vigente || espera) return;
      setSeVe(false);
      espera = setTimeout(() => setIntento((n) => n + 1), REINTENTO_MS);
    };
    const arrancar = () => {
      if (!grabacion) void el.play()?.catch(() => undefined);
    };
    const nativo = () => {
      el.src = fuente;
      el.addEventListener("error", fallo);
      soltar = () => {
        el.removeEventListener("error", fallo);
        el.removeAttribute("src");
        el.load();
      };
      arrancar();
    };
    void import("hls.js").then(({ default: Hls }) => {
      if (!vigente) return;
      if (!Hls.isSupported()) return nativo();
      // Una tarjeta chica no necesita la mejor calidad: se pide la que cabe.
      const hls = new Hls({ capLevelToPlayerSize: true });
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
      setSeVe(false);
    };
  }, [fuente, intento, grabacion]);

  return (
    <video
      ref={video}
      className={`pn-vivo__senal${seVe || grabacion ? " is-visto" : ""}`}
      playsInline
      autoPlay={!grabacion}
      controls={grabacion}
      muted={silencio}
      aria-label={etiqueta}
      onPlaying={() => setSeVe(true)}
    />
  );
}
