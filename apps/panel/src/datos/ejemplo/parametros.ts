/**
 * Parámetros de ejemplo: los de `GET /parametros` con los cambios del bloque (a) de
 * docs/coljuegos/PLAN.md ya aplicados (A-01, A-02, A-14, A-16, A-19, A-21). Las pantallas no
 * escriben plazos ni porcentajes: los leen de aquí (o de la API) con `repo.parametros()`.
 */
import type { Festivo, Parametros } from "../tipos/comun";

const ley = (referencia: string) => ({ fuente: "ley" as const, referencia });

export const PARAMETROS_EJEMPLO: Parametros = {
  cierre_ventas_regla: { clave: "cierre_ventas_regla", valor: "dia_habil_anterior", texto: "El día hábil anterior al sorteo", ...ley("Coljuegos 2025 §2, pp. 20–21; §3.3.2.1, p. 33") },
  cierre_ventas_hora: { clave: "cierre_ventas_hora", valor: "23:00", texto: "A las 23:00", ...ley("Coljuegos 2025 §2, pp. 20–21") },
  dias_minimos_sorteo: { clave: "dias_minimos_sorteo", valor: 30, texto: "30 días desde la solicitud", ...ley("Coljuegos 2025, RQ-006, RQ-087, RQ-091") },
  plazo_reclamo_premio_meses: { clave: "plazo_reclamo_premio_meses", valor: 12, texto: "1 año", ...ley("Coljuegos 2025 §3.3.4, p. 37") },
  declaracion_jurada_dias_habiles: { clave: "declaracion_jurada_dias_habiles", valor: 5, texto: "5 días hábiles", ...ley("Coljuegos 2025, RQ-144, RQ-145") },
  plazo_entrega_dias: { clave: "plazo_entrega_dias", valor: 30, fuente: "supuesto", texto: "30 días" },
  reserva_minutos: { clave: "reserva_minutos", valor: 10, texto: "10 minutos", ...ley("Coljuegos 2025 §3.3.2, p. 30; §6.1, p. 44") },
  derechos_explotacion_pb: { clave: "derechos_explotacion_pb", valor: 1400, texto: "14 %", ...ley("Ley 643 de 2001") },
  premio_minimo_pb: { clave: "premio_minimo_pb", valor: 4000, texto: "40 %", ...ley("Decreto de rifas") }, // Solo las autorizadas.
  premio_minimo_verificada_pb: { clave: "premio_minimo_verificada_pb", valor: 3000, fuente: "supuesto", texto: "30 %" }, // Verificada por Clover: regla propia.
  gastos_administracion_pb: { clave: "gastos_administracion_pb", valor: 100, texto: "1 % de los derechos", ...ley("Coljuegos 2025, RQ-094, RQ-127") },
  timbre_pb: { clave: "timbre_pb", valor: 100, texto: "1 % de los derechos", ...ley("Coljuegos 2025, RQ-094, RQ-127") },
  timbre_umbral_uvt: { clave: "timbre_umbral_uvt", valor: 6000, texto: "6.000 UVT", ...ley("Coljuegos 2025, RQ-127") },
  comision_plataforma_pb: { clave: "comision_plataforma_pb", valor: 800, fuente: "supuesto", texto: "8 %" },
  pasarela_pb: { clave: "pasarela_pb", valor: 290, fuente: "supuesto", texto: "2,9 %" },
  umbral_doble_aprobacion: { clave: "umbral_doble_aprobacion", valor: 20000000, fuente: "supuesto", texto: "$ 20.000.000" },
  ventas_suspendidas: { clave: "ventas_suspendidas", valor: false, texto: "Ventas activas", ...ley("Coljuegos 2025, RQ-125, RQ-064") },
  // Transparencia (docs/coljuegos/PLAN-transparencia.md §1): esperas entre reintentos del sello y aviso de demora.
  sellado_espera_minutos: { clave: "sellado_espera_minutos", valor: [10, 20, 30, 60].map(String), fuente: "supuesto", texto: "10, 20, 30 y 60 minutos" },
  sellado_aviso_horas: { clave: "sellado_aviso_horas", valor: 24, fuente: "supuesto", texto: "24 horas" },
  regla_ganador_no_vendido: { clave: "regla_ganador_no_vendido", valor: "solicitar_reprogramacion", texto: "Próximo a reprogramar", ...ley("Coljuegos 2025, RQ-134, RQ-141") },
};

/** Festivos de Colombia 2026 y 2027 (copiados de `GET /calendario/festivos` de la API). */
export const FESTIVOS_EJEMPLO: Festivo[] = [
  { fecha: "2026-01-01", nombre: "Año Nuevo" },
  { fecha: "2026-01-12", nombre: "Reyes Magos" },
  { fecha: "2026-03-23", nombre: "San José" },
  { fecha: "2026-04-02", nombre: "Jueves Santo" },
  { fecha: "2026-04-03", nombre: "Viernes Santo" },
  { fecha: "2026-05-01", nombre: "Día del Trabajo" },
  { fecha: "2026-05-18", nombre: "Ascensión del Señor" },
  { fecha: "2026-06-08", nombre: "Corpus Christi" },
  { fecha: "2026-06-15", nombre: "Sagrado Corazón" },
  { fecha: "2026-06-29", nombre: "San Pedro y San Pablo" },
  { fecha: "2026-07-20", nombre: "Independencia" },
  { fecha: "2026-08-07", nombre: "Batalla de Boyacá" },
  { fecha: "2026-08-17", nombre: "Asunción de la Virgen" },
  { fecha: "2026-10-12", nombre: "Día de la Raza" },
  { fecha: "2026-11-02", nombre: "Todos los Santos" },
  { fecha: "2026-11-16", nombre: "Independencia de Cartagena" },
  { fecha: "2026-12-08", nombre: "Inmaculada Concepción" },
  { fecha: "2026-12-25", nombre: "Navidad" },
  { fecha: "2027-01-01", nombre: "Año Nuevo" },
  { fecha: "2027-01-11", nombre: "Reyes Magos" },
  { fecha: "2027-03-22", nombre: "San José" },
  { fecha: "2027-03-25", nombre: "Jueves Santo" },
  { fecha: "2027-03-26", nombre: "Viernes Santo" },
  { fecha: "2027-05-01", nombre: "Día del Trabajo" },
  { fecha: "2027-05-10", nombre: "Ascensión del Señor" },
  { fecha: "2027-05-31", nombre: "Corpus Christi" },
  { fecha: "2027-06-07", nombre: "Sagrado Corazón" },
  { fecha: "2027-07-05", nombre: "San Pedro y San Pablo" },
  { fecha: "2027-07-20", nombre: "Independencia" },
  { fecha: "2027-08-07", nombre: "Batalla de Boyacá" },
  { fecha: "2027-08-16", nombre: "Asunción de la Virgen" },
  { fecha: "2027-10-18", nombre: "Día de la Raza" },
  { fecha: "2027-11-01", nombre: "Todos los Santos" },
  { fecha: "2027-11-15", nombre: "Independencia de Cartagena" },
  { fecha: "2027-12-08", nombre: "Inmaculada Concepción" },
  { fecha: "2027-12-25", nombre: "Navidad" },
];
