/** La cuenta de la liquidación, grupo por grupo, con las fórmulas escritas con los porcentajes que llegan del repositorio. */
import {
  aplicarPorcentaje,
  cargosSobreDerechos,
  formatearCantidad,
  formatearPesos,
  formatearPorcentaje,
  totalEmitido,
  type Liquidacion,
  type OrigenPorcentaje,
  type Porcentajes,
  type Rifa,
} from '@clover/datos-rifadores';

export interface FilaCuenta {
  concepto: string;
  formula?: string;
  valor: string;
}

export interface GrupoCuenta {
  titulo: string;
  /** Lo que el grupo suma al desembolso: se ve con el grupo cerrado. */
  neto: string;
  filas: FilaCuenta[];
}

export interface Cuenta {
  grupos: GrupoCuenta[];
  /** «Ventas netas + comisión devuelta» */
  textoDesembolso: string;
  /** «Derechos, comisión y póliza»: de qué se compone lo que se pagó por adelantado. */
  textoAdelanto: string;
  poliza: number;
  despuesDeCostos: number;
  teQueda: number;
  /** Las cifras del servidor salen de sus propios porcentajes. Si no, la página avisa que se está revisando. */
  cuadra: boolean;
}

const unir = (p: string[]) => (p.length > 1 ? `${p.slice(0, -1).join(', ')} y ${p[p.length - 1]}` : (p[0] ?? ''));

export function cuentaDe(l: Liquidacion, rifa: Pick<Rifa, 'boletos' | 'precio' | 'premio' | 'autorizacion'>, p: Porcentajes): Cuenta {
  const emitido = totalEmitido(rifa.boletos, rifa.precio);
  const vendidos = Math.round(l.ventas / rifa.precio);
  const derechos = l.derechosAjustados + l.devolucionDerechos;
  const comision = l.comisionAjustada + l.devolucionComision;
  const mas = (v: number) => formatearPesos(v, { signo: true });
  const sobre = (pct: number, base: number, que = '', origen?: OrigenPorcentaje) => `${formatearPorcentaje(pct)} de ${formatearPesos(base)}${que}${origen === 'ley' ? ', por ley' : ''}`;
  // Sin autorización no hay derechos de explotación: solo salen si el servidor los trae.
  const conDerechos = Boolean(rifa.autorizacion) || derechos > 0;
  // «Verificada por Clover»: no se pagó nada antes; la comisión sale de lo vendido y no hay devoluciones.
  const descontada = l.comisionDescontada;

  const pagado = conDerechos ? cargosSobreDerechos(derechos, p) : {};
  const vendido = conDerechos ? cargosSobreDerechos(l.derechosAjustados, p) : {};
  const cargos = [
    { titulo: 'Gastos de administración', pct: p.gastosAdministracion?.valor ?? 0, pagado: pagado.gastosAdministracion ?? 0, vendido: vendido.gastosAdministracion ?? 0 },
    { titulo: 'Impuesto de timbre', pct: p.timbre?.valor ?? 0, pagado: pagado.timbre ?? 0, vendido: vendido.timbre ?? 0 },
  ].filter((c) => c.pagado > 0);
  const totalCargos = cargos.reduce((s, c) => s + c.pagado, 0);
  const devolucionCargos = cargos.reduce((s, c) => s + c.pagado - c.vendido, 0);
  const poliza = l.adelanto - derechos - comision - totalCargos;

  const grupos: GrupoCuenta[] = [
    {
      titulo: 'Ventas',
      neto: formatearPesos(l.ventas - l.pasarela),
      filas: [
        { concepto: 'Boletos vendidos', formula: `${formatearCantidad(vendidos)} × ${formatearPesos(rifa.precio)}`, valor: formatearPesos(l.ventas) },
        { concepto: 'Pasarela de pagos', formula: `${formatearPorcentaje(p.pasarela.valor)} de lo vendido`, valor: formatearPesos(-l.pasarela) },
      ],
    },
    descontada !== undefined
      ? {
          titulo: 'Comisión de Clover',
          neto: formatearPesos(-descontada),
          filas: [{ concepto: 'Se descuenta de lo vendido', formula: sobre(p.comision.valor, l.ventas, '', p.comision.origen), valor: formatearPesos(-descontada) }],
        }
      : {
      titulo: 'Comisión de Clover',
      neto: mas(l.devolucionComision),
      filas: [
        { concepto: 'Pagaste por adelantado', formula: sobre(p.comision.valor, emitido, ' emitidos', p.comision.origen), valor: formatearPesos(comision) },
        { concepto: 'Corresponde a lo vendido', formula: sobre(p.comision.valor, l.ventas), valor: formatearPesos(l.comisionAjustada) },
        { concepto: 'Te devolvemos', formula: 'La diferencia', valor: formatearPesos(l.devolucionComision) },
      ],
    },
    ...(conDerechos
      ? [
          {
            titulo: 'Derechos de explotación',
            neto: mas(l.devolucionDerechos),
            filas: [
              { concepto: 'Pagaste por adelantado', formula: sobre(p.derechos.valor, emitido, ' emitidos', p.derechos.origen), valor: formatearPesos(derechos) },
              { concepto: 'Corresponden a lo vendido', formula: sobre(p.derechos.valor, l.ventas), valor: formatearPesos(l.derechosAjustados) },
              { concepto: 'Te devolvemos', formula: 'La diferencia', valor: formatearPesos(l.devolucionDerechos) },
            ],
          },
        ]
      : []),
    ...cargos.map((c) => ({
      titulo: c.titulo,
      neto: mas(c.pagado - c.vendido),
      filas: [
        { concepto: 'Pagaste por adelantado', formula: sobre(c.pct, derechos, ' de derechos'), valor: formatearPesos(c.pagado) },
        { concepto: 'Corresponde a lo vendido', formula: sobre(c.pct, l.derechosAjustados, ' de derechos'), valor: formatearPesos(c.vendido) },
        { concepto: 'Te devolvemos', formula: 'La diferencia', valor: formatearPesos(c.pagado - c.vendido) },
      ],
    })),
  ];

  const cuadra = descontada !== undefined ? l.desembolso === l.ventas - l.pasarela - descontada :
    l.pasarela === aplicarPorcentaje(l.ventas, p.pasarela.valor) &&
    comision === aplicarPorcentaje(emitido, p.comision.valor) &&
    l.comisionAjustada === aplicarPorcentaje(l.ventas, p.comision.valor) &&
    (!conDerechos || (derechos === aplicarPorcentaje(emitido, p.derechos.valor) && l.derechosAjustados === aplicarPorcentaje(l.ventas, p.derechos.valor))) &&
    l.desembolso === l.ventas - l.pasarela + l.devolucionDerechos + l.devolucionComision + devolucionCargos;

  const devuelto = ['comisión', ...(conDerechos ? ['derechos'] : []), ...cargos.map((c) => c.titulo.toLowerCase())];
  const adelantado = [...(derechos > 0 ? ['derechos'] : []), 'comisión', ...cargos.map((c) => c.titulo.toLowerCase()), ...(poliza > 0 ? ['póliza'] : [])];
  const despuesDeCostos = l.desembolso - l.adelanto;
  return {
    grupos,
    textoDesembolso: descontada !== undefined ? 'Ventas netas menos la comisión' : `Ventas netas + ${unir(devuelto)} ${devuelto.length > 1 ? 'devueltos' : 'devuelta'}`,
    textoAdelanto: adelantado.length > 1 ? unir(adelantado).replace(/^./, (x) => x.toUpperCase()) : '',
    poliza,
    despuesDeCostos,
    teQueda: despuesDeCostos - rifa.premio.valor,
    cuadra,
  };
}
