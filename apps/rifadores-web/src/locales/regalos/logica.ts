/** Regalos: cómo se dice cada estado. Sin React, para probarlo aparte. */
import { capitalizar, formatearCantidad, formatearFecha, formatearPesos, nombreDia, type DetalleRegalo, type GanadorRegalo, type InstanteISO, type RondaRegalo, type TipoRegalo } from '@clover/datos-rifadores';
import type { TonoEtiqueta } from '@clover/ui-web';

const partes = (i: InstanteISO) => ({ fecha: i.slice(0, 10), hora: i.slice(11, 16) });

/** «25/12/2026 · 18:00». */
export const fechaYHora = (i: InstanteISO) => `${formatearFecha(partes(i).fecha)} · ${partes(i).hora}`;
/** «Viernes 25/12/2026 · 18:00». */
export const diaYHora = (i: InstanteISO) => `${capitalizar(nombreDia(partes(i).fecha))} ${fechaYHora(i)}`;
export const soloDia = (i: InstanteISO) => formatearFecha(partes(i).fecha);

/** «hoy, 18:24» o «25/12/2026, 18:24». */
export const cuando = (i: InstanteISO, ahora: InstanteISO) => `${partes(i).fecha === partes(ahora).fecha ? 'hoy' : soloDia(i)}, ${partes(i).hora}`;

/** «2 días 8 h», «5 h 12 min», «Menos de 1 min». */
export function falta(hasta: InstanteISO, ahora: InstanteISO): string {
  const min = Math.floor((Date.parse(hasta) - Date.parse(ahora)) / 60_000);
  if (min < 1) return 'Menos de 1 min';
  const [d, h, m] = [Math.floor(min / 1440), Math.floor((min % 1440) / 60), min % 60];
  if (d) return `${d} ${d === 1 ? 'día' : 'días'}${h ? ` ${h} h` : ''}`;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

/** «2 bonos de compra de $ 100.000», «3 × Casco integral»; mientras falte el valor, «2 bonos de compra». */
export function tituloRegalo(tipo: TipoRegalo, cantidad: number, valor: number, descripcion: string): string {
  if (tipo === 'producto') {
    const que = descripcion.trim();
    if (!que) return cantidad === 1 ? 'Un producto' : `${cantidad} productos`;
    return cantidad === 1 ? capitalizar(que) : `${cantidad} × ${que}`;
  }
  if (tipo === 'dinero') return !valor ? 'Dinero' : cantidad === 1 ? formatearPesos(valor) : `${cantidad} regalos de ${formatearPesos(valor)}`;
  return `${cantidad} ${cantidad === 1 ? 'bono' : 'bonos'} de compra${valor ? ` de ${formatearPesos(valor)}` : ''}`;
}

export const personas = (n: number) => `${formatearCantidad(n)} ${n === 1 ? 'persona' : 'personas'}`;

/** «Laura», «Laura y Kike», «Laura, Kike y 3 más». */
export function enLista(alias: readonly string[]): string {
  if (alias.length <= 2) return alias.join(' y ');
  return alias.length === 3 ? `${alias[0]}, ${alias[1]} y ${alias[2]}` : `${alias[0]}, ${alias[1]} y ${alias.length - 2} más`;
}

export type VistaRegalo = 'programado' | 'eligiendo' | 'ganadores' | 'espera' | 'vencido' | 'reclamo' | 'sin-datos' | 'completo' | 'cancelado';

const de = (r: DetalleRegalo, e: GanadorRegalo['estado']) => r.ganadores.filter((g) => g.estado === e);
/** Quien dejó pasar el plazo ya no cuenta: el sistema eligió a otra persona. */
export const vigentes = (r: DetalleRegalo) => r.ganadores.filter((g) => g.estado !== 'vencido');

/** Lo más urgente manda: primero lo atrasado, luego lo que no llegó, luego quien no responde. */
export function vistaDe(r: DetalleRegalo): VistaRegalo {
  if (r.estado === 'cancelado') return 'cancelado';
  if (r.estado === 'programado') return 'programado';
  if (r.estado === 'cumplido') return 'completo';
  if (!r.ganadores.length) return 'eligiendo';
  if (de(r, 'atrasado').length) return 'vencido';
  if (de(r, 'en_revision').length) return 'reclamo';
  if (de(r, 'por_datos').some((g) => g.avisos >= 3)) return 'sin-datos';
  return vigentes(r).some((g) => g.estado === 'enviado' || g.estado === 'cumplido') ? 'espera' : 'ganadores';
}

export function etiquetaDe(r: DetalleRegalo): { tono: TonoEtiqueta; texto: string } {
  const vista = vistaDe(r);
  const todos = vigentes(r);
  const van = todos.filter((g) => g.estado === 'enviado' || g.estado === 'cumplido').length;
  switch (vista) {
    case 'programado':
      return { tono: 'exito', texto: 'Programado' };
    case 'eligiendo':
      return { tono: 'activa', texto: 'Eligiendo' };
    case 'ganadores':
      return { tono: 'activa', texto: 'Por entregar' };
    case 'vencido':
      return { tono: 'alerta', texto: 'Vencido' };
    case 'reclamo':
      return { tono: 'activa', texto: 'En revisión' };
    case 'completo':
      return { tono: 'exito', texto: r.cantidad === 1 ? 'Recibido' : 'Todos recibidos' };
    case 'cancelado':
      return { tono: 'pendiente', texto: 'Cancelado' };
    default:
      return { tono: 'exito', texto: `${van} de ${todos.length} ${todos.length === 1 ? 'entregado' : 'entregados'}` };
  }
}

/** La misma etiqueta en la lista, donde no vienen las personas. */
export function etiquetaRonda(r: RondaRegalo): { tono: TonoEtiqueta; texto: string } {
  if (r.estado === 'cumplido') return { tono: 'exito', texto: r.cantidad === 1 ? 'Recibido' : 'Todos recibidos' };
  if (r.estado === 'programado') return { tono: 'exito', texto: r.estadoTexto };
  return { tono: r.estado === 'cancelado' ? 'pendiente' : 'activa', texto: r.estadoTexto };
}

export type AccionGanador = 'entregar' | 'ver-prueba' | 'subir-otra' | 'escribir' | 'recordar';
export interface FilaGanador {
  apoyo: string;
  tono: TonoEtiqueta;
  estado: string;
  accion?: AccionGanador;
}

export function filaDe(g: GanadorRegalo, ahora: InstanteISO): FilaGanador {
  switch (g.estado) {
    case 'por_datos':
      return g.avisos >= 3
        ? { apoyo: `Le avisamos ${g.avisos} veces`, tono: 'neutra', estado: 'Sin respuesta', accion: 'escribir' }
        : { apoyo: `Le pedimos sus datos ${cuando(g.elegido, ahora)}`, tono: 'neutra', estado: 'Faltan sus datos', accion: 'recordar' };
    case 'por_entregar':
      return { apoyo: 'Ya dejó sus datos', tono: 'neutra', estado: 'Por entregar', accion: 'entregar' };
    case 'atrasado':
      return { apoyo: 'Ya dejó sus datos', tono: 'alerta', estado: 'Vencido', accion: 'entregar' };
    case 'enviado':
      return { apoyo: g.enviado ? `Subiste la prueba ${cuando(g.enviado, ahora)}` : 'Subiste la prueba', tono: 'neutra', estado: 'Esperando que confirme', accion: 'ver-prueba' };
    case 'cumplido':
      return { apoyo: g.agradecimiento ? `«${g.agradecimiento}»` : g.cerrado ? `Confirmó el ${soloDia(g.cerrado)}` : 'Confirmó que lo recibió', tono: 'exito', estado: 'Lo recibió', ...(g.pruebas.length ? { accion: 'ver-prueba' as const } : {}) };
    case 'en_revision':
      return g.reclamo
        ? { apoyo: `Avisó ${cuando(g.reclamo.cuando, ahora)}`, tono: 'alerta', estado: 'No le llegó', ...(g.pruebas.length ? { accion: 'ver-prueba' as const } : {}) }
        : { apoyo: 'La prueba no coincide y la revisa una persona', tono: 'neutra', estado: 'En revisión', accion: 'subir-otra' };
    case 'vencido':
      return { apoyo: 'No dejó sus datos a tiempo', tono: 'pendiente', estado: 'Pasó a otra persona' };
  }
}

/** Los cinco pasos de «Cómo va». `hechos`: cuántos van; el siguiente es el actual. */
export function pasosDe(r: DetalleRegalo): { hechos: number; pasos: { titulo: string; apoyo: string }[] } {
  const vista = vistaDe(r);
  const todos = vigentes(r);
  const plazos = todos.flatMap((g) => (g.entregarHasta ? [g.entregarHasta] : [])).sort();
  const hasta = plazos[plazos.length - 1];
  // La lista se cierra un minuto antes de elegir.
  const cierre = r.listaCerrada ?? new Date(Date.parse(r.elegirEn) - 60_000 - 5 * 3_600_000).toISOString();
  const enviados = todos.length > 0 && todos.every((g) => g.estado === 'enviado' || g.estado === 'cumplido' || (g.estado === 'en_revision' && g.pruebas.length > 0));
  const hechos = vista === 'completo' ? 5 : vista === 'programado' || vista === 'cancelado' ? 1 : vista === 'eligiendo' ? 2 : enviados ? 4 : 3;
  return {
    hechos,
    pasos: [
      { titulo: 'Se programó', apoyo: r.programado ? fechaYHora(r.programado) : '' },
      { titulo: 'Se cierra la lista de participantes', apoyo: fechaYHora(cierre) },
      { titulo: 'El sistema elige', apoyo: fechaYHora(r.elegidos ?? r.elegirEn) },
      { titulo: 'Entregas y subes la prueba', apoyo: hechos >= 4 ? '' : hasta ? `Hasta el ${soloDia(hasta)}` : 'Tienes 3 días desde que dejan sus datos' },
      { titulo: 'Cada persona confirma', apoyo: '«Lo recibí»' },
    ],
  };
}

/** Lo que se publica en el canal cuando ya lo recibieron. Sin comprobantes ni nombres completos. */
export function textoCanal(r: DetalleRegalo): string {
  const alias = enLista(vigentes(r).map((g) => g.alias));
  const uno = r.cantidad === 1;
  const que = r.tipo === 'producto' ? `su regalo: ${r.descripcion ?? r.nombre}` : `su ${r.tipo === 'dinero' ? 'regalo' : 'bono'} de ${formatearPesos(r.valor)}`;
  return `${alias} ya ${uno ? 'recibió' : 'recibieron'} ${que}. Gracias por hacer parte de esta rifa.`;
}
