/**
 * Parámetros de la compra que manda la norma de Coljuegos (plan `docs/coljuegos/PLAN.md`, bloque a) y los textos
 * para mostrarlos. Las pantallas los leen con `repositorio.parametros()` y no escriben plazos a mano.
 */
import {
  MEDIOS_PAGO,
  type CodigoColjuegosPago,
  type MedioPago,
  type MedioPagoNorma,
  type ParametrosCompra,
  type ReglaCierreVentas,
} from '../tipos';

/**
 * Códigos de la norma propuestos para cada medio (A-12; los confirma el operador): PSE → BC; Nequi y Daviplata → IN.
 * La tarjeta va como CR (crédito); una débito sería IN, pero la app no distingue la tarjeta: lo dice la pasarela.
 */
export const CODIGOS_COLJUEGOS_PROPUESTOS: Record<MedioPago, CodigoColjuegosPago> = {
  pse: 'BC',
  tarjeta: 'CR',
  nequi: 'IN',
  daviplata: 'IN',
};

/** Medios de pago del dominio con su nombre y, si se pide, el código propuesto de la norma. */
export function mediosPagoNorma(codigos: readonly MedioPago[] = ['pse', 'tarjeta', 'nequi', 'daviplata'], conCodigo = true): MedioPagoNorma[] {
  return codigos.map((codigo) => ({
    codigo,
    nombre: MEDIOS_PAGO[codigo],
    ...(conCodigo ? { codigoColjuegos: CODIGOS_COLJUEGOS_PROPUESTOS[codigo] } : {}),
  }));
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Puntos básicos en porcentaje para mostrar: 1400 → «14 %», 290 → «2,9 %». */
export function porcentajeDePb(pb: number): string {
  return `${String(Math.round(pb) / 100).replace('.', ',')} %`;
}

/** «un día hábil antes del sorteo», «3 horas antes del sorteo». */
export function textoCierreVentas(c: ReglaCierreVentas): string {
  if (c.regla === 'dia_habil_anterior') return `un día hábil antes del sorteo${c.hora ? `, a las ${c.hora}` : ''}`;
  return `${plural(c.horasAntes ?? 0, 'hora', 'horas')} antes del sorteo`;
}

/** Textos listos para mostrar de los parámetros. */
export function textosParametros(p: Omit<ParametrosCompra, 'textos'>): ParametrosCompra['textos'] {
  const reclamo = p.plazoReclamoPremio;
  return {
    reserva: plural(p.reservaMinutos, 'minuto', 'minutos'),
    plazoReclamo:
      reclamo.unidad === 'meses'
        ? reclamo.cantidad === 12
          ? 'un año'
          : plural(reclamo.cantidad, 'mes', 'meses')
        : plural(reclamo.cantidad, 'día', 'días'),
    cierreVentas: textoCierreVentas(p.cierreVentas),
    actualizacionJugador: plural(p.actualizacionJugadorMeses, 'mes', 'meses'),
    ...(p.derechosExplotacionPb !== undefined ? { derechosExplotacion: porcentajeDePb(p.derechosExplotacionPb) } : {}),
    ...(p.premioMinimoPb !== undefined ? { premioMinimo: porcentajeDePb(p.premioMinimoPb) } : {}),
    ...(p.retencionIdentidadMeses !== undefined ? { retencionIdentidad: plural(p.retencionIdentidadMeses, 'mes', 'meses') } : {}),
  };
}

/** Completa los textos de unos parámetros. */
export function conTextos(p: Omit<ParametrosCompra, 'textos'>): ParametrosCompra {
  return { ...p, textos: textosParametros(p) };
}

/**
 * Los valores de la norma (Coljuegos, abril de 2025): reserva de 10 minutos (§3.3.2, A-03), premio reclamable
 * durante un año (§3.3.4, A-02), cierre de ventas un día hábil antes del sorteo (§2 y §3.3.2.1, A-01), 18 años
 * (A-04), confirmación de los datos cada 12 meses, ubicación y sesión única (§3.3.2.1).
 */
export function parametrosNorma(): ParametrosCompra {
  return conTextos({
    reservaMinutos: 10,
    plazoReclamoPremio: { cantidad: 12, unidad: 'meses' },
    cierreVentas: { regla: 'dia_habil_anterior' },
    edadMinima: 18,
    actualizacionJugadorMeses: 12,
    registroAntesDeComprar: true,
    ubicacionRequerida: true,
    sesionUnica: true,
    maximoNumerosPorCompra: 10,
    mediosPago: mediosPagoNorma(),
    franjasEntrega: ['Entre 09:00 y 12:00', 'Entre 12:00 y 15:00', 'Entre 15:00 y 18:00'],
    derechosExplotacionPb: 1400,
    premioMinimoPb: 4000,
    retencionIdentidadMeses: 6,
  });
}

/** «09:00-12:00» → «Entre 09:00 y 12:00»; deja igual lo que ya está en palabras. */
export function franjaEnPalabras(franja: string): string {
  const m = /^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/.exec(franja.trim());
  return m ? `Entre ${m[1]} y ${m[2]}` : franja;
}

/** «Entre 09:00 y 12:00» → «09:00-12:00» (la forma de la API); deja igual lo que no tenga dos horas. */
export function franjaApi(franja: string): string {
  const [desde, hasta] = franja.match(/\d{1,2}:\d{2}/g) ?? [];
  if (!desde || !hasta) return franja.trim();
  return `${desde.padStart(5, '0')}-${hasta.padStart(5, '0')}`;
}
