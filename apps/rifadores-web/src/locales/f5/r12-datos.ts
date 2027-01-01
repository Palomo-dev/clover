/** Lo que Revisar deduce del borrador: qué falta, si la fecha sigue sirviendo y cómo se gana. */
import { cifrasEnPalabras, cifrasGanadoras, primeraFechaPosible, type BorradorRifa, type ReglasRifa, type TamanoRifa } from '@clover/datos-rifadores';
import { conArticulo, deEse, faltaEnPremio } from './combo';
import type { NombreIcono } from '@clover/tokens/iconos';
import type { MedioPago } from './ejemplo';
import { diasCalendario, validasAleatorio } from './r9-sorteo';

interface DatosMedio {
  clave: MedioPago;
  titulo: string;
  detalle: string;
  icono: NombreIcono;
  api: string;
}

export const MEDIOS: [DatosMedio, ...DatosMedio[]] = [
  { clave: 'PSE', titulo: 'PSE', detalle: 'Débito desde tu cuenta bancaria', icono: 'banco', api: 'pse' },
  { clave: 'Tarjeta débito o crédito', titulo: 'Tarjeta débito o crédito', detalle: 'A nombre de la empresa', icono: 'tarjeta', api: 'tarjeta' },
  { clave: 'Nequi', titulo: 'Nequi', detalle: 'Apruebas el pago en tu app de Nequi', icono: 'celular', api: 'nequi' },
  { clave: 'Daviplata', titulo: 'Daviplata', detalle: 'Apruebas el pago en tu app de Daviplata', icono: 'celular', api: 'daviplata' },
];

/** «Últimas tres cifras del premio mayor», según la regla del tamaño. */
export function textoGanador(t: TamanoRifa): string {
  const r = t.regla;
  if (r.tipo === 'ultimas-cifras') return r.cifras >= t.cifras ? `Las ${cifrasEnPalabras(r.cifras)} cifras del premio mayor` : `Últimas ${cifrasEnPalabras(r.cifras)} cifras del premio mayor`;
  return `Última cifra de la serie y ${cifrasEnPalabras(r.cifrasNumero)} cifras del número del premio mayor`;
}

/** Quién gana, con el tipo de sorteo del borrador. */
export function comoSeGana(b: BorradorRifa, t: TamanoRifa | undefined): string | null {
  if (!t) return null;
  return b.tipoSorteo === 'aleatorio' ? `Últimas ${cifrasEnPalabras(cifrasGanadoras(t))} cifras del número al azar` : textoGanador(t);
}

export interface Falta {
  titulo: string;
  paso: number;
  nombre: string;
  ruta: string;
  icono: NombreIcono;
}

/** El mismo listado con las palabras de la app: los nombres de sus pasos y qué le falta a cada premio. */
export function loQueFaltaEnCelular(b: BorradorRifa, sinPoliza = false): Falta[] {
  const nombres: Record<number, string> = { 1: b.combo ? 'Combo' : 'Premio', 2: 'Números y precio', 3: 'Dónde se vende', 4: 'Sorteo', 5: 'Evidencias', 6: 'Garantía' };
  const titulos: Record<string, string> = { 'Completa el serial y su foto': 'Sube la foto del serial', 'Elige la hora del sorteo': 'Escribe la hora del sorteo' };
  return loQueFalta(b, sinPoliza).map((f) => {
    const premio = b.combo?.premios.find((p) => f.ruta === `/crear/premio/${encodeURIComponent(p.id)}`);
    const que = premio ? faltaEnPremio(premio) : null;
    return {
      ...f,
      nombre: f.ruta === '/crear/gastos' ? 'Gastos' : (nombres[f.paso] ?? f.nombre),
      titulo: que ? `${f.titulo}: ${que}` : f.titulo.startsWith('Agrega ') ? `Agrega al menos ${b.combo?.minimo ?? 3} premios` : (titulos[f.titulo] ?? f.titulo),
      icono: f.icono === 'etiqueta' ? 'documento' : f.icono,
    };
  });
}

/** Lo que falta en el borrador para poder enviarlo, en el orden de los pasos. Sin pago previo no se pide póliza. */
export function loQueFalta(b: BorradorRifa, sinPoliza = false): Falta[] {
  const premio = (titulo: string): Falta => ({ titulo, paso: 1, nombre: 'Premio', ruta: '/crear/premio?sigue=1', icono: 'premio' });
  const numeros = (titulo: string): Falta => ({ titulo, paso: 2, nombre: 'Números', ruta: '/crear/numeros', icono: 'boleto' });
  const sorteo = (titulo: string): Falta => ({ titulo, paso: 4, nombre: 'Sorteo', ruta: '/crear/sorteo', icono: 'fecha' });
  const pruebas = { factura: ['Sube la factura', 'factura'], serial: ['Completa el serial y su foto', 'etiqueta'], propiedad: ['Sube la prueba de propiedad', 'documento'] } as const;
  const faltan: Falta[] = [];
  const combo = b.combo;
  if (combo) {
    const hacen = combo.minimo - combo.premios.length;
    if (hacen > 0) faltan.push(premio(hacen === 1 ? 'Agrega otro premio al combo' : `Agrega ${hacen} premios al combo`));
    for (const p of combo.premios) if (faltaEnPremio(p)) faltan.push({ ...premio(`Completa ${conArticulo(p)}`), ruta: `/crear/premio/${encodeURIComponent(p.id)}` });
    if (combo.premios.length && !combo.gastos?.quienPaga) faltan.push({ ...numeros('Elige quién paga los gastos'), ruta: '/crear/gastos', icono: 'finanzas' });
  } else {
    if (!b.premio.nombre) faltan.push(premio('Escribe el nombre del premio'));
    if (!b.premio.valor) faltan.push(premio('Escribe el valor del premio'));
  }
  if (!b.boletos) faltan.push(numeros('Elige cuántos boletos'));
  if (!b.precio) faltan.push(numeros('Escribe el precio del boleto'));
  if (!b.lugar) faltan.push({ titulo: 'Elige dónde se vende', paso: 3, nombre: 'Dónde', ruta: '/crear/donde', icono: 'ubicacion' });
  if (b.tipoSorteo !== 'aleatorio' && !b.loteria) faltan.push(sorteo('Elige la lotería'));
  if (!b.fechaSorteo) faltan.push(sorteo('Elige la fecha del sorteo'));
  if (b.tipoSorteo === 'aleatorio' && b.fechaSorteo && !b.horaSorteo) faltan.push(sorteo('Elige la hora del sorteo'));
  for (const p of combo?.premios ?? []) if (p.pruebas.some((x) => !x.lista)) faltan.push({ titulo: `Sube los papeles ${deEse(p)}`, icono: 'documento', paso: 5, nombre: 'Pruebas', ruta: `/crear/evidencias/${encodeURIComponent(p.id)}` });
  for (const id of combo ? [] : (['factura', 'serial', 'propiedad'] as const)) {
    const e = b.evidencias.find((x) => x.id === id);
    if (!e || e.estado === 'Pendiente') faltan.push({ titulo: pruebas[id][0], icono: pruebas[id][1], paso: 5, nombre: 'Pruebas', ruta: '/crear/evidencias' });
  }
  if (!b.poliza && !sinPoliza) faltan.push({ titulo: 'Elige la póliza', paso: 6, nombre: 'Garantía', ruta: '/crear/poliza', icono: 'poliza' });
  return faltan;
}

/** La fecha elegida sigue dentro del plazo de revisión. Que la lotería juegue ese día lo miran R9 y el servidor. */
export function fechaSirve(b: BorradorRifa, reglas: ReglasRifa, hoy: string): boolean {
  const f = b.fechaSorteo;
  if (!f) return false;
  return b.tipoSorteo === 'aleatorio' ? validasAleatorio(reglas, f, hoy).includes(f) : !!b.loteria && f >= primeraFechaPosible(hoy, diasCalendario(reglas));
}
