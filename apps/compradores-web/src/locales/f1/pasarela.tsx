'use client';

/**
 * Formulario de la pasarela de pagos (C6; tableros PagoNequi, PagoPse y PagoTarjeta): el de verdad, si la pasarela deja
 * pagar aquí mismo, o el simulado, que solo compara lo escrito con el dato de prueba que rechaza.
 */
import { useId, useState, type ChangeEvent } from 'react';
import { MEDIOS_PAGO, pesos, rechazaEnPrueba, type CamposCobro, type FormularioCobro, type MedioPago } from '@clover/datos-compradores';
import { Campo, Entrada, Icono } from '@clover/ui-web';
import { BANCOS_PSE } from '@/locales/bancos';
import { Dialogo } from '@/locales/kit';
import { FormularioCobroPasarela, FormularioCodigo, tituloCobro, type PasoCodigo } from './cobro';

export type ResultadoPasarela = 'aprobar' | 'rechazar';

/** Pagar aquí mismo con la pasarela de verdad. */
export interface CobroAqui {
  formulario: FormularioCobro;
  pagando: boolean;
  error: string | null;
  /** Daviplata: ya pidió el código y falta escribirlo. */
  paso: PasoCodigo | null;
  alCobrar: (campos: CamposCobro) => void;
}

export function Pasarela({
  abierto,
  medio,
  total,
  moneda,
  concepto,
  cobro,
  alResultado,
  alCancelar,
}: {
  abierto: boolean;
  medio: MedioPago;
  total: number;
  /** Solo si no son pesos colombianos. */
  moneda?: string;
  concepto: string;
  cobro?: CobroAqui;
  alResultado: (r: ResultadoPasarela) => void;
  alCancelar: () => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const [rechaza, setRechaza] = useState<MedioPago | null>(null);
  const id = useId();
  const alEscribir = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setRechaza(rechazaEnPrueba(medio, e.target.value) ? medio : null);
  const monto = pesos(total, moneda);
  const paso = cobro?.paso;
  const ocupado = cobro?.pagando || paso?.ocupado;
  const app = medio === 'nequi' || medio === 'daviplata';
  const cuotas = [1, 2, 3];

  return (
    <>
      <Dialogo
        abierto={abierto && !confirmar}
        alCerrar={() => !ocupado && setConfirmar(true)}
        titulo={paso ? 'Escribe el código' : tituloCobro(medio)}
        className={`cw-pasarela${app ? ' cw-pasarela--app' : ''}`}
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--secundario" disabled={ocupado} onClick={paso ? paso.alPedirOtro : () => setConfirmar(true)}>
              {paso ? 'Pedir otro código' : 'Cancelar'}
            </button>
            <button type="submit" form={id} className="cl-btn cl-btn--compra" disabled={ocupado} aria-busy={ocupado}>
              {cobro && medio === 'daviplata' && !paso ? 'Recibir el código' : `Pagar ${monto}`}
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
        {paso ? (
          <FormularioCodigo id={id} paso={paso} />
        ) : cobro ? (
          <FormularioCobroPasarela key={medio} id={id} formulario={cobro.formulario} medio={medio} ocupado={cobro.pagando} error={cobro.error} alCobrar={cobro.alCobrar} />
        ) : (
        <form
          id={id}
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            alResultado(rechaza === medio ? 'rechazar' : 'aprobar');
          }}
        >
          {medio === 'tarjeta' ? (
            <>
              <Campo etiqueta="Número de la tarjeta">
                <Entrada mono inputMode="numeric" placeholder="0000 0000 0000 0000" autoComplete="off" onChange={alEscribir} />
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
                <select defaultValue="" aria-label="Banco" onChange={alEscribir}>
                  <option value="" disabled>
                    Elige tu banco
                  </option>
                  {BANCOS_PSE.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
                <Icono nombre="abajo" tamano={20} />
              </span>
            </Campo>
          ) : (
            <Campo etiqueta={`Celular ${MEDIOS_PAGO[medio]}`} ayuda="Te llega una notificación para aprobar el pago.">
              <Entrada key={medio} mono inputMode="tel" placeholder="300 000 0000" autoComplete="off" onChange={alEscribir} />
            </Campo>
          )}
        </form>
        )}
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
                setRechaza(null);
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
