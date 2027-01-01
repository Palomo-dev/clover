import { useEffect, useState } from "react";
import { ANCHO_MIRADA, cedulaEncuadrada, recorteDelMarco } from "@clover/tokens/cedula";

/** ¿La cédula está bien puesta en el marco que se ve sobre el video? El video llena su caja y recorta lo que sobra. */
export function miraCedula(video: HTMLVideoElement, marco: Element, lienzo: HTMLCanvasElement): boolean {
  const [v, m] = [video.getBoundingClientRect(), marco.getBoundingClientRect()];
  if (!video.videoWidth || !v.width || !m.width) return false;
  const { recorte, marco: dentro } = recorteDelMarco({ width: video.videoWidth, height: video.videoHeight }, { ancho: v.width, alto: v.height }, { x: m.left - v.left, y: m.top - v.top, ancho: m.width, alto: m.height });
  if (recorte.width < 50 || recorte.height < 50) return false;
  const k = ANCHO_MIRADA / recorte.width;
  lienzo.width = ANCHO_MIRADA;
  lienzo.height = Math.round(recorte.height * k);
  const c = lienzo.getContext("2d", { willReadFrequently: true });
  if (!c) return false;
  c.drawImage(video, recorte.originX, recorte.originY, recorte.width, recorte.height, 0, 0, lienzo.width, lienzo.height);
  return cedulaEncuadrada(c.getImageData(0, 0, lienzo.width, lienzo.height), { x: dentro.x * k, y: dentro.y * k, ancho: dentro.ancho * k });
}

/**
 * Avisa cuando la cédula ya está bien puesta en el marco, como en las apps. Mira dos veces por segundo dentro del
 * navegador: esas miradas no se guardan ni se mandan. Si algo falla, no avisa y la foto se toma como siempre.
 */
export function useEncuadre(activo: boolean, video: () => HTMLVideoElement | null, marco: () => Element | null): boolean {
  const [encuadrada, setEncuadrada] = useState(false);
  useEffect(() => {
    if (!activo) return;
    const lienzo = document.createElement("canvas");
    const reloj = setInterval(() => {
      const [v, m] = [video(), marco()];
      try {
        setEncuadrada(Boolean(v && m && miraCedula(v, m, lienzo)));
      } catch {
        setEncuadrada(false);
        clearInterval(reloj);
      }
    }, 450);
    return () => {
      clearInterval(reloj);
      setEncuadrada(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo se leen al mirar
  }, [activo]);
  return encuadrada;
}
