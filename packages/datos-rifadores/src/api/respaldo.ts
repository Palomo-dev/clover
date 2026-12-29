/** Respaldo de entrega contra la API: el del rifador, el público y su PDF. */
import { ErrorRepositorio } from '../repositorio';
import type { CasoRespaldoRifa, CertificadoRespaldo, RespaldoDeRifa, ServiciosRespaldo } from '../servicios/respaldo';
import type { ContextoApi } from './contexto';
import { enBogota } from './fechas';

export interface RespaldoPublicoApi {
  codigo: string;
  estado: CertificadoRespaldo['estado'];
  estado_texto: string;
  emitido: string;
  rifa: { codigo: string; premio: string | null; premios: string[] };
  rifador: string | null;
  cubre_hasta: number;
  dias_entrega: number;
  aviso: string;
  enlace: string;
}

export interface RespaldoRifadorApi {
  codigo: string;
  rifa_codigo: string;
  estado: RespaldoDeRifa['estado'];
  estado_texto: string;
  cumple: 'poliza' | 'respaldo' | null;
  vence_entrega: string | null;
  compromiso: { texto: string; firmante: string | null; firmado_en: string | null };
  enlace: string | null;
  casos: { codigo: string; premio: string | null; estado: CasoRespaldoRifa['estado']; pedido_en: string; valor_compra: number | null; de_tus_ventas: number; te_cobramos: number; pagaste: number; debes: number }[];
}

export const certificadoDesdeApi = (r: RespaldoPublicoApi): CertificadoRespaldo => ({
  codigo: r.codigo,
  estado: r.estado,
  estadoTexto: r.estado_texto,
  rifaId: r.rifa.codigo,
  premio: r.rifa.premio ?? r.rifa.premios.join(' + '),
  ...(r.rifador ? { rifador: r.rifador } : {}),
  cubreHasta: r.cubre_hasta,
  diasEntrega: r.dias_entrega,
  emitido: enBogota(r.emitido).instante,
  aviso: r.aviso,
  enlace: r.enlace.replace(/^https?:\/\//, ''),
});

export const respaldoRifaDesdeApi = (r: RespaldoRifadorApi, certificado?: CertificadoRespaldo): RespaldoDeRifa => ({
  rifaId: r.rifa_codigo,
  codigo: r.codigo,
  estado: r.estado,
  estadoTexto: r.estado_texto,
  ...(r.vence_entrega ? { entregarHasta: enBogota(r.vence_entrega).instante } : {}),
  compromiso: { texto: r.compromiso.texto, ...(r.compromiso.firmante ? { firmante: r.compromiso.firmante } : {}), ...(r.compromiso.firmado_en ? { firmado: enBogota(r.compromiso.firmado_en).instante } : {}) },
  casos: r.casos.map((c) => ({
    codigo: c.codigo,
    ...(c.premio ? { premio: c.premio } : {}),
    estado: c.estado,
    pedido: enBogota(c.pedido_en).instante,
    ...(c.valor_compra === null ? {} : { cuenta: { compra: c.valor_compra, deTusVentas: c.de_tus_ventas, teCobramos: c.te_cobramos, pagaste: c.pagaste, debes: c.debes } }),
  })),
  ...(certificado ? { certificado } : {}),
});

export function crearRespaldoApi({ conSesion, pedir, pedirCrudo, rutaRifa }: ContextoApi): ServiciosRespaldo {
  const verificar = async (codigo: string) => certificadoDesdeApi(await pedir<RespaldoPublicoApi>(`/respaldos/${encodeURIComponent(codigo)}`));
  return {
    verificarRespaldo: verificar,
    respaldoDeRifa: async (rifaId) => {
      try {
        const r = await conSesion<RespaldoRifadorApi>(`${rutaRifa(rifaId)}/respaldo`);
        if (r.cumple === 'poliza') return null;
        return respaldoRifaDesdeApi(r, r.enlace ? await verificar(r.codigo) : undefined);
      } catch (e) {
        // `RESPALDO_NO_APLICA`: lleva la póliza de una aseguradora.
        if (e instanceof ErrorRepositorio && e.codigoApi === 'RESPALDO_NO_APLICA') return null;
        throw e;
      }
    },
    documentoRespaldo: async (codigo) => (await pedirCrudo(`/respaldos/${encodeURIComponent(codigo)}/documento.pdf`, { headers: { Accept: '*/*' } })).blob(),
  };
}
