'use client';

/**
 * Ventas en pausa (norma de Coljuegos, interruptor de ventas: plan A-14). Cuando Clover suspende las ventas (de
 * todas las rifas o de una), C2, C4 y C6 lo dicen y no dejan reservar ni pagar: el botón queda deshabilitado con
 * esta explicación al lado, no se oculta. Textos [pendiente de comp/].
 */
import {
  ErrorDatos,
  type ConteosRifa,
  type ParametrosCompra,
  type Rifa,
  type VentasSuspendidas,
} from '@clover/datos-compradores';
import { Icono } from '@/locales';

/** La pausa que aplica a una rifa: la de la rifa, la de los conteos en vivo o la global de los parámetros. */
export function pausaDeVentas(
  rifa: Pick<Rifa, 'ventasSuspendidas'> | null | undefined,
  conteos?: Pick<ConteosRifa, 'ventasSuspendidas'> | null,
  parametros?: Pick<ParametrosCompra, 'ventasSuspendidas'> | null,
): VentasSuspendidas | null {
  return conteos?.ventasSuspendidas ?? rifa?.ventasSuspendidas ?? parametros?.ventasSuspendidas ?? null;
}

/** `ErrorDatos('ventas_suspendidas')` → la pausa, con el motivo si vino. */
export function pausaDeError(e: unknown): VentasSuspendidas | null {
  if (!(e instanceof ErrorDatos) || e.codigo !== 'ventas_suspendidas') return null;
  const motivo = (e.detalle as { motivo?: unknown } | undefined)?.motivo;
  return typeof motivo === 'string' && motivo.trim() ? { motivo } : {};
}

export const TITULO_PAUSA = 'Las ventas están en pausa';

export function AvisoVentasEnPausa({
  pausa,
  id,
  sinCobro,
  className,
}: {
  pausa: VentasSuspendidas;
  /** Para `aria-describedby` del botón deshabilitado. */
  id?: string;
  /** Hay una reserva tuya: se aclara que no se cobró. */
  sinCobro?: boolean;
  className?: string;
}) {
  return (
    <div className={['cl-aviso', 'cl-aviso--alerta', 'cw-pausa', className ?? ''].filter(Boolean).join(' ')} role="status" id={id}>
      <Icono nombre="alerta" />
      <div className="cw-pausa__texto">
        <p className="cl-cuerpo-fuerte">{TITULO_PAUSA}</p>
        {pausa.motivo && <p className="cl-cuerpo">{pausa.motivo}</p>}
        <p className="cl-pie">
          {sinCobro ? 'Tu reserva no se cobró. ' : ''}
          Mientras tanto no se puede reservar ni pagar. Los boletos ya comprados siguen vigentes.
        </p>
      </div>
    </div>
  );
}
