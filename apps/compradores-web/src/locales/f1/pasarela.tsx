'use client';

/**
 * Formulario de la pasarela de pagos (C6), simulado y dicho en pantalla.
 * No es un componente de Clover: estilo neutro propio (borde gris 400, esquinas de 12, sin verde).
 * Los campos de la tarjeta no tienen nombre ni se leen: la app solo recibe el resultado.
 */
import { useState } from 'react';
import { MEDIOS_PAGO, pesos, type MedioPago } from '@clover/datos-compradores';
import { Dialogo, Icono } from '@/locales';
import { Modal } from './capas';

export type ResultadoPasarela = 'aprobar' | 'rechazar';

export function Pasarela({
  abierto,
  medio,
  total,
  concepto,
  alResultado,
  alCancelar,
}: {
  abierto: boolean;
  medio: MedioPago;
  total: number;
  concepto: string;
  alResultado: (r: ResultadoPasarela) => void;
  alCancelar: () => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const monto = pesos(total);

  return (
    <>
      <Modal abierto={abierto && !confirmar} alEscape={() => setConfirmar(true)} etiqueta="Pasarela de pagos" className="cw-f1-pasarela">
        <div className="cw-f1-pasarela__cabeza">
          <Icono nombre="candado" />
          <b style={{ fontWeight: 600 }}>Pasarela de pagos</b>
          <span className="cl-pie cl-texto-2">Pago seguro</span>
          <span className="cl-dato" style={{ marginLeft: 'auto' }}>
            {monto}
          </span>
          <button className="cl-btn-icono" type="button" aria-label="Cerrar" onClick={() => setConfirmar(true)}>
            <Icono nombre="cerrar" />
          </button>
        </div>
        <div className="cw-f1-pasarela__cuerpo">
          <p className="cw-f1-pasarela__simulada" role="note">
            Pasarela simulada de ensayo: no se cobra nada y Clover no recibe estos datos.
          </p>
          <div className="cw-f1-entre">
            <span className="cl-cuerpo">{concepto}</span>
            <span className="cl-dato">Total {monto}</span>
          </div>
          <form
            className="cw-f1-col"
            style={{ gap: 16 }}
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              alResultado('aprobar');
            }}
          >
            {medio === 'tarjeta' ? (
              <>
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor="pas-tarjeta">
                    Número de la tarjeta
                  </label>
                  <div className="cl-entrada cl-entrada--mono">
                    <input id="pas-tarjeta" type="text" inputMode="numeric" placeholder="0000 0000 0000 0000" autoComplete="off" data-foco-inicial />
                  </div>
                </div>
                <div className="cw-f1-dos cw-f1-dos--pasarela">
                  <div className="cl-campo">
                    <label className="cl-campo__etiqueta" htmlFor="pas-vence">
                      Vence
                    </label>
                    <div className="cl-entrada cl-entrada--mono">
                      <input id="pas-vence" type="text" inputMode="numeric" placeholder="MM/AA" autoComplete="off" />
                    </div>
                  </div>
                  <div className="cl-campo">
                    <label className="cl-campo__etiqueta" htmlFor="pas-cvv">
                      CVV
                    </label>
                    <div className="cl-entrada cl-entrada--mono">
                      <input id="pas-cvv" type="text" inputMode="numeric" placeholder="000" autoComplete="off" aria-describedby="pas-cvv-ayuda" />
                    </div>
                    <p className="cl-campo__ayuda" id="pas-cvv-ayuda">
                      Los 3 números del respaldo.
                    </p>
                  </div>
                </div>
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor="pas-nombre">
                    Nombre como aparece en la tarjeta
                  </label>
                  <div className="cl-entrada">
                    <input id="pas-nombre" type="text" autoComplete="off" />
                  </div>
                </div>
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor="pas-cuotas">
                    Cuotas
                  </label>
                  <div className="cl-entrada cw-f1-campo-select">
                    <select id="pas-cuotas" defaultValue="1">
                      <option value="1">1 cuota</option>
                      <option value="2">2 cuotas</option>
                      <option value="3">3 cuotas</option>
                    </select>
                    <Icono nombre="abajo" />
                  </div>
                </div>
              </>
            ) : medio === 'pse' ? (
              <div className="cl-campo">
                <label className="cl-campo__etiqueta" htmlFor="pas-banco">
                  Banco
                </label>
                <div className="cl-entrada cw-f1-campo-select">
                  <select id="pas-banco" defaultValue="" data-foco-inicial>
                    <option value="" disabled>
                      Elige tu banco
                    </option>
                    <option value="a">Banco de ejemplo A</option>
                    <option value="b">Banco de ejemplo B</option>
                    <option value="c">Banco de ejemplo C</option>
                  </select>
                  <Icono nombre="abajo" />
                </div>
              </div>
            ) : (
              <p className="cl-cuerpo">
                Abre la app de {MEDIOS_PAGO[medio]} y aprueba el pago de {monto}. Cuando lo apruebes, vuelves aquí solo.
              </p>
            )}
            <button className="cw-f1-btn-pasarela" type="submit">
              Pagar {monto}
            </button>
          </form>
          <p className="cl-pie cl-texto-2 cl-centrado">Al pagar aceptas los términos de la pasarela de pagos.</p>
          <button type="button" className="cl-btn cl-btn--texto cw-f1-btn-corto cw-f1-simular" onClick={() => alResultado('rechazar')}>
            Simular pago rechazado
          </button>
        </div>
      </Modal>
      <Dialogo
        abierto={abierto && confirmar}
        alCerrar={() => setConfirmar(false)}
        sinCerrar
        titulo="¿Cancelar el pago?"
        pie={
          <>
            <button
              type="button"
              className="cl-btn cl-btn--texto"
              onClick={() => {
                setConfirmar(false);
                alCancelar();
              }}
            >
              Cancelar el pago
            </button>
            <button type="button" className="cl-btn cl-btn--principal" onClick={() => setConfirmar(false)}>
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
