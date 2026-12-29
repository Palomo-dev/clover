/**
 * Un PDF sencillo hecho en el navegador (título y renglones), para bajar el reporte, el acta o la liquidación mientras el
 * servidor entrega el documento con la marca. Letra Helvetica, hoja carta y las tildes del español (WinAnsi).
 */
export interface DocumentoPdf {
  titulo: string;
  /** Un renglón, un par «concepto, valor», o `''` para dejar aire. */
  renglones: readonly (string | readonly [string, string])[];
}

const ANCHO = 612;
const ALTO = 792;
const MARGEN = 56;
const POR_LINEA = 86;

/** WinAnsi es latin1 con otros signos entre 0x80 y 0x9F: solo se necesitan estos. */
const SIGNOS: Record<string, number> = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };

function escapar(t: string): string {
  return Array.from(t.replace(/[\u00a0\u202f]/g, ' '))
    .map((c) => {
      const n = SIGNOS[c] ?? c.charCodeAt(0);
      if (c === '(' || c === ')' || c === '\\') return `\\${c}`;
      return n < 256 ? (n < 32 || n > 126 ? `\\${n.toString(8).padStart(3, '0')}` : c) : '?';
    })
    .join('');
}

function partir(t: string): string[] {
  const salida: string[] = [];
  let linea = '';
  for (const palabra of t.split(' ')) {
    if (linea && `${linea} ${palabra}`.length > POR_LINEA) {
      salida.push(linea);
      linea = palabra;
    } else linea = linea ? `${linea} ${palabra}` : palabra;
  }
  return [...salida, linea];
}

/** El archivo PDF en texto (solo ASCII, así los largos coinciden con los bytes). */
export function crearPdf({ titulo, renglones }: DocumentoPdf): string {
  const paginas: string[] = [];
  let cuerpo = '';
  let y = 0;
  const escribir = (texto: string, x: number, fuente: 'F1' | 'F2', cuerpoLetra: number) => {
    cuerpo += `BT /${fuente} ${cuerpoLetra} Tf ${x} ${y} Td (${escapar(texto)}) Tj ET\n`;
  };
  const nueva = () => {
    if (cuerpo) paginas.push(cuerpo);
    cuerpo = '';
    y = ALTO - MARGEN;
  };
  const bajar = (n: number) => {
    y -= n;
    if (y < MARGEN) nueva();
  };
  nueva();
  escribir('Clover', MARGEN, 'F2', 12);
  bajar(30);
  escribir(titulo, MARGEN, 'F2', 20);
  bajar(32);
  for (const r of renglones) {
    if (typeof r === 'string') {
      for (const l of partir(r)) {
        if (l) escribir(l, MARGEN, 'F1', 11);
        bajar(17);
      }
    } else {
      escribir(r[0], MARGEN, 'F1', 11);
      partir(r[1]).forEach((l, i) => {
        if (i) bajar(17);
        escribir(l, 260, 'F2', 11);
      });
      bajar(20);
    }
  }
  if (cuerpo) paginas.push(cuerpo);

  const n = paginas.length;
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${n} /Kids [${paginas.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    ...paginas.flatMap((p, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${p.length} >>\nstream\n${p}endstream`,
    ]),
  ];
  let salida = '%PDF-1.4\n';
  const inicios = objetos.map((o, i) => {
    const en = salida.length;
    salida += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return en;
  });
  const tabla = salida.length;
  salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${inicios.map((i) => `${String(i).padStart(10, '0')} 00000 n \n`).join('')}`;
  return `${salida}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${tabla}\n%%EOF\n`;
}

/** Baja el documento. Devuelve si se pudo. */
export function bajarPdf(nombre: string, documento: DocumentoPdf): boolean {
  try {
    const url = URL.createObjectURL(new Blob([crearPdf(documento)], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
