/**
 * El en vivo en el repositorio de ejemplo. `escenas` pone cada rifa en un momento concreto para mirar su pantalla; sin
 * nada, una está al aire y otra sale el sábado.
 */
import { ErrorDatos } from '../repositorio';
import type { Comprador, Id, Rifa, Rifador } from '../tipos';
import { LARGO_COMENTARIO_VIVO, type ComentarioVivo, type GrabacionVivo, type MetodosVivo, type MotivoReporteVivo, type PulsoVivo, type RifadorVivo, type RifaVivo } from '../vivo';

export type EscenaVivo = 'en_vivo' | 'reconectando' | 'programado' | 'terminado' | 'cortado' | 'nada';

export const ESCENAS_VIVO: readonly EscenaVivo[] = ['en_vivo', 'reconectando', 'programado', 'terminado', 'cortado', 'nada'];

export interface OpcionesVivoEjemplo {
  escenas?: Record<Id, EscenaVivo>;
  /** Señal que se ve al aire. Sin ella, todavía no llega el video. */
  video?: string;
  /** El último dejó grabación a la vista. */
  grabacion?: GrabacionVivo;
}

interface Dependencias {
  ahora: () => Date;
  pausa: () => Promise<void>;
  haySesion: () => boolean;
  exigirSesion: () => void;
  comprador: () => Comprador;
  rifa: (id: Id) => Rifa | undefined;
  rifador: (id: Id) => Rifador | undefined;
  opciones: OpcionesVivoEjemplo;
}

const ESCENAS: Record<Id, EscenaVivo> = { 'moto-yamaha-mt03': 'en_vivo', 'portatil-14': 'programado' };

const MOTIVOS: MotivoReporteVivo[] = [
  { codigo: 'pago_por_fuera', texto: 'Pide que le paguen por fuera de Clover' },
  { codigo: 'premio_distinto', texto: 'El premio no es el que dice la rifa' },
  { codigo: 'ofende', texto: 'Ofende o amenaza' },
  { codigo: 'no_deberia', texto: 'Muestra algo que no debería' },
  { codigo: 'otro', texto: 'Otra cosa' },
];

const DIA = 86_400_000;

/** El próximo sábado a las 7:00 p. m. de Colombia. */
function sabado(hoy: Date): string {
  const colombia = new Date(hoy.getTime() - 5 * 3_600_000);
  const faltan = (6 - colombia.getUTCDay() + 7) % 7 || 7;
  const d = new Date(colombia.getTime() + faltan * DIA);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 24)).toISOString();
}

export function crearVivoEjemplo(d: Dependencias): MetodosVivo {
  const escenas = d.opciones.escenas ?? ESCENAS;
  const comentarios = new Map<Id, ComentarioVivo[]>();
  const recordados = new Set<Id>();
  const gustados = new Set<Id>();
  let siguiente = 100;

  const buscar = (id: Id): { rifa: Rifa; rifador: Rifador } => {
    const rifa = d.rifa(id);
    const rifador = rifa && d.rifador(rifa.rifadorId);
    if (!rifa || !rifador) throw new ErrorDatos('no_encontrado', 'No encontramos esa rifa.');
    return { rifa, rifador };
  };
  const escena = (id: Id): EscenaVivo => escenas[id] ?? 'nada';
  const alAire = (id: Id) => escena(id) === 'en_vivo' || escena(id) === 'reconectando';
  const exigirAlAire = (id: Id) => {
    buscar(id);
    if (!alAire(id)) throw new ErrorDatos('paso_no_disponible', 'Ese en vivo ya no está abierto.');
  };

  const rifadorVivo = (r: Rifador): RifadorVivo => ({ id: r.id, nombre: r.nombre, verificado: r.verificado, ...(r.foto ? { foto: r.foto } : {}) });
  const rifaVivo = (r: Rifa): RifaVivo => ({
    id: r.id,
    nombre: r.nombre,
    ...(r.portada ? { foto: r.portada } : {}),
    precioBoleto: r.precioBoleto,
    compraMinima: r.compraMinima ?? 1,
    disponibles: Math.max(0, r.cantidadBoletos - r.vendidos - r.reservados),
    vendidos: r.vendidos,
    fechaSorteo: r.fechaSorteo,
    enVenta: r.estado === 'en_venta',
  });
  const comentariosDe = (id: Id): ComentarioVivo[] => {
    const ya = comentarios.get(id);
    if (ya) return ya;
    const { rifador } = buscar(id);
    const en = d.ahora().toISOString();
    const de = (n: number, autor: ComentarioVivo['autor'], alias: string, texto: string): ComentarioVivo => ({ id: String(n), autor, alias, texto, en });
    const lista = [
      de(1, 'comprador', 'andres.m', '¡Qué belleza de moto!'),
      de(2, 'comprador', 'laura.r', '¿Se entrega con papeles?'),
      { ...de(3, 'rifador', rifador.nombre, 'Sí, a tu nombre y sin costo.'), respondeA: '2' },
      de(4, 'comprador', 'camilo_88', 'Ya tengo mi boleto'),
    ];
    comentarios.set(id, lista);
    return lista;
  };
  const pulso = (id: Id): PulsoVivo => {
    const { rifa } = buscar(id);
    const e = escena(id);
    if (!alAire(id)) return { enVivo: false, estado: e === 'terminado' || e === 'cortado' ? e : 'nada' };
    return {
      enVivo: true,
      estado: e === 'reconectando' ? 'reconectando' : 'en_vivo',
      inicio: new Date(d.ahora().getTime() - 12 * 60_000).toISOString(),
      ...(d.opciones.video ? { video: d.opciones.video } : {}),
      llegaVideo: Boolean(d.opciones.video) && e === 'en_vivo',
      conectados: 128,
      meGusta: 842 + (gustados.has(id) ? 1 : 0),
      vendidos: rifa.vendidos,
      disponibles: rifaVivo(rifa).disponibles,
      enVenta: rifaVivo(rifa).enVenta,
      comentarios: comentariosDe(id).slice(-50),
    };
  };

  return {
    async enVivos() {
      await d.pausa();
      const filas = Object.keys(escenas).flatMap((id) => {
        const rifa = d.rifa(id);
        const rifador = rifa && d.rifador(rifa.rifadorId);
        return rifa && rifador && rifa.estado === 'en_venta' ? [{ id, rifa, rifador }] : [];
      });
      const fila = (x: (typeof filas)[number]) => ({ rifa: { id: x.rifa.id, nombre: x.rifa.nombre, ...(x.rifa.portada ? { foto: x.rifa.portada } : {}) }, rifador: rifadorVivo(x.rifador) });
      return {
        ahora: filas.filter((x) => alAire(x.id)).map((x) => ({ ...fila(x), conectados: 128 })),
        proximos: filas.filter((x) => escena(x.id) === 'programado').map((x) => ({ ...fila(x), programadoPara: sabado(d.ahora()), ...(d.haySesion() ? { recordar: recordados.has(x.id) } : {}) })),
      };
    },
    async enVivo(id) {
      await d.pausa();
      const { rifa, rifador } = buscar(id);
      return {
        rifa: rifaVivo(rifa),
        rifador: rifadorVivo(rifador),
        ...(escena(id) === 'programado' ? { programadoPara: sabado(d.ahora()) } : {}),
        ...(d.opciones.grabacion ? { anterior: d.opciones.grabacion } : {}),
        ahora: pulso(id),
        ...(d.haySesion()
          ? { mio: { sigue: d.comprador().siguiendo.includes(rifador.id), meGusta: gustados.has(id), recordar: recordados.has(id), puedeComentar: true, esMio: false } }
          : {}),
        motivosReporte: MOTIVOS,
      };
    },
    async mioEnVivo(id) {
      await d.pausa();
      d.exigirSesion();
      return { sigue: d.comprador().siguiendo.includes(buscar(id).rifador.id), meGusta: gustados.has(id), recordar: recordados.has(id), puedeComentar: true, esMio: false };
    },
    async pulsoEnVivo(id) {
      await d.pausa();
      return pulso(id);
    },
    async presenciaEnVivo() {
      await d.pausa();
    },
    async comentarEnVivo(id, texto) {
      await d.pausa();
      d.exigirSesion();
      exigirAlAire(id);
      const limpio = texto.trim();
      if (!limpio) throw new ErrorDatos('desconocido', 'Escribe un comentario.');
      if (limpio.length > LARGO_COMENTARIO_VIVO) throw new ErrorDatos('desconocido', `Escribe máximo ${LARGO_COMENTARIO_VIVO} caracteres.`);
      const nuevo: ComentarioVivo = { id: String((siguiente += 1)), autor: 'comprador', alias: d.comprador().alias, texto: limpio, en: d.ahora().toISOString() };
      comentarios.set(id, [...comentariosDe(id), nuevo]);
      return { id: nuevo.id };
    },
    async quitarComentarioEnVivo(id, comentarioId) {
      await d.pausa();
      d.exigirSesion();
      comentarios.set(id, comentariosDe(id).filter((c) => c.id !== comentarioId));
    },
    async meGustaEnVivo(id) {
      await d.pausa();
      d.exigirSesion();
      exigirAlAire(id);
      gustados.add(id);
      return 843;
    },
    async recordarEnVivo(id, activar) {
      await d.pausa();
      d.exigirSesion();
      buscar(id);
      if (escena(id) !== 'programado') throw new ErrorDatos('paso_no_disponible', 'Ese en vivo ya no está programado.');
      if (activar) recordados.add(id);
      else recordados.delete(id);
    },
    async reportarEnVivo(id, reporte) {
      await d.pausa();
      d.exigirSesion();
      exigirAlAire(id);
      if (!MOTIVOS.some((m) => m.codigo === reporte.motivo)) throw new ErrorDatos('desconocido', 'Elige qué está pasando.');
    },
  };
}
