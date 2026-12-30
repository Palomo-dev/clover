/** Respaldo de entrega después de publicar: el certificado, el caso cuando Clover responde y el verificador público. */
import type { InstanteISO, Pesos } from '../tipos';

/** Lo que cualquiera puede comprobar con el código (`goclover.app/rc/00142`). Nunca trae datos de quien ganó. */
export interface CertificadoRespaldo {
  codigo: string;
  estado: 'activo' | 'en_uso' | 'cerrado' | 'anulado';
  estadoTexto: string;
  rifaId: string;
  premio: string;
  rifador?: string;
  cubreHasta: Pesos;
  diasEntrega: number;
  emitido: InstanteISO;
  /** Lo que el certificado no reemplaza; se muestra tal como llega. */
  aviso: string;
  /** Sin `https://`. */
  enlace: string;
}

export type EstadoCasoRespaldo = 'por_llamar' | 'por_cotizar' | 'espera_ganador' | 'por_aprobar' | 'compra_aprobada' | 'entregado' | 'cancelado';

/** Quien ganó pidió que Clover responda. */
export interface CasoRespaldoRifa {
  codigo: string;
  premio?: string;
  estado: EstadoCasoRespaldo;
  pedido: InstanteISO;
  /** Desde que se aprueba la compra. */
  cuenta?: { compra: Pesos; deTusVentas: Pesos; teCobramos: Pesos; pagaste: Pesos; debes: Pesos };
}

export interface RespaldoDeRifa {
  rifaId: string;
  codigo: string;
  /** `pendiente` y `firmado`: todavía no se publica. */
  estado: 'pendiente' | 'firmado' | 'activo' | 'por_vencer' | 'en_uso' | 'compra_aprobada' | 'entregado_por_clover' | 'cerrado' | 'anulado';
  estadoTexto: string;
  /** Hasta cuándo puedes entregar tú, mientras corre el plazo. */
  entregarHasta?: InstanteISO;
  compromiso: { texto: string; firmante?: string; firmado?: InstanteISO };
  casos: CasoRespaldoRifa[];
  /** Desde que se publica. Con la póliza de una aseguradora no hay certificado. */
  certificado?: CertificadoRespaldo;
}

export interface ServiciosRespaldo {
  /** `null`: la rifa lleva la póliza de una aseguradora. */
  respaldoDeRifa: (rifaId: string) => Promise<RespaldoDeRifa | null>;
  /** Sin sesión. Lanza `RESPALDO_NO_EXISTE` si el código no es de Clover. */
  verificarRespaldo: (codigo: string) => Promise<CertificadoRespaldo>;
  /** El PDF del certificado. `null` en el ejemplo. */
  documentoRespaldo: (codigo: string) => Promise<Blob | null>;
}

/** Cuántos de los cinco pasos del caso ya pasaron. */
export function pasosDelCaso(c: CasoRespaldoRifa): number {
  if (c.estado === 'por_llamar') return 1;
  if (c.estado === 'entregado') return c.cuenta && c.cuenta.debes > 0 ? 4 : 5;
  return c.estado === 'compra_aprobada' ? 3 : 2;
}
