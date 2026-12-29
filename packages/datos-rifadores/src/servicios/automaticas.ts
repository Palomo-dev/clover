/** R28 · lo que contestó el asistente en todas las rifas, y reportar una respuesta. */
import type { RegistroAutomatico } from '../tipos';

export interface RespuestaAutomatica extends RegistroAutomatico {
  /** Para abrirla o contestar uno mismo. `null`: ya no está. */
  conversacionId: string | null;
  /** «Fecha del sorteo»… */
  tema?: string;
  /** «Pasada a ti», «Esperando tu respuesta»… */
  estadoTexto: string;
  /** Por qué no la contestó: «El asistente no la contestó: es un pago por fuera de Clover.» */
  porQue?: string;
  puedesReportarla: boolean;
  reportada: boolean;
}

export const MOTIVOS_REPORTE_AUTOMATICA = {
  dato_equivocado: 'El dato no es correcto',
  no_respondio: 'No contestó lo que preguntaron',
  tono: 'El tono no es bueno',
  no_debia: 'No debía contestar eso',
} as const;
export type MotivoReporteAutomatica = keyof typeof MOTIVOS_REPORTE_AUTOMATICA;

export interface ServiciosAutomaticas {
  /** Las últimas 100, de todas las rifas y la más nueva primero. */
  listarRespuestasAutomaticas(): Promise<RespuestaAutomatica[]>;
  /** En cuántas de sus rifas en venta están encendidas. */
  contarAutomaticas(): Promise<number>;
  reportarRespuestaAutomatica(id: string, motivo: MotivoReporteAutomatica, detalle?: string): Promise<void>;
}
