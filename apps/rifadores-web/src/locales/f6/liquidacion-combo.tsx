'use client';

/** R17 en un combo: la plata espera a que estén todas las entregas y sale completa. Tableros: ComboPago y ComboPagoEspera. */
import Link from 'next/link';
import { formatearCantidad, formatearFecha, formatearPesos, formatearPorcentaje, totalEmitido, type Liquidacion, type Porcentajes, type Rifa } from '@clover/datos-rifadores';
import { Bloque, Boton, Icono } from '@clover/ui-web';
import { Acciones, type Dato, type PasoLinea } from './piezas-sorteo';

type Combo = NonNullable<Liquidacion['combo']>;
export const esperaEntregas = (l: Liquidacion): l is Liquidacion & { combo: Combo } => Boolean(l.combo && l.combo.entregados < l.combo.total);

/** El bloque pino mientras faltan premios. */
export function PagoGuardado({ liq, rutaEntrega }: { liq: Liquidacion & { combo: Combo }; rutaEntrega: string }) {
  const { total, entregados } = liq.combo;
  return (
    <>
      <Bloque tono="pino" className="rw-ec-guardado">
        <Icono nombre="candado" tamano={24} />
        <div className="rw-monto rw-monto--pago">
          <span>Está guardado</span>
          <b data-prueba="desembolso">{formatearPesos(liq.desembolso)}</b>
          <span>
            Te lo enviamos cuando entregues los {total} premios. {entregados ? `Vas en ${entregados}.` : 'Todavía no has entregado ninguno.'}
          </span>
        </div>
      </Bloque>
      <Acciones>
        <Boton href={rutaEntrega} comoEnlace={Link}>
          Ver las entregas
        </Boton>
      </Acciones>
    </>
  );
}

/** Con todo entregado: las aprobaciones y cuándo llega. `fase` es la de la liquidación. */
export function pasosCombo(liq: Liquidacion & { combo: Combo }, fase: string, umbral: number): PasoLinea[] {
  const fecha = (e: Liquidacion['linea'][number]['estado']) => {
    const f = liq.linea.find((l) => l.estado === e)?.fecha;
    return f ? formatearFecha(f) : '';
  };
  const aprobada = fase === 'aprobado' || fase === 'transferido' || fase === 'devuelto';
  // La primera aprobación solo se muestra hecha si la línea lo dice.
  const primera = liq.linea.find((l) => l.estado === 'En revisión')?.nota?.match(/^Primera aprobación:\s*(.+)$/)?.[1];
  const porQue = `Pasa de ${formatearPesos(umbral)}: lo miran dos personas`;
  const aprobaciones: PasoLinea[] = !liq.dobleAprobacion
    ? [{ titulo: 'Aprobación', detalle: aprobada ? fecha('Aprobado') : 'La hace una persona de Clover', estado: aprobada ? 'hecho' : 'actual' }]
    : aprobada
      ? [{ titulo: 'Aprobado por dos personas', detalle: fecha('Aprobado'), estado: 'hecho' }]
      : [
          { titulo: 'Primera aprobación', detalle: primera ?? porQue, estado: primera ? 'hecho' : 'actual' },
          { titulo: 'Segunda aprobación', detalle: primera ? porQue : undefined, estado: primera ? 'actual' : 'pendiente' },
        ];
  return [
    { titulo: `Entregaste los ${liq.combo.total} premios`, detalle: fecha('Entrega registrada'), estado: 'hecho' },
    ...aprobaciones,
    ...(fase === 'devuelto' ? [{ titulo: 'El banco la devolvió', detalle: 'Corrige tu cuenta y la enviamos otra vez', estado: 'observacion' } satisfies PasoLinea] : []),
    { titulo: 'Llega a tu cuenta', detalle: fase === 'transferido' ? fecha('Transferido') : 'Al día hábil siguiente', estado: fase === 'transferido' ? 'hecho' : fase === 'aprobado' ? 'actual' : 'pendiente' },
  ];
}

/** La cuenta en una sola lista. Si el servidor suma algo más, sale en su renglón: el total siempre cuadra a la vista. */
export function cuentaCombo(liq: Liquidacion, rifa: Pick<Rifa, 'precio' | 'boletos'>, p: Porcentajes): Dato[] {
  const sinVender = totalEmitido(rifa.boletos, rifa.precio) - liq.ventas;
  // Lo que se devuelve es una parte de lo que no se vendió: el porcentaje sale de las cifras del servidor.
  const deLoNoVendido = (v: number) => (sinVender > 0 ? `${formatearPorcentaje(Math.round((v / sinVender) * 1000) / 10)} de lo que no vendiste` : 'De lo que no vendiste');
  const mas = (v: number) => formatearPesos(v, { signo: true });
  const filas: { concepto: string; valor: number; apoyo: string; signo?: boolean }[] = [
    { concepto: 'Ventas', valor: liq.ventas, apoyo: `${formatearCantidad(Math.round(liq.ventas / rifa.precio))} × ${formatearPesos(rifa.precio)}`, signo: false },
    { concepto: 'Pasarela de pagos', valor: -liq.pasarela, apoyo: `${formatearPorcentaje(p.pasarela.valor)} de lo vendido` },
    ...(liq.comisionDescontada === undefined ? [] : [{ concepto: 'Comisión de Clover', valor: -liq.comisionDescontada, apoyo: `${formatearPorcentaje(p.comision.valor)} de lo vendido` }]),
    { concepto: 'Derechos que te devuelven', valor: liq.devolucionDerechos, apoyo: deLoNoVendido(liq.devolucionDerechos) },
    { concepto: 'Comisión que te devolvemos', valor: liq.devolucionComision, apoyo: deLoNoVendido(liq.devolucionComision) },
  ];
  const resto = liq.desembolso - filas.reduce((s, f) => s + f.valor, 0);
  if (resto) filas.push({ concepto: resto > 0 ? 'Otros cargos que te devuelven' : 'Otros cargos', valor: resto, apoyo: 'Gastos e impuestos de la autorización' });
  return [
    ...filas.filter((f) => f.valor !== 0).map((f): Dato => ({ concepto: f.concepto, apoyo: f.apoyo, valor: f.signo === false ? formatearPesos(f.valor) : mas(f.valor) })),
    { concepto: 'Te enviamos', valor: formatearPesos(liq.desembolso), fuerte: true },
  ];
}
