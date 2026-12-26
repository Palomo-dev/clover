'use client';

/**
 * Formulario de la pasarela de pagos (C6), simulado y dicho en pantalla (tableros PagoNequi, PagoPse y PagoTarjeta).
 * Los campos no tienen nombre ni se leen: la app solo recibe el resultado.
 */
import { useId, useState } from 'react';
import { MEDIOS_PAGO, pesos, type MedioPago } from '@clover/datos-compradores';
import { Campo, Entrada, Icono } from '@clover/ui-web';
import { Dialogo } from '@/locales/kit';

export type ResultadoPasarela = 'aprobar' | 'rechazar';

export function Pasarela({
  abierto,
  medio,
  total,
  moneda,
  concepto,
  alResultado,
  alCancelar,
}: {
  abierto: boolean;
  medio: MedioPago;
  total: number;
  /** Solo si no son pesos colombianos. */
  moneda?: string;
  concepto: string;
  alResultado: (r: ResultadoPasarela) => void;
  alCancelar: () => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const id = useId();
  const monto = pesos(total, moneda);
  const app = medio === 'nequi' || medio === 'daviplata';
  const cuotas = [1, 2, 3];

  return (
    <>
      <Dialogo
        abierto={abierto && !confirmar}
        alCerrar={() => setConfirmar(true)}
        titulo={`Paga con ${medio === 'tarjeta' ? 'tarjeta' : MEDIOS_PAGO[medio]}`}
        className={`cw-pasarela${app ? ' cw-pasarela--app' : ''}`}
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setConfirmar(true)}>
              Cancelar
            </button>
            <button type="submit" form={id} className="cl-btn cl-btn--compra">
              Pagar {monto}
            </button>
          </>
        }
      >
        <p className="cw-pasarela__quien">
          <Icono nombre="candado" tamano={20} />
          Formulario de la pasarela de pagos
        </p>
        <p className="cw-pasarela__monto">{monto}</p>
        <p className="cw-pasarela__concepto">{concepto}</p>
        <form
          id={id}
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            alResultado('aprobar');
          }}
        >
          {medio === 'tarjeta' ? (
            <>
              <Campo etiqueta="Número de la tarjeta">
                <Entrada mono inputMode="numeric" placeholder="0000 0000 0000 0000" autoComplete="off" />
              </Campo>
              <div className="cw-pasarela__dos">
                <Campo etiqueta="Vence">
                  <Entrada mono inputMode="numeric" placeholder="MM/AA" autoComplete="off" />
                </Campo>
                <Campo etiqueta="Código" ayuda="Los 3 números del respaldo.">
                  <Entrada mono inputMode="numeric" placeholder="CVC" autoComplete="off" />
                </Campo>
              </div>
              <Campo etiqueta="Nombre en la tarjeta">
                <Entrada placeholder="Como aparece impreso" autoComplete="off" />
              </Campo>
              <Campo etiqueta="Cuotas">
                <span className="cl-entrada cw-selector">
                  <select defaultValue="1" aria-label="Cuotas">
                    {cuotas.map((c) => (
                      <option key={c} value={c}>
                        {c} {c === 1 ? 'cuota' : 'cuotas'}
                      </option>
                    ))}
                  </select>
                  <Icono nombre="abajo" tamano={20} />
                </span>
              </Campo>
            </>
          ) : medio === 'pse' ? (
            <Campo etiqueta="Banco" ayuda="Seguimos en la página de tu banco y vuelves aquí al terminar.">
              <span className="cl-entrada cw-selector">
                <select defaultValue="" aria-label="Banco">
                  <option value="" disabled>
                    Elige tu banco
                  </option>
                  <option value="a">Banco de ejemplo A</option>
                  <option value="b">Banco de ejemplo B</option>
                  <option value="c">Banco de ejemplo C</option>
                </select>
                <Icono nombre="abajo" tamano={20} />
              </span>
            </Campo>
          ) : (
            <Campo etiqueta={`Celular ${MEDIOS_PAGO[medio]}`} ayuda="Te llega una notificación para aprobar el pago.">
              <Entrada mono inputMode="tel" placeholder="300 000 0000" autoComplete="off" />
            </Campo>
          )}
        </form>
        <p className="cw-pasarela__nota" role="note">
          Pasarela simulada: no se cobra nada y Clover no recibe estos datos.{' '}
          <button type="button" className="cl-enlace" onClick={() => alResultado('rechazar')}>
            Simular pago rechazado
          </button>
        </p>
      </Dialogo>
      <Dialogo
        abierto={abierto && confirmar}
        alCerrar={() => setConfirmar(false)}
        sinCerrar
        titulo="¿Cancelar el pago?"
        pie={
          <>
            <button
              type="button"
              className="cl-btn cl-btn--secundario"
              onClick={() => {
                setConfirmar(false);
                alCancelar();
              }}
            >
              Cancelar el pago
            </button>
            <button type="button" className="cl-btn" onClick={() => setConfirmar(false)}>
              Seguir pagando
            </button>
          </>
        }
      >
        <p>Tus números siguen reservados hasta que se acabe el tiempo.</p>
      </Dialogo>
    </>
  );
}
