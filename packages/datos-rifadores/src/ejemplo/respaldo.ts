/**
 * Lo que se confirma con un código en el ejemplo: la cuenta bancaria (6 dígitos) y la firma del respaldo (4). Cualquier
 * código sirve salvo todo ceros, que falla; a los tantos intentos se agota, como en el servidor. Nada se envía.
 */
import { formatearPesos } from '../formato';
import { ErrorRepositorio } from '../repositorio';
import { RIFA_MOTO } from './datos';
import type { CanalCodigo, CodigoEnviado, NuevaPolizaRespaldo, Respaldo, Rifa } from '../tipos';

export const TOPE_RESPALDO = 50_000_000;

const { cierreVentas, ...MOTO } = RIFA_MOTO;
/** Aprobada por Clover y sin publicar: falta firmar el respaldo. No sale en las listas; se abre por su id. */
const APROBADA: Rifa = { ...MOTO, ...(cierreVentas ? { cierreVentas } : {}), id: 'RF-00143', estado: 'Aprobada', linea: RIFA_MOTO.linea.slice(0, -1), vendidos: 0, reservados: 0, enlace: 'goclover.app/r/moto-mt03-2' };
export const RIFAS_POR_PUBLICAR: readonly Rifa[] = [
  APROBADA,
  // Su premio pasa el tope: pide una póliza o que la acompañe una persona de Clover.
  { ...APROBADA, id: 'RF-00144', titulo: 'Renault Kwid 2027', premio: { ...APROBADA.premio, nombre: 'Renault Kwid 2027', categoria: 'Carros', valor: 62_000_000, descripcion: 'Renault Kwid modelo 2027, blanco, cero kilómetros. Se entrega con factura, SOAT y matrícula a nombre de quien gane.' }, precio: 200_000, enlace: 'goclover.app/r/kwid' },
];
const ESPERA = 45;

export interface CodigosEjemplo {
  /** `ligadoA`: los datos que autoriza. Si cambian, el código ya no sirve. */
  pedir: (clave: string, ligadoA: string, canal?: CanalCodigo) => CodigoEnviado;
  usar: (clave: string, ligadoA: string, codigo: string) => void;
}

const error = (codigoApi: string, mensaje: string, detalles?: Record<string, unknown>) => new ErrorRepositorio('invalido', mensaje, codigoApi, detalles);

export function crearCodigosEjemplo(cifras: number, maximo: number): CodigosEjemplo {
  const pedidos = new Map<string, { ligadoA: string; intentos: number }>();
  return {
    pedir: (clave, ligadoA, canal = 'correo') => {
      pedidos.set(clave, { ligadoA, intentos: 0 });
      return {
        enviadoA: canal === 'celular' ? 'celular terminado en 00' : 'correo an***@ejemplo.com',
        canal,
        otrosCanales: [canal === 'celular' ? 'correo' : 'celular'],
        cifras,
        segundosParaReenviar: ESPERA,
      };
    },
    usar: (clave, ligadoA, codigo) => {
      const p = pedidos.get(clave);
      if (!p) throw error('CODIGO_INEXISTENTE', 'Pide un código nuevo para seguir.');
      if (p.intentos >= maximo) throw error('DEMASIADOS_INTENTOS', 'Hiciste demasiados intentos. Pide un código nuevo.');
      if (p.ligadoA !== ligadoA) throw error('CODIGO_DE_OTROS_DATOS', 'Cambiaste los datos después de pedir el código. Pide uno nuevo.');
      if (!new RegExp(`^\\d{${cifras}}$`).test(codigo) || /^0+$/.test(codigo)) {
        p.intentos += 1;
        const quedan = maximo - p.intentos;
        if (!quedan) throw error('DEMASIADOS_INTENTOS', 'Hiciste demasiados intentos. Pide un código nuevo.');
        throw error('CODIGO_INCORRECTO', `El código no es correcto. Te ${quedan === 1 ? 'queda 1 intento' : `quedan ${quedan} intentos`}.`, { quedan });
      }
      pedidos.delete(clave);
    },
  };
}

export interface RespaldosEjemplo {
  de: (rifa: Rifa) => Respaldo | null;
  pedirCodigo: (rifa: Rifa) => CodigoEnviado;
  firmar: (rifa: Rifa, codigo: string, cuando: string) => Respaldo;
  subirPoliza: (rifa: Rifa, poliza: NuevaPolizaRespaldo) => Respaldo;
  pedirTope: (rifa: Rifa, cuando: string) => Respaldo;
  /** Lanza lo mismo que `POST …/publicacion` si falta la firma. */
  exigir: (rifa: Rifa) => void;
}

export function crearRespaldosEjemplo(rifador: string): RespaldosEjemplo {
  const guardados = new Map<string, Pick<Respaldo, 'compromiso' | 'poliza' | 'topePedido'>>();
  const codigos = crearCodigosEjemplo(4, 5);

  const de = (rifa: Rifa): Respaldo | null => {
    if (rifa.nivelGarantias !== 'verificada') return null;
    const g = guardados.get(rifa.id);
    const activo = !['En revisión', 'Con observaciones', 'Aprobada'].includes(rifa.estado);
    const firmado = g?.compromiso.firmado ?? (activo ? `${rifa.linea.at(-1)?.fecha ?? rifa.creada}T09:41:00-05:00` : undefined);
    const superado = rifa.premio.valor > TOPE_RESPALDO;
    const codigo = `RC-${rifa.id.replace(/\D/g, '')}`;
    return {
      rifaId: rifa.id,
      nombre: 'Respaldo de entrega Clover',
      codigo,
      estado: activo ? 'activo' : firmado ? 'firmado' : 'pendiente',
      estadoTexto: activo ? 'Activo' : firmado ? 'Firmado. Se activa al publicar' : 'Falta tu firma',
      aviso: 'No es un seguro ni una póliza: es un compromiso de Clover S.A.S.',
      costoTexto: 'Incluido en la comisión',
      cubreHasta: rifa.premio.valor,
      diasEntrega: 30,
      compromiso: {
        texto: `${rifador} se obliga a entregar ${rifa.premio.nombre} de la rifa ${rifa.id} en máximo 30 días desde que Clover verifique a quien ganó. Si no lo hace, autoriza a Clover S.A.S. a comprarlo, hasta ${formatearPesos(rifa.premio.valor)}, con la plata de las ventas y a cobrarle la diferencia, si la hay.`,
        ...(firmado ? { firmado, firmante: rifador } : {}),
      },
      puedeFirmar: !firmado && !superado,
      topeSuperado: superado,
      ...(superado
        ? { topeTexto: `Por ahora respaldamos premios de hasta ${formatearPesos(TOPE_RESPALDO)}. Para el tuyo te pedimos una póliza de una aseguradora, o te acompaña una persona de Clover.` }
        : {}),
      tope: TOPE_RESPALDO,
      ...(firmado ? { cumple: 'respaldo' as const } : {}),
      ...(g?.poliza ? { poliza: g.poliza } : {}),
      ...(g?.topePedido ? { topePedido: g.topePedido } : {}),
      puedeSubirPoliza: !activo,
      puedePedirTope: superado && !g?.topePedido,
      enlace: `goclover.app/rc/${codigo.slice(3)}`,
    };
  };
  const exigido = (rifa: Rifa): Respaldo => {
    const r = de(rifa);
    if (!r) throw error('RESPALDO_NO_APLICA', 'Esta rifa lleva la póliza de una aseguradora: no necesita el respaldo de Clover.');
    return r;
  };
  const cambiar = (rifa: Rifa, cambios: Partial<Pick<Respaldo, 'compromiso' | 'poliza' | 'topePedido'>>): Respaldo => {
    guardados.set(rifa.id, { compromiso: { texto: '' }, ...guardados.get(rifa.id), ...cambios });
    return exigido(rifa);
  };
  const firmable = (rifa: Rifa) => {
    const r = exigido(rifa);
    if (r.compromiso.firmado) throw error('RESPALDO_YA_FIRMADO', 'Ya firmaste el compromiso. Se activa al publicar.');
    if (r.topeSuperado) throw error('RESPALDO_SUPERA_TOPE', r.topeTexto ?? '');
  };

  return {
    de,
    pedirCodigo: (rifa) => {
      firmable(rifa);
      return codigos.pedir(rifa.id, '', 'celular');
    },
    firmar: (rifa, codigo, cuando) => {
      firmable(rifa);
      codigos.usar(rifa.id, '', codigo);
      return cambiar(rifa, { compromiso: { texto: '', firmado: cuando } });
    },
    subirPoliza: (rifa, poliza) => {
      if (poliza.valorAsegurado < rifa.premio.valor) {
        throw error('POLIZA_NO_CUBRE_PREMIO', `La póliza cubre ${formatearPesos(poliza.valorAsegurado)}. Debe cubrir al menos ${formatearPesos(rifa.premio.valor)}.`);
      }
      if (rifa.fechaSorteo && poliza.vigenteHasta <= rifa.fechaSorteo) throw error('POLIZA_VENCE_ANTES', 'La póliza debe estar vigente hasta después de la entrega del premio.');
      return cambiar(rifa, { poliza: { ...poliza, estado: 'En revisión' } });
    },
    pedirTope: (rifa, cuando) => {
      if (!exigido(rifa).topeSuperado) throw error('TOPE_NO_SUPERADO', 'El respaldo de Clover ya cubre los premios de esta rifa.');
      return cambiar(rifa, { topePedido: cuando });
    },
    exigir: (rifa) => {
      const r = de(rifa);
      if (!r || r.cumple) return;
      if (r.topeSuperado) throw error('RESPALDO_SUPERA_TOPE', r.topeTexto ?? '');
      throw error('RESPALDO_SIN_FIRMAR', 'Antes de publicar, firma el compromiso del respaldo de entrega o sube la póliza de una aseguradora.');
    },
  };
}
