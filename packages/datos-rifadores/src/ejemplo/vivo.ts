/** El en vivo de ejemplo, en memoria: se prepara, sale, recibe comentarios y se termina. Sin sala: solo se ve la cámara propia. */
import { sumarDias } from '../formato';
import { ErrorRepositorio } from '../repositorio';
import type { ComentarioVivo, ResumenVivo, ServiciosVivo, VivoDeRifa } from '../servicios/vivo';
import type { ContextoEjemplo } from './contexto';

const AHORA = '2026-11-30T09:41:00-05:00';
const HOY = '2026-11-30';
const MINUTO = 60_000;

interface Estado {
  estado: VivoDeRifa['estado'];
  programadoPara?: string;
  inicio?: number;
  comentarios: ComentarioVivo[];
  fijado: number | null;
  callados: Set<string>;
  ultimo?: ResumenVivo;
}

const COMENTARIOS: readonly ComentarioVivo[] = [
  { id: 1, autor: 'comprador', alias: 'andres.m', texto: '¡Qué belleza de moto!' },
  { id: 2, autor: 'comprador', alias: 'laura.r', texto: '¿La moto se entrega con papeles?' },
  { id: 3, autor: 'clover', alias: 'Clover', texto: 'Sí. Los papeles ya están revisados.' },
  { id: 4, autor: 'comprador', alias: 'camilo_88', texto: 'Ya tengo mi boleto' },
];

export const MOTIVOS_REPORTE_VIVO: readonly { codigo: string; texto: string }[] = [
  { codigo: 'pago_por_fuera', texto: 'Pide que le paguen por fuera de Clover' },
  { codigo: 'premio_distinto', texto: 'El premio no es el que dice la rifa' },
  { codigo: 'ofende', texto: 'Ofende o amenaza' },
  { codigo: 'no_deberia', texto: 'Muestra algo que no debería' },
  { codigo: 'otro', texto: 'Otra cosa' },
];

export function crearVivoEjemplo({ esperar, intentar, rifador, rifas }: ContextoEjemplo): ServiciosVivo {
  const estados = new Map<string, Estado>();
  const rifaDe = (id: string) => {
    const r = rifas.find((x) => x.id === id);
    if (!r) throw new ErrorRepositorio('no-encontrado', 'No encontramos esa rifa.');
    return r;
  };
  const de = (id: string): Estado => {
    rifaDe(id);
    let e = estados.get(id);
    if (!e) {
      e = { estado: 'nada', comentarios: COMENTARIOS.map((c) => ({ ...c })), fijado: 2, callados: new Set() };
      estados.set(id, e);
    }
    return e;
  };
  const vista = (id: string): VivoDeRifa => {
    const r = rifaDe(id);
    const e = de(id);
    const puede = r.estado === 'En venta';
    return {
      rifa: { codigo: r.id, titulo: r.titulo },
      puede,
      ...(puede ? {} : { porQueNo: { codigo: 'RIFA_NO_EN_VENTA', texto: 'Solo puedes salir en vivo mientras la rifa está en venta.' } }),
      estado: e.estado,
      ...(e.programadoPara ? { programadoPara: e.programadoPara } : {}),
      ...(e.inicio ? { inicio: new Date(e.inicio).toISOString() } : {}),
      seguidores: rifador.seguidores ?? 0,
      minutosMaximo: 60,
      segundosVolver: 120,
      ...(e.ultimo ? { ultimo: { ...e.ultimo } } : {}),
    };
  };
  const exigir = (e: Estado, ...cuales: Estado['estado'][]) => {
    if (!cuales.includes(e.estado)) throw new ErrorRepositorio('invalido', 'Ese en vivo ya no está abierto.', 'EN_VIVO_CERRADO');
  };
  const comentario = (e: Estado, id: number) => {
    const c = e.comentarios.find((x) => x.id === id);
    if (!c) throw new ErrorRepositorio('no-encontrado', 'Ese comentario ya no está.', 'COMENTARIO_NO_ENCONTRADO');
    return c;
  };

  return {
    obtenerVivo: (id) => intentar(() => vista(id)),
    abrirSalaVivo: (id) =>
      intentar(() => {
        const v = vista(id);
        const e = de(id);
        if (e.estado !== 'en_vivo' && !v.puede) throw new ErrorRepositorio('invalido', v.porQueNo?.texto ?? '', v.porQueNo?.codigo);
        if (e.estado !== 'en_vivo') e.estado = 'en_prueba';
        return { url: '', permiso: '' };
      }),
    salirEnVivo: (id) =>
      intentar(() => {
        const e = de(id);
        exigir(e, 'en_prueba');
        e.estado = 'en_vivo';
        e.inicio = Date.now();
        delete e.programadoPara;
        return vista(id);
      }),
    latidoVivo: (id) =>
      intentar(() => {
        const e = de(id);
        return { estado: e.estado, ...(e.estado === 'en_vivo' && e.inicio ? { segundosRestantes: Math.max(0, Math.round((e.inicio + 60 * MINUTO - Date.now()) / 1000)) } : {}) };
      }),
    terminarVivo: (id) =>
      intentar(() => {
        const e = de(id);
        exigir(e, 'en_vivo');
        const segundos = Math.max(1, Math.round((Date.now() - (e.inicio ?? Date.now())) / 1000));
        e.ultimo = {
          estado: 'terminado',
          fin: AHORA,
          motivo: 'rifador',
          cifras: { boletos: 23, seguidoresNuevos: 19, personas: 286, meGusta: 84, preguntasSinResponder: 4, segundos },
          grabacion: { estado: 'lista', visible: true, dias: 90, hasta: sumarDias(HOY, 90) },
        };
        e.estado = 'nada';
        delete e.inicio;
        return vista(id);
      }),
    programarVivo: (id, para) =>
      intentar(() => {
        const r = rifaDe(id);
        const e = de(id);
        if (e.estado === 'en_vivo') throw new ErrorRepositorio('invalido', 'Ya estás en vivo.', 'EN_VIVO_ABIERTO');
        if (Date.parse(para) < Date.parse(AHORA) + 15 * MINUTO) throw new ErrorRepositorio('invalido', 'Elige una hora con al menos 15 minutos de anticipación.', 'HORA_MUY_PRONTO');
        if (Date.parse(para) > Date.parse(AHORA) + 30 * 24 * 60 * MINUTO) throw new ErrorRepositorio('invalido', 'Elige un día de los próximos 30.', 'FECHA_MUY_LEJOS');
        if (r.cierreVentas && Date.parse(para) >= Date.parse(r.cierreVentas)) throw new ErrorRepositorio('invalido', 'Elige una hora antes de que cierren las ventas.', 'DESPUES_DEL_CIERRE');
        e.estado = 'programado';
        e.programadoPara = para;
        return vista(id);
      }),
    quitarVivo: (id) =>
      intentar(() => {
        const e = de(id);
        exigir(e, 'programado', 'en_prueba');
        if (e.estado === 'programado') delete e.programadoPara;
        e.estado = e.programadoPara ? 'programado' : 'nada';
        return vista(id);
      }),
    pulsoVivo: (id) => {
      const e = de(id);
      const enVivo = e.estado === 'en_vivo';
      return esperar({ enVivo, conectados: enVivo ? 128 : 0, meGusta: enVivo ? 84 : 0, fijado: e.fijado, comentarios: enVivo ? e.comentarios.map((c) => ({ ...c })) : [] });
    },
    comentarVivo: (id, texto, respondeA) =>
      intentar(() => {
        const e = de(id);
        exigir(e, 'en_vivo');
        if (!texto.trim()) throw new ErrorRepositorio('invalido', 'Escribe algo primero.', 'COMENTARIO_VACIO');
        e.comentarios.push({ id: Math.max(0, ...e.comentarios.map((c) => c.id)) + 1, autor: 'rifador', alias: rifador.nombre, texto: texto.trim(), ...(respondeA ? { respondeA } : {}) });
      }),
    fijarComentarioVivo: (id, cual) =>
      intentar(() => {
        const e = de(id);
        if (cual !== null) comentario(e, cual);
        e.fijado = cual;
      }),
    quitarComentarioVivo: (id, cual) =>
      intentar(() => {
        const e = de(id);
        comentario(e, cual);
        e.comentarios = e.comentarios.filter((c) => c.id !== cual);
        if (e.fijado === cual) e.fijado = null;
      }),
    callarEnVivo: (id, cual) =>
      intentar(() => {
        const e = de(id);
        e.callados.add(comentario(e, cual).alias);
      }),
    motivosReporteVivo: () => esperar(MOTIVOS_REPORTE_VIVO.map((m) => ({ ...m }))),
    reportarComentarioVivo: (id, cual) =>
      intentar(() => {
        comentario(de(id), cual);
      }),
    mostrarGrabacionVivo: (id, visible) =>
      intentar(() => {
        const e = de(id);
        if (e.ultimo?.grabacion) e.ultimo = { ...e.ultimo, grabacion: { ...e.ultimo.grabacion, visible } };
        return vista(id);
      }),
  };
}
