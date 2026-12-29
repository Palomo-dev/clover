import { describe, expect, it } from 'vitest';
import { comoPdf, pdfConJpeg } from './foto-a-pdf';

describe('la foto de la declaración', () => {
  it('queda en una hoja carta, con cada objeto donde dice la tabla', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const blob = pdfConJpeg(jpeg, 1000, 1400);
    expect(blob.type).toBe('application/pdf');
    const bytes = await new Promise<Uint8Array>((listo) => {
      const lector = new FileReader();
      lector.onload = () => listo(new Uint8Array(lector.result as ArrayBuffer));
      lector.readAsArrayBuffer(blob);
    });
    const texto = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
    expect(texto.startsWith('%PDF-1.4')).toBe(true);
    expect(texto).toContain('/MediaBox [0 0 612 792]');
    expect(texto).toContain('/Width 1000 /Height 1400');
    const inicios = [...texto.matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    inicios.forEach((x, i) => expect(texto.slice(x).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(texto.slice(Number(/startxref\n(\d+)/.exec(texto)?.[1])).startsWith('xref')).toBe(true);
  });

  it('un PDF pasa tal cual', async () => {
    const pdf = new File(['%PDF'], 'a.pdf', { type: 'application/pdf' });
    expect(await comoPdf(pdf)).toBe(pdf);
  });
});
