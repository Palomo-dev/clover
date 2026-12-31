/**
 * R14 · Las piezas en imagen (PNG): la historia, la publicación y el código QR. Se dibujan en el navegador con los datos
 * de la rifa, los colores del tema y los dibujos que ya están en la vista previa.
 */
export interface DatosImagen {
  titulo: string;
  precio: string;
  lineas: readonly string[];
  nivel: string;
  legal: string;
  /** La foto del premio, si tiene: llena la mitad de arriba. */
  foto?: string | null;
}

export const MEDIDAS = { historia: [1080, 1920], publicacion: [1080, 1350] } as const;

const tema = (nombre: string) => getComputedStyle(document.querySelector('.cl-app') ?? document.documentElement).getPropertyValue(nombre).trim();

/** Convierte un <svg> de la página en imagen, con sus colores ya resueltos. */
async function imagenDe(svg: SVGSVGElement, lado: number): Promise<HTMLImageElement> {
  const copia = svg.cloneNode(true) as SVGSVGElement;
  const originales = svg.querySelectorAll('*');
  copia.querySelectorAll('*').forEach((nodo, i) => {
    const estilo = getComputedStyle(originales[i] as Element);
    nodo.setAttribute('fill', estilo.fill);
    if (estilo.stroke !== 'none') nodo.setAttribute('stroke', estilo.stroke);
  });
  copia.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copia.setAttribute('width', String(lado));
  copia.setAttribute('height', String(lado));
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copia))}`;
  await img.decode();
  return img;
}

function lienzo(ancho: number, alto: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  const x = c.getContext('2d');
  if (!x) throw new Error('Sin lienzo');
  return [c, x];
}

function png(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((bien, mal) => c.toBlob((b) => (b ? bien(b) : mal(new Error('Sin imagen'))), 'image/png'));
}

/** Dibuja la foto llenando la caja, recortada por el centro. */
async function cubrir(x: CanvasRenderingContext2D, url: string, ancho: number, alto: number) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const escala = Math.max(ancho / img.naturalWidth, alto / img.naturalHeight);
  const w = ancho / escala;
  const h = alto / escala;
  x.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, 0, 0, ancho, alto);
}

/** Escribe un texto partido en renglones y devuelve dónde terminó. */
function escribir(x: CanvasRenderingContext2D, texto: string, izquierda: number, arriba: number, ancho: number, interlinea: number): number {
  let y = arriba;
  let linea = '';
  for (const palabra of texto.split(' ')) {
    const prueba = linea ? `${linea} ${palabra}` : palabra;
    if (linea && x.measureText(prueba).width > ancho) {
      x.fillText(linea, izquierda, y);
      y += interlinea;
      linea = palabra;
    } else linea = prueba;
  }
  x.fillText(linea, izquierda, y);
  return y + interlinea;
}

export async function imagenPieza(tipo: 'historia' | 'publicacion', d: DatosImagen, vista: HTMLElement): Promise<Blob> {
  await document.fonts.ready;
  const [ancho, alto] = MEDIDAS[tipo];
  const [c, x] = lienzo(ancho, alto);
  const marca = tema('--cl-familia-marca') || 'sans-serif';
  const cuerpo = tema('--cl-familia-texto') || 'sans-serif';
  const foto = Math.round(alto / 2);
  x.fillStyle = tema('--cl-protagonista');
  x.fillRect(0, 0, ancho, alto);
  x.fillStyle = tema('--cl-energia');
  x.fillRect(0, 0, ancho, foto);
  if (d.foto) await cubrir(x, d.foto, ancho, foto);
  const dibujo = d.foto ? null : vista.querySelector<SVGSVGElement>('.cl-foto__caja svg');
  if (dibujo) {
    const caja = 420;
    x.fillStyle = tema('--cl-lienzo');
    x.beginPath();
    x.roundRect((ancho - caja) / 2, (foto - caja) / 2, caja, caja, [120, 0, 120, 120]);
    x.fill();
    const lado = 260;
    x.drawImage(await imagenDe(dibujo, lado), (ancho - lado) / 2, (foto - lado) / 2, lado, lado);
  }
  const margen = 70;
  const util = ancho - margen * 2;
  x.fillStyle = tema('--cl-sobre-protagonista');
  x.textBaseline = 'top';
  x.font = `800 100px ${marca}`;
  let y = escribir(x, d.titulo, margen, foto + 64, util, 108);
  x.font = `800 76px ${marca}`;
  y = escribir(x, d.precio, margen, y + 16, util, 92);
  x.font = `600 46px ${cuerpo}`;
  for (const l of d.lineas) y = escribir(x, l, margen, y + 4, util, 58);
  x.font = `600 38px ${cuerpo}`;
  x.fillText(d.legal, margen, alto - margen - 38, util);
  x.font = `700 46px ${cuerpo}`;
  x.fillText(d.nivel, margen, alto - margen - 108, util);
  return png(c);
}

export async function imagenQr(vista: HTMLElement): Promise<Blob> {
  const qr = vista.querySelector<SVGSVGElement>('.cl-boleto__qr');
  if (!qr) throw new Error('Sin código');
  const lado = 1080;
  const [c, x] = lienzo(lado, lado);
  x.imageSmoothingEnabled = false;
  x.drawImage(await imagenDe(qr, lado), 0, 0, lado, lado);
  return png(c);
}
