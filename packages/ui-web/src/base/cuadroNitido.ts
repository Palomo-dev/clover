/** Cuánto detalle fino hay en un cuadro: el que salió movido queda más bajo. Se mira en pequeño, para que no demore. */
function nitidez(fuente: HTMLCanvasElement): number {
  const ancho = 240;
  const alto = Math.max(3, Math.round((ancho * fuente.height) / fuente.width));
  const chico = document.createElement("canvas");
  chico.width = ancho;
  chico.height = alto;
  const c = chico.getContext("2d");
  if (!c) return 0;
  c.drawImage(fuente, 0, 0, ancho, alto);
  const { data } = c.getImageData(0, 0, ancho, alto);
  const g = (x: number, y: number) => data[(y * ancho + x) * 4 + 1] ?? 0;
  let suma = 0;
  for (let y = 1; y < alto - 1; y += 1)
    for (let x = 1; x < ancho - 1; x += 1) suma += (4 * g(x, y) - g(x - 1, y) - g(x + 1, y) - g(x, y - 1) - g(x, y + 1)) ** 2;
  return suma;
}

/** Toma tres cuadros seguidos de la cámara, sin espejo, y devuelve el más nítido como JPEG. `null` si no hay imagen. */
export async function cuadroNitido(video: () => HTMLVideoElement | null, veces = 3): Promise<string | null> {
  let mejor: HTMLCanvasElement | null = null;
  let nota = -1;
  for (let i = 0; i < veces; i += 1) {
    if (i) await new Promise((listo) => setTimeout(listo, 100));
    const v = video();
    // Si otra app se quedó con la cámara, el video sigue mostrando el último cuadro: ese no sirve.
    if (!v?.videoWidth || (v.srcObject as MediaStream | null)?.getVideoTracks?.()[0]?.readyState === "ended") continue;
    const lienzo = document.createElement("canvas");
    lienzo.width = v.videoWidth;
    lienzo.height = v.videoHeight;
    lienzo.getContext("2d")?.drawImage(v, 0, 0);
    const n = nitidez(lienzo);
    if (n > nota) [mejor, nota] = [lienzo, n];
  }
  return mejor?.toDataURL("image/jpeg", 0.9) ?? null;
}
