import type { InstanteISO } from '../tipos';

/** El dibujo del aviso, con el nombre que le da el servidor. La app elige su ícono; lo desconocido va como «campana». */
export type IconoAviso = 'boleto' | 'alerta' | 'reloj' | 'campana' | 'corona' | 'regalo' | 'plata' | 'cadena' | 'chat' | 'video' | 'persona' | 'escudo';

export interface AvisoRecibido {
  id: string;
  /** «venta», «pregunta», «revision_rifa»… */
  tipo: string;
  icono: IconoAviso;
  titulo: string;
  detalle: string;
  leido: boolean;
  instante: InstanteISO;
  /** A dónde lleva. `null`: el aviso solo se lee. */
  enlace: { pantalla: string; ruta: string; datos: Record<string, string> } | null;
}

/** Qué avisos salen al celular y al correo. Los de pagos y seguridad siempre llegan. */
export interface PreferenciasAvisos {
  mensajes: boolean;
  preguntas: boolean;
  revisiones: boolean;
  resumenVentas: boolean;
  sorteoEntrega: boolean;
}

export interface ServiciosAvisos {
  /** Los más nuevos primero. `total`: cuántos hay guardados. */
  listarAvisos(cuantos?: number): Promise<{ avisos: AvisoRecibido[]; total: number }>;
  contarAvisosSinLeer(): Promise<number>;
  /** Sin `id`, todos. */
  marcarAvisosLeidos(id?: string): Promise<void>;
  obtenerPreferenciasAvisos(): Promise<PreferenciasAvisos>;
  /** Solo lo que cambia. Devuelve cómo quedaron todas. */
  guardarPreferenciasAvisos(cambios: Partial<PreferenciasAvisos>): Promise<PreferenciasAvisos>;
}
