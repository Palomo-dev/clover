/** Entrega de un combo: qué dice cada premio, en qué orden salen y qué sigue. */
import { formatearFecha, type EntregaPremio, type Rifa } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { conArticulo, deEse, enMayuscula, enumerar, esFemenino, nombreCorto } from '../f5/combo';

type Tono = 'activa' | 'exito' | 'pendiente' | 'neutra' | 'alerta';

const dia = (iso: string | undefined) => (iso ? formatearFecha(iso.slice(0, 10)) : '');
/** «09:00» → «9:00» y «09:00-12:00» → «9:00 a 12:00». */
export const horaCorta = (h: string | undefined) => (h ?? '').split('-').map((x) => x.trim().replace(/^0(?=\d:)/, '')).filter(Boolean).join(' a ');

/** El último lugar de la dirección: «Sede…, Medellín» → «Medellín». */
const ciudadDe = (lugar: string | undefined) => (lugar ?? '').split(',').map((x) => x.trim()).filter(Boolean).pop() ?? '';

export const rutaPremio = (rifaId: string, premioId: string) => `/rifas/${encodeURIComponent(rifaId)}/entrega?premio=${encodeURIComponent(premioId)}`;

export function detallePremio(p: EntregaPremio): string {
  const entregado = dia(p.acta ?? p.validada);
  switch (p.estado) {
    case 'validada':
      return p.tipo === 'vivienda' ? `Llaves entregadas el ${entregado}` : `${esFemenino(p) ? 'Entregada' : 'Entregado'} el ${entregado}`;
    case 'acta_en_revision':
      return p.acta ? `Acta del ${dia(p.acta)}` : 'Clover la está revisando';
    case 'por_corregir':
      return 'Clover pide un cambio';
    case 'cita_acordada':
      if (!p.cita) return `Máximo el ${dia(p.vence)}`;
      return [dia(p.cita.fecha), horaCorta(p.cita.franja)].filter(Boolean).join(' · ') + (ciudadDe(p.cita.lugar) ? ` en ${ciudadDe(p.cita.lugar)}` : '');
    case 'en_escritura':
      return p.citaNotaria ? `Notaría el ${dia(p.citaNotaria.fecha)} · ${horaCorta(p.citaNotaria.hora)}` : 'Falta la cita en la notaría';
    case 'en_registro':
      return 'Falta el certificado nuevo';
    case 'atrasado':
      return `Venció el ${dia(p.vence)}`;
    case 'prescrito':
      return 'Pasó el plazo para reclamarlo';
    default:
      return p.vence ? `Máximo el ${dia(p.vence)}` : 'Sin fecha';
  }
}

export function etiquetaPremio(p: EntregaPremio): { tono: Tono; icono?: NombreIcono; texto: string } {
  switch (p.estado) {
    case 'validada':
      return { tono: 'exito', icono: 'check', texto: p.estadoTexto };
    case 'por_corregir':
      return { tono: 'alerta', texto: p.estadoTexto };
    case 'acta_en_revision':
    case 'en_escritura':
    case 'en_registro':
    case 'espera_identidad':
    case 'prescrito':
      return { tono: 'neutra', icono: 'reloj', texto: p.estadoTexto };
    case 'atrasado':
      return { tono: 'activa', icono: 'reloj', texto: p.estadoTexto };
    case 'por_coordinar':
      return { tono: 'activa', icono: 'fecha', texto: p.tipo !== 'vivienda' ? p.estadoTexto : p.citaNotaria ? 'Coordinar las llaves' : 'Pedir cita en notaría' };
    default:
      return { tono: 'activa', icono: 'fecha', texto: p.estadoTexto };
  }
}

const listo = (p: EntregaPremio) => p.estado === 'validada';

/** Primero lo entregado y después lo que vence antes; con el mismo plazo, lo más sencillo. */
export const enOrden = (premios: readonly EntregaPremio[]) =>
  [...premios].sort((a, b) => Number(listo(b)) - Number(listo(a)) || (a.vence ?? '').localeCompare(b.vence ?? '') || a.valor - b.valor);

const URGENCIA: Partial<Record<EntregaPremio['estado'], number>> = { atrasado: 0, por_corregir: 1, cita_acordada: 2, por_coordinar: 3, en_escritura: 4, en_registro: 4 };

/** El botón de la página: el premio que más apura y lo que toca hacer con él. */
export function loQueSigue(premios: readonly EntregaPremio[]): { premio: EntregaPremio; texto: string; urgente: boolean } | null {
  const peso = (p: EntregaPremio) => (URGENCIA[p.estado] ?? 9) + (p.tipo === 'vivienda' ? 0.5 : 0);
  const p = enOrden(premios).filter((x) => x.estado in URGENCIA).sort((a, b) => peso(a) - peso(b))[0];
  if (!p) return null;
  const texto =
    p.estado === 'atrasado'
      ? `Entregar ${conArticulo(p)} ahora`
      : p.estado === 'por_corregir'
        ? `Corregir el acta ${deEse(p)}`
        : p.estado === 'cita_acordada'
          ? `Hacer el acta ${deEse(p)}`
          : p.tipo === 'vivienda' && !(p.estado === 'por_coordinar' && p.citaNotaria)
            ? `Seguir con ${conArticulo(p)}`
            : `Coordinar ${conArticulo(p)}`;
  return { premio: p, texto, urgente: p.estado === 'atrasado' };
}

/** «Moto y carro: 30 días», «Apartamento: 90 días»: los plazos, juntando los premios que vencen el mismo día. */
export function plazosPorDia(premios: readonly EntregaPremio[], fechaSorteo: string): { titulo: string; detalle: string }[] {
  const porDia = new Map<string, EntregaPremio[]>();
  for (const p of enOrden(premios).sort((a, b) => (a.vence ?? '').localeCompare(b.vence ?? '') || a.valor - b.valor)) {
    const d = p.vence?.slice(0, 10);
    if (d) porDia.set(d, [...(porDia.get(d) ?? []), p]);
  }
  return [...porDia].map(([d, lista]) => ({
    titulo: `${enMayuscula(enumerar(lista.map(nombreCorto)))}: ${diasEntre(fechaSorteo, d)} días`,
    detalle: `Hasta el ${formatearFecha(d)}`,
  }));
}

export const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(`${hasta.slice(0, 10)}T12:00:00Z`) - Date.parse(`${desde.slice(0, 10)}T12:00:00Z`)) / 86_400_000);

/** Quién responde si no se entrega: la aseguradora con póliza; Clover con su respaldo. */
export const quienResponde = (rifa: Pick<Rifa, 'nivelGarantias'>) => (rifa.nivelGarantias === 'verificada' ? 'Clover' : 'la aseguradora');
