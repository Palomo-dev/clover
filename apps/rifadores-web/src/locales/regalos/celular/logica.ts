/** Regalos en celular: cómo dice cada estado la app de rifadores (`src/pantallas/regalos/logica.ts`). Lo que se dice igual sale de `../logica`. */
import { capitalizar, formatearPesos, type DetalleRegalo, type GanadorRegalo, type InstanteISO, type RondaRegalo, type TipoRegalo } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import type { TonoEtiqueta } from '@clover/ui-web';
import type { PasoApp } from '@/locales/f6/celular/piezas';
import { cuando, enLista, fechaYHora, soloDia, vigentes, vistaDe } from '../logica';

const unidad = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;
/** «2 días 8 horas», «5 horas 12 minutos», «Menos de 1 minuto». */
export function falta(hasta: InstanteISO, ahora: InstanteISO): string {
  const min = Math.floor((Date.parse(hasta) - Date.parse(ahora)) / 60_000);
  if (min < 1) return 'Menos de 1 minuto';
  const [d, h, m] = [Math.floor(min / 1440), Math.floor((min % 1440) / 60), min % 60];
  const dias = d ? unidad(d, 'día', 'días') : '';
  const horas = h ? unidad(h, 'hora', 'horas') : '';
  return [dias, horas, d || !m ? '' : unidad(m, 'minuto', 'minutos')].filter(Boolean).join(' ');
}

/** «2 bonos de $ 100.000», «3 × Casco integral»; mientras falte el valor, «2 bonos de compra». */
export function tituloRegalo(tipo: TipoRegalo, cantidad: number, valor: number, descripcion: string): string {
  if (tipo === 'producto') {
    const que = descripcion.trim();
    if (!que) return cantidad === 1 ? 'Un producto' : `${cantidad} productos`;
    return cantidad === 1 ? capitalizar(que) : `${cantidad} × ${que}`;
  }
  if (tipo === 'dinero') return !valor ? 'Dinero' : cantidad === 1 ? formatearPesos(valor) : `${cantidad} regalos de ${formatearPesos(valor)}`;
  return `${cantidad} ${cantidad === 1 ? 'bono' : 'bonos'} de ${valor ? formatearPesos(valor) : 'compra'}`;
}

const con = (r: DetalleRegalo, e: GanadorRegalo['estado']) => r.ganadores.filter((g) => g.estado === e);
const entregado = (g: GanadorRegalo) => g.estado === 'enviado' || g.estado === 'cumplido';


/** El bloque de arriba: qué pasa y qué sigue. */
export function bloqueDe(r: DetalleRegalo): { tono: 'trebol' | 'menta' | 'aviso'; etiqueta: string; icono?: NombreIcono; titulo: string; texto: string } {
  const todos = vigentes(r);
  const plazos = todos.flatMap((g) => (g.entregarHasta ? [g.entregarHasta] : [])).sort();
  const hasta = plazos[plazos.length - 1];
  const loQue = r.tipo === 'producto' ? `«${r.descripcion ?? r.nombre}»` : formatearPesos(r.valor);
  switch (vistaDe(r)) {
    case 'completo':
      return {
        tono: 'trebol',
        etiqueta: 'Cumplido',
        icono: 'check',
        titulo: todos.length === 1 ? 'Ya lo recibió' : todos.length === 2 ? 'Los dos lo recibieron' : `Los ${todos.length} lo recibieron`,
        texto: 'Tus compradores ven este regalo cumplido en tu perfil.',
      };
    case 'vencido': {
      const tarde = con(r, 'atrasado');
      const plazo = tarde[0]?.entregarHasta;
      return {
        tono: 'aviso',
        etiqueta: 'Atrasado',
        icono: 'reloj',
        titulo: `Te falta entregarle a ${enLista(tarde.map((g) => g.alias))}`,
        texto: `${plazo ? `El plazo era el ${soloDia(plazo)}. ` : ''}Mientras tanto no puedes crear regalos ni rifas nuevas.`,
      };
    }
    case 'reclamo': {
      const g = con(r, 'en_revision')[0] as GanadorRegalo;
      return g.reclamo
        ? {
            tono: 'aviso',
            etiqueta: 'Por aclarar',
            icono: 'alerta',
            titulo: `${g.alias} dice que no le llegó`,
            texto: `Revisen juntos los datos. ${g.arreglarHasta ? `Si no lo arreglan antes del ${soloDia(g.arreglarHasta)}` : 'Si no lo arreglan'}, entra una persona de Clover.`,
          }
        : {
            tono: 'aviso',
            etiqueta: 'En revisión',
            icono: 'reloj',
            titulo: `Revisamos la prueba de ${g.alias}`,
            texto: `No coincide con el regalo. Si te equivocaste de archivo, sube otro. Si está bien, ${g.alias} confirma si le llegó completo.`,
          };
    }
    case 'sin-datos': {
      const g = con(r, 'por_datos').find((x) => x.avisos >= 3) as GanadorRegalo;
      return {
        tono: 'menta',
        etiqueta: 'Esperando',
        icono: 'reloj',
        titulo: `${g.alias} no ha dejado sus datos`,
        texto: `Le avisamos ${g.avisos} veces. Si no responde${g.datosHasta ? ` antes del ${soloDia(g.datosHasta)}` : ''}, el sistema elige a otra persona de la misma lista.`,
      };
    }
    case 'espera': {
      const van = todos.filter(entregado);
      const faltan = todos.filter((g) => !entregado(g));
      const porConfirmar = todos.filter((g) => g.estado === 'enviado').map((g) => g.alias);
      return {
        tono: 'menta',
        etiqueta: `${van.length} de ${todos.length} ${todos.length === 1 ? 'enviado' : 'enviados'}`,
        titulo: faltan.length ? `Falta ${enLista(faltan.map((g) => g.alias))}` : `Falta que ${enLista(porConfirmar)} ${porConfirmar.length === 1 ? 'confirme' : 'confirmen'}`,
        texto: porConfirmar.length ? `${enLista(porConfirmar)} ya ${porConfirmar.length === 1 ? 'puede' : 'pueden'} ver tu prueba y confirmar.` : 'Lo demás ya se recibió.',
      };
    }
    default:
      return {
        tono: 'trebol',
        etiqueta: 'Por entregar',
        titulo: `${todos.length === 1 ? 'Salió' : 'Salieron'} ${enLista(todos.map((g) => g.alias))}`,
        texto: `${todos.length === 1 ? `Ya le avisamos. Entrégale ${loQue}` : `Ya les avisamos. Entrégales ${loQue} a cada persona`}${hasta ? ` antes del ${soloDia(hasta)}` : ' en 3 días desde que dejen sus datos'}.`,
      };
  }
}

/** La etiqueta de una ronda en la lista, donde no vienen las personas. */
export function etiquetaRonda(r: RondaRegalo): { tono: TonoEtiqueta; texto: string } {
  if (r.estado === 'cumplido') return { tono: 'exito', texto: r.cantidad === 1 ? 'Recibido' : 'Recibidos' };
  if (r.estado === 'programado') return { tono: 'exito', texto: r.estadoTexto };
  return { tono: r.estado === 'cancelado' ? 'pendiente' : 'activa', texto: r.estadoTexto };
}

export type AccionGanador = 'entregar' | 'ver-prueba' | 'subir-otra' | 'escribir';
export interface FilaGanador {
  apoyo: string;
  tono: TonoEtiqueta;
  estado: string;
  accion?: AccionGanador;
}

export function filaDe(g: GanadorRegalo, ahora: InstanteISO): FilaGanador {
  const conPrueba = g.pruebas.length ? { accion: 'ver-prueba' as const } : {};
  switch (g.estado) {
    case 'por_datos':
      return { apoyo: g.avisos >= 3 ? `Le avisamos ${g.avisos} veces` : `Se los pedimos ${cuando(g.elegido, ahora)}`, tono: 'pendiente', estado: 'Sin datos', accion: 'escribir' };
    case 'por_entregar':
      return { apoyo: 'Ya dejó sus datos', tono: 'exito', estado: 'Por entregar', accion: 'entregar' };
    case 'atrasado':
      return { apoyo: 'Ya dejó sus datos', tono: 'alerta', estado: 'Atrasado', accion: 'entregar' };
    case 'enviado':
      return { apoyo: g.enviado ? `Subiste la prueba ${cuando(g.enviado, ahora)}` : 'Subiste la prueba', tono: 'pendiente', estado: 'Por confirmar', ...conPrueba };
    case 'cumplido':
      return { apoyo: g.agradecimiento ? `«${g.agradecimiento}»` : g.cerrado ? `Confirmó el ${soloDia(g.cerrado)}` : 'Confirmó que lo recibió', tono: 'exito', estado: 'Recibido' };
    case 'en_revision':
      return g.reclamo
        ? { apoyo: `Avisó ${cuando(g.reclamo.cuando, ahora)}`, tono: 'pendiente', estado: 'No le llegó', ...conPrueba }
        : { apoyo: 'La prueba no coincide', tono: 'pendiente', estado: 'En revisión', accion: 'subir-otra' };
    case 'vencido':
      return { apoyo: 'No dejó sus datos a tiempo', tono: 'neutra', estado: 'Pasó a otra persona' };
  }
}

/** Los cinco pasos de «Cómo va». */
export function pasosDe(r: DetalleRegalo): PasoApp[] {
  const vista = vistaDe(r);
  const todos = vigentes(r);
  const plazos = todos.flatMap((g) => (g.entregarHasta ? [g.entregarHasta] : [])).sort();
  const hasta = plazos[plazos.length - 1];
  // La lista se cierra un minuto antes de elegir.
  const cierre = r.listaCerrada ?? new Date(Date.parse(r.elegirEn) - 60_000 - 5 * 3_600_000).toISOString();
  const enviados = todos.length > 0 && todos.every((g) => entregado(g) || (g.estado === 'en_revision' && g.pruebas.length > 0));
  const hechos = vista === 'completo' ? 5 : vista === 'programado' || vista === 'cancelado' ? 1 : vista === 'eligiendo' ? 2 : enviados ? 4 : 3;
  const pasos: [string, string][] = [
    ['Lo programaste', r.programado ? fechaYHora(r.programado) : ''],
    ['Se cierra la lista', fechaYHora(cierre)],
    ['El sistema elige', fechaYHora(r.elegidos ?? r.elegirEn)],
    ['Entregas y subes la prueba', hechos >= 4 ? '' : hasta ? `Hasta el ${soloDia(hasta)}` : '3 días desde que dejen sus datos'],
    [r.cantidad === 1 ? 'Confirma que le llegó' : 'Confirman que les llegó', ''],
  ];
  return pasos.map(([titulo, fecha], i) => ({ titulo, ...(fecha ? { fecha } : {}), estado: i < hechos ? 'hecho' : i === hechos && vista !== 'cancelado' ? 'actual' : 'pendiente' }));
}
