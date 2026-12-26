/**
 * Direcciones cortas de los códigos QR impresos en los documentos (`docs/documentos.md`).
 * Un documento ya impreso no se puede corregir: estas direcciones no se cambian ni se quitan.
 *
 * - `/v/CLV-0427-7KQ2` · comprobar un boleto (también `/verificador/CLV-0427-7KQ2?h=…`, el QR que muestran las apps)
 * - `/r/rf-00142` · la rifa (también con su enlace propio, `/r/mt-03`)
 * - `/s/rf-00142` · el sorteo y su prueba
 * - `/rc/00142` · el respaldo de entrega
 */
const RIFA = /^rf-\d+$/i;

const limpio = (codigo: string) => encodeURIComponent(RIFA.test(codigo) ? codigo.toUpperCase() : codigo);

export const DESTINO_QR = {
  v: (codigo: string) => `/verificar?codigo=${encodeURIComponent(codigo.toUpperCase())}`,
  r: (codigo: string) => `/rifas/${limpio(codigo)}`,
  s: (codigo: string) => `/rifas/${limpio(codigo)}/sorteo`,
  rc: (codigo: string) => `/verificar?codigo=RC-${encodeURIComponent(codigo.toUpperCase())}`,
} as const;
