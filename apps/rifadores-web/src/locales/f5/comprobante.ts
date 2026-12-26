/** El comprobante de lo pagado. Con la API se baja el PDF del servidor (`datos/descargas.ts`); este texto es el del ejemplo. */
import { calcularAdelanto, formatearFecha, formatearPesos, type ReglasRifa, type Rifa } from '@clover/datos-rifadores';

/** Lo que se pagó al enviar la rifa, con las mismas reglas de las cuentas. */
export function adelantoDe(rifa: Rifa, reglas: ReglasRifa): number {
  if (rifa.nivelGarantias === 'verificada') return 0;
  return calcularAdelanto({ boletos: rifa.boletos, precio: rifa.precio, valorPremio: rifa.premio.valor, polizaPropia: rifa.poliza?.modo === 'propia', porcentajes: reglas.porcentajes }).total;
}

/** «N.º 000000» sin repetir la palabra que ya dice la etiqueta. */
export function soloNumero(texto: string): string {
  return texto.replace(/^(Comprobante|Póliza)\s+/, '').replace('N.º ', 'N.º\u00a0');
}

export function descargarComprobante(d: { numero?: string | undefined; titulo: string; valor: number; fecha: string; medio?: string }) {
  const numero = d.numero ? soloNumero(d.numero).replace('\u00a0', ' ') : null;
  const texto = [
    `Comprobante${numero ? ` ${numero}` : ''}`,
    `Rifa: ${d.titulo}`,
    `Valor: ${formatearPesos(d.valor)}`,
    `Fecha: ${formatearFecha(d.fecha)}`,
    ...(d.medio ? [`Medio: ${d.medio}`] : []),
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `comprobante-${(numero ?? d.titulo).replace(/[^\wáéíóúñ]+/gi, '-').replace(/^-|-$/g, '')}.txt`;
  enlace.click();
  URL.revokeObjectURL(url);
}
