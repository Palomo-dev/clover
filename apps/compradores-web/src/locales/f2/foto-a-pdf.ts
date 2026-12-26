/**
 * La declaración firmada llega al servidor en PDF, pero casi siempre se firma en papel y se le toma una foto.
 * Aquí la foto se vuelve una hoja carta en PDF, sin librerías: un PDF admite un JPEG tal cual (DCTDecode).
 */
const HOJA = { ancho: 612, alto: 792, margen: 24 };

/** Arma el PDF de una página con un JPEG ya comprimido. */
export function pdfConJpeg(jpeg: Uint8Array, ancho: number, alto: number): Blob {
  const texto = new TextEncoder();
  const escala = Math.min((HOJA.ancho - 2 * HOJA.margen) / ancho, (HOJA.alto - 2 * HOJA.margen) / alto);
  const [w, h] = [ancho * escala, alto * escala];
  const dibujo = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((HOJA.ancho - w) / 2).toFixed(2)} ${((HOJA.alto - h) / 2).toFixed(2)} cm /Foto Do Q`;
  const partes: Uint8Array[] = [];
  const inicios: number[] = [];
  let largo = 0;
  const poner = (x: string | Uint8Array) => {
    const b = typeof x === 'string' ? texto.encode(x) : x;
    partes.push(b);
    largo += b.length;
  };
  const objeto = (n: number, cuerpo: string, datos?: Uint8Array) => {
    inicios[n] = largo;
    poner(`${n} 0 obj\n${cuerpo}\n`);
    if (datos) {
      poner('stream\n');
      poner(datos);
      poner('\nendstream\n');
    }
    poner('endobj\n');
  };
  poner('%PDF-1.4\n');
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objeto(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  objeto(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${HOJA.ancho} ${HOJA.alto}] /Resources << /XObject << /Foto 5 0 R >> >> /Contents 4 0 R >>`);
  objeto(4, `<< /Length ${dibujo.length} >>`, texto.encode(dibujo));
  objeto(5, `<< /Type /XObject /Subtype /Image /Width ${ancho} /Height ${alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
  const tabla = largo;
  poner(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(inicios[n]).padStart(10, '0')} 00000 n \n`).join('')}`);
  poner(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${tabla}\n%%EOF\n`);
  return new Blob(partes as BlobPart[], { type: 'application/pdf' });
}

/** Un PDF pasa tal cual; una foto se vuelve PDF con el mismo nombre. */
export async function comoPdf(archivo: File): Promise<File> {
  if (!/^image\/(jpeg|png)$/.test(archivo.type)) return archivo;
  const foto = await createImageBitmap(archivo);
  const escala = Math.min(1, 2200 / Math.max(foto.width, foto.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(1, Math.round(foto.width * escala));
  lienzo.height = Math.max(1, Math.round(foto.height * escala));
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('sin lienzo');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(foto, 0, 0, lienzo.width, lienzo.height);
  foto.close();
  const jpeg = await new Promise<Blob>((bien, mal) => lienzo.toBlob((b) => (b ? bien(b) : mal(new Error('sin foto'))), 'image/jpeg', 0.88));
  const pdf = pdfConJpeg(new Uint8Array(await jpeg.arrayBuffer()), lienzo.width, lienzo.height);
  return new File([pdf], archivo.name.replace(/\.[a-z0-9]+$/i, '') + '.pdf', { type: 'application/pdf' });
}
