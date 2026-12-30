/** Respaldo de entrega de ejemplo, después de publicar. La firma y el tope están en `respaldo.ts`. */
import { ErrorRepositorio } from '../repositorio';
import type { CertificadoRespaldo, RespaldoDeRifa, ServiciosRespaldo } from '../servicios/respaldo';
import type { Rifa } from '../tipos';
import type { ContextoEjemplo } from './contexto';

const ANTES = ['En revisión', 'Con observaciones', 'Aprobada', 'Rechazada'];
const numero = (id: string) => id.replace(/\D/g, '');

function certificado(rifa: Rifa, rifador: string): CertificadoRespaldo {
  const cerrado = rifa.estado === 'Premio entregado' || rifa.estado === 'Liquidada';
  return {
    codigo: `RC-${numero(rifa.id)}`,
    estado: cerrado ? 'cerrado' : 'activo',
    estadoTexto: cerrado ? 'Cerrado: premio entregado' : 'Activo',
    rifaId: rifa.id,
    premio: rifa.premio.nombre,
    rifador,
    cubreHasta: rifa.premio.valor,
    diasEntrega: 30,
    emitido: `${rifa.linea.find((h) => h.estado === 'En venta')?.fecha ?? '2026-11-20'}T09:41:00-05:00`,
    aviso: 'Este documento no reemplaza la autorización de un operador de juegos. Esta rifa no tiene todavía autorización de operador.',
    enlace: `goclover.app/rc/${numero(rifa.id)}`,
  };
}

/** Las pantallas que en la historia de ejemplo todavía no pasan: `uso`, `compra` y `cerrado`. */
export function escenaRespaldo(escena: string, r: RespaldoDeRifa): RespaldoDeRifa {
  if (!r.certificado) return r;
  if (escena === 'uso' || escena === 'compra') {
    const compra = escena === 'compra';
    return {
      ...r,
      estado: compra ? 'compra_aprobada' : 'en_uso',
      estadoTexto: compra ? 'Clover compró el premio' : 'En uso',
      entregarHasta: '2027-02-14T23:59:00-05:00',
      certificado: { ...r.certificado, estado: 'en_uso', estadoTexto: 'En uso' },
      casos: [
        {
          codigo: 'CR-00007',
          estado: compra ? 'compra_aprobada' : 'por_cotizar',
          pedido: '2027-02-15T10:12:00-05:00',
          ...(compra ? { cuenta: { compra: 32_000_000, deTusVentas: 32_000_000, teCobramos: 0, pagaste: 0, debes: 0 } } : {}),
        },
      ],
    };
  }
  if (escena === 'cerrado') return { ...r, estado: 'cerrado', estadoTexto: 'Cerrado', certificado: { ...r.certificado, estado: 'cerrado', estadoTexto: 'Cerrado' } };
  return r;
}

export function crearRespaldoDespuesEjemplo({ intentar, esperar, rifas, rifador }: ContextoEjemplo): ServiciosRespaldo {
  const publicado = (r: Rifa) => r.nivelGarantias === 'verificada' && !ANTES.includes(r.estado);
  return {
    respaldoDeRifa: (rifaId) =>
      intentar(() => {
        const rifa = rifas.find((r) => r.id === rifaId);
        if (!rifa) throw new ErrorRepositorio('no-encontrado', 'No encontramos esa rifa.');
        if (rifa.nivelGarantias !== 'verificada') return null;
        const c = publicado(rifa) ? certificado(rifa, rifador.nombre) : undefined;
        return {
          rifaId,
          codigo: `RC-${numero(rifaId)}`,
          estado: c ? (c.estado === 'cerrado' ? 'cerrado' : 'activo') : 'pendiente',
          estadoTexto: c ? (c.estado === 'cerrado' ? 'Cerrado' : 'Activo') : 'Se activa al publicar',
          compromiso: {
            texto: `${rifador.nombre} se obliga a entregar ${rifa.premio.nombre} de la rifa ${rifa.id} en máximo 30 días desde que Clover verifique a quien ganó. Si no lo hace, autoriza a Clover S.A.S. a comprarlo con la plata de las ventas y a cobrarle la diferencia, si la hay.`,
            ...(c ? { firmante: rifador.nombre, firmado: c.emitido } : {}),
          },
          casos: [],
          ...(c ? { certificado: c } : {}),
        };
      }),
    verificarRespaldo: (codigo) =>
      intentar(() => {
        const n = /^(?:RC-?)?(\d{1,9})$/i.exec(codigo.trim())?.[1]?.padStart(5, '0');
        const rifa = rifas.find((r) => numero(r.id) === n && publicado(r));
        if (!rifa) throw new ErrorRepositorio('no-encontrado', `El código ${n ? `RC-${n}` : codigo.trim().slice(0, 20)} no es de Clover. No compres un boleto que muestre ese respaldo.`, 'RESPALDO_NO_EXISTE');
        return certificado(rifa, rifador.nombre);
      }),
    documentoRespaldo: () => esperar(null),
  };
}
