'use client';

/**
 * Simulador de la columna derecha del asistente (diseno/rweb/f5.md §1). Todas las cifras salen de
 * `simular()` del paquete con los porcentajes de `obtenerReglas()`; nada se escribe a mano.
 * - fase «premio» (R7): solo la póliza; el resto en «—».
 * - fase «numeros» (R8 a R11): completo, o la variante «Incumple el 40 %».
 * - fase «resumen» (R12): sin «Pagas por adelantado», con el cálculo completo apilado.
 * Gastos de administración e impuesto de timbre (Coljuegos 2025, A-21): solo aparecen si `simular()` los trae, es
 * decir, si la API publica sus parámetros; sin ellos la pantalla queda igual.
 */
import { useState, type ReactNode } from 'react';
import {
  aplicarPorcentaje,
  formatearCantidad,
  formatearPesos,
  formatearPorcentaje,
  simular,
  type BorradorRifa,
  type Adelanto,
  type Escenario,
  type Porcentajes,
  type ReglasRifa,
  type ResultadoSimulador,
} from '@clover/datos-rifadores';
import { Icono } from '@/locales/icono';
import { ChipOrigen, M, Pct } from './comun';

export type Fase = 'premio' | 'numeros' | 'resumen';
export type Pestana = 'todo' | 'parcial';

/** Resultado del simulador para un borrador, o null si aún faltan cantidad, precio o premio. */
export function simularBorrador(b: BorradorRifa, reglas: ReglasRifa): ResultadoSimulador | null {
  const valor = b.premio.valor ?? 0;
  if (!b.boletos || !b.precio || b.precio <= 0 || valor <= 0) return null;
  return simular({
    boletos: b.boletos,
    precio: b.precio,
    valorPremio: valor,
    polizaPropia: b.poliza?.modo === 'propia',
    porcentajes: reglas.porcentajes,
    escenarioParcial: reglas.escenarioParcial,
  });
}

function Cifra({ valor, signo }: { valor: number | null; signo?: boolean }) {
  return <span className="w5-des__cifra">{valor === null ? '—' : formatearPesos(valor, { signo: signo ?? false })}</span>;
}

function Fila({ et, valor, base, total, signo, vacio }: { et: string; valor: number | null; base?: ReactNode; total?: boolean; signo?: boolean; vacio?: boolean }) {
  return (
    <div className={`w5-des${total ? ' w5-des--total' : ''}${vacio ? ' is-vacio' : ''}`}>
      <span className="w5-des__et">{et}</span>
      <Cifra valor={valor} {...(signo ? { signo } : {})} />
      {base ? <span className="w5-des__base">{base}</span> : null}
    </div>
  );
}

/** Las líneas de A-21 que trae el adelanto: gastos de administración y timbre (vacío si la API no los publica). */
export function cargosDelAdelanto(adelanto: Adelanto): { gastos?: number; timbre?: number } {
  return {
    ...(adelanto.gastosAdministracion !== undefined ? { gastos: adelanto.gastosAdministracion } : {}),
    ...(adelanto.timbre !== undefined ? { timbre: adelanto.timbre } : {}),
  };
}

/** «gastos de administración y timbre», según las líneas que haya. */
function nombreCargos(c: { gastos?: number; timbre?: number }): string {
  if (c.gastos !== undefined && c.timbre !== undefined) return 'gastos de administración y timbre';
  return c.gastos !== undefined ? 'gastos de administración' : 'impuesto de timbre';
}

/** Base de la línea de gastos de administración: «Regla legal · 1 % de los derechos». */
export function BaseGastos({ p }: { p: NonNullable<Porcentajes['gastosAdministracion']> }) {
  return (
    <>
      <ChipOrigen origen={p.origen} />
      <Pct p={p} /> de los derechos
    </>
  );
}

/** Base de la línea del timbre: «1 % de los derechos, si superan $ X» (o que no aplica). */
export function BaseTimbre({ p, valor }: { p: NonNullable<Porcentajes['timbre']>; valor: number | null }) {
  return (
    <>
      <ChipOrigen origen={p.origen} />
      {valor === 0 ? (
        <>
          No aplica: los derechos no superan <M>{formatearPesos(p.umbral)}</M>
        </>
      ) : (
        <>
          <Pct p={p} /> de los derechos, si superan <M>{formatearPesos(p.umbral)}</M>
        </>
      )}
    </>
  );
}

/** Filas del cálculo completo de un escenario (panel «Cómo se calcula» y R12). */
export function FilasCalculo({ e, r, b, reglas, envolver }: { e: Escenario; r: ResultadoSimulador; b: BorradorRifa; reglas: ReglasRifa; envolver?: boolean }) {
  const p = reglas.porcentajes;
  const cargos = cargosDelAdelanto(r.adelanto);
  const hayCargos = e.devolucionCargos !== undefined && (cargos.gastos !== undefined || cargos.timbre !== undefined);
  const pagadoCargos = (cargos.gastos ?? 0) + (cargos.timbre ?? 0);
  const ajustadoCargos = (e.cargosAjustados?.gastosAdministracion ?? 0) + (e.cargosAjustados?.timbre ?? 0);
  const sinAjuste = e.devolucionDerechos === 0 && e.devolucionComision === 0 && (e.devolucionCargos ?? 0) === 0;
  return (
    <>
      <Fila
        et="Ventas"
        valor={e.ventas}
        base={
          <>
            <M>{formatearCantidad(e.vendidos)}</M> boletos × <M>{formatearPesos(b.precio ?? 0)}</M>
          </>
        }
      />
      <Fila
        et="Pasarela de pagos"
        valor={-e.pasarela}
        base={
          <>
            <ChipOrigen origen={p.pasarela.origen} />
            <Pct p={p.pasarela} /> de lo vendido
          </>
        }
      />
      {sinAjuste ? (
        <Fila et="Ajuste de derechos y comisión" valor={0} base="Ya pagaste lo justo" />
      ) : (
        <>
          <Fila
            et="Te devolvemos derechos"
            valor={e.devolucionDerechos}
            signo
            base={
              <>
                <ChipOrigen origen={p.derechos.origen} />
                Pagaste <M>{formatearPesos(r.adelanto.derechos)}</M>;{' '}
                <span className={envolver ? undefined : 'w5-sin'}>
                  el <Pct p={p.derechos} /> de lo vendido es <M>{formatearPesos(e.derechosAjustados)}</M>
                </span>
              </>
            }
          />
          <Fila
            et="Te devolvemos comisión"
            valor={e.devolucionComision}
            signo
            base={
              <>
                <ChipOrigen origen={p.comision.origen} />
                Pagaste <M>{formatearPesos(r.adelanto.comision)}</M>;{' '}
                <span className={envolver ? undefined : 'w5-sin'}>
                  el <Pct p={p.comision} /> de lo vendido es <M>{formatearPesos(e.comisionAjustada)}</M>
                </span>
              </>
            }
          />
          {hayCargos ? (
            <Fila
              et={`Te devolvemos ${nombreCargos(cargos)}`}
              valor={e.devolucionCargos ?? 0}
              signo
              base={
                <>
                  Pagaste <M>{formatearPesos(pagadoCargos)}</M>;{' '}
                  <span className={envolver ? undefined : 'w5-sin'}>
                    sobre los derechos de lo vendido son <M>{formatearPesos(ajustadoCargos)}</M>
                  </span>
                </>
              }
            />
          ) : null}
        </>
      )}
      <Fila et="Te desembolsamos" valor={e.desembolso} total />
      <Fila et="Pagaste por adelantado" valor={-r.adelanto.total} />
      <Fila et="Te quedan" valor={e.teQuedan} total />
      <Fila et="Valor del premio" valor={-(b.premio.valor ?? 0)} />
      <Fila et="Ganancia estimada" valor={e.ganancia} total />
    </>
  );
}

function NotaComun({ reglas }: { reglas: ReglasRifa }) {
  const p = reglas.porcentajes.pasarela;
  return (
    <div className="w5-nota">
      <Icono nombre="info" tamano={20} />
      <div>
        <p>Porcentajes de ejemplo. Los valores finales los confirma Clover.</p>
        <p>
          Pasarela de pagos: <Pct p={p} /> de lo vendido. <ChipOrigen origen={p.origen} />
        </p>
      </div>
    </div>
  );
}

function TituloEscenario({ parcial, reglas }: { parcial: boolean; reglas: ReglasRifa }) {
  return parcial ? (
    <>
      Si vendes el <Pct p={reglas.escenarioParcial} />
    </>
  ) : (
    <>Si vendes todo</>
  );
}

function TarjetaEscenario({ e, parcial, reglas }: { e: Escenario | null; parcial: boolean; reglas: ReglasRifa }) {
  return (
    <div className={`w5-esc${e ? '' : ' is-vacio'}`}>
      <p className="w5-esc__t">
        <TituloEscenario parcial={parcial} reglas={reglas} />
      </p>
      <p className="w5-esc__sub">
        {e ? (
          <>
            <span className="w5-sin">{formatearCantidad(e.vendidos)} boletos ·</span> <span className="w5-sin">{formatearPesos(e.ventas)}</span>
          </>
        ) : (
          '—'
        )}
      </p>
      <p className="w5-esc__et">Te quedan</p>
      <p className="w5-esc__cifra">{e ? formatearPesos(e.teQuedan) : '—'}</p>
      <p className="w5-esc__et">Ganancia estimada</p>
      <p className="w5-esc__cifra">{e ? formatearPesos(e.ganancia) : '—'}</p>
      <p className="w5-esc__pie">Después de restar el premio</p>
    </div>
  );
}

export interface PropsSimulador {
  borrador: BorradorRifa;
  reglas: ReglasRifa;
  fase: Fase;
  /** Abre el panel «Cómo se calcula» en la pestaña dada. */
  alCalculo?: (p: Pestana) => void;
}

export function Simulador({ borrador: b, reglas, fase, alCalculo }: PropsSimulador) {
  const p = reglas.porcentajes;
  const r = fase === 'premio' ? null : simularBorrador(b, reglas);
  const propia = b.poliza?.modo === 'propia';
  const valor = b.premio.valor ?? 0;
  const polizaSola = propia ? 0 : valor > 0 ? aplicarPorcentaje(valor, p.poliza.valor) : null;
  const incumple = r ? !r.cumplePremioMinimo : false;
  const cuentas = r && !incumple ? r : null;
  // A-21: las líneas salen solo si el adelanto las trae (o, sin cuentas aún, si el parámetro existe).
  const cargos = cuentas ? cargosDelAdelanto(cuentas.adelanto) : null;
  const verGastos = p.gastosAdministracion && (cargos ? cargos.gastos !== undefined : true) ? p.gastosAdministracion : null;
  const verTimbre = p.timbre && (cargos ? cargos.timbre !== undefined : true) ? p.timbre : null;

  return (
    <aside className={`w-crear__sim w5-sim${fase === 'resumen' ? ' w5-sim--r12' : ''}`} aria-label="Simulador">
      <div className="w5-sim__cab">
        <h2>Simulador</h2>
        <p>Las cuentas cambian al instante.</p>
      </div>

      <section className="w5-tarjeta w5-tarjeta--12 w5-pila-2" aria-label={`Regla del ${formatearPorcentaje(p.premioMinimo.valor)}`}>
        <Fila
          et="Total emitido"
          valor={r ? r.totalEmitido : null}
          vacio={!r}
          {...(r
            ? {
                base: (
                  <>
                    <M>{formatearCantidad(b.boletos ?? 0)}</M> boletos × <M>{formatearPesos(b.precio ?? 0)}</M>
                  </>
                ),
              }
            : {})}
        />
        <Fila
          et="Premio mínimo"
          valor={r ? r.premioMinimo : null}
          vacio={!r}
          base={
            <>
              <ChipOrigen origen={p.premioMinimo.origen} />
              <Pct p={p.premioMinimo} /> del total emitido
            </>
          }
        />
        <div className="w5-pila-2" aria-live="polite">
          {!r ? (
            <p className="w5-estado is-gris">Elige la cantidad y el precio en el paso 2.</p>
          ) : incumple ? (
            <>
              <p className="w5-estado">
                <Icono nombre="alerta" tamano={20} />
                <span>
                  No cumple. Faltan <M>{formatearPesos(r.faltaAlPremio)}</M> de valor de premio.
                </span>
              </p>
              <p className="w5-pie w5-gris">Si subes el precio o la cantidad, el premio ya no alcanza.</p>
            </>
          ) : valor === r.premioMinimo ? (
            <>
              <p className="w5-estado">
                <Icono nombre="verificado" tamano={20} className="w5-ico-verde" />
                Cumple. Tu premio está justo en el mínimo.
              </p>
              <p className="w5-pie w5-gris">Si subes el precio o la cantidad, el premio ya no alcanza.</p>
            </>
          ) : (
            <p className="w5-estado">
              <Icono nombre="verificado" tamano={20} className="w5-ico-verde" />
              Cumple. Tu premio supera el mínimo.
            </p>
          )}
        </div>
      </section>

      {incumple ? (
        <div className="w5-cuentas-gris">
          <p>
            Las cuentas aparecen cuando la rifa cumpla la regla del <Pct p={p.premioMinimo} />.
          </p>
        </div>
      ) : (
        <>
          {fase !== 'resumen' ? (
            <section className="w5-negra" aria-label="Pagas por adelantado">
              <div>
                <p className="w5-negra__rotulo">Pagas por adelantado</p>
                <p className={`w5-negra__cifra${cuentas ? '' : ' is-vacio'}`} aria-live="polite" aria-atomic="true">
                  {cuentas ? formatearPesos(cuentas.adelanto.total) : '—'}
                </p>
              </div>
              <Fila
                et="Derechos de explotación"
                valor={cuentas ? cuentas.adelanto.derechos : null}
                vacio={!cuentas}
                base={
                  <>
                    <ChipOrigen origen={p.derechos.origen} />
                    <Pct p={p.derechos} /> del total emitido
                  </>
                }
              />
              <Fila
                et="Comisión Clover"
                valor={cuentas ? cuentas.adelanto.comision : null}
                vacio={!cuentas}
                base={
                  <>
                    <ChipOrigen origen={p.comision.origen} />
                    <Pct p={p.comision} /> del total emitido
                  </>
                }
              />
              {verGastos ? (
                <Fila et="Gastos de administración" valor={cargos?.gastos ?? null} vacio={!cuentas} base={<BaseGastos p={verGastos} />} />
              ) : null}
              {verTimbre ? (
                <Fila et="Impuesto de timbre" valor={cargos?.timbre ?? null} vacio={!cuentas} base={<BaseTimbre p={verTimbre} valor={cargos?.timbre ?? null} />} />
              ) : null}
              {propia ? (
                <Fila et="Póliza propia" valor={0} base="No la pagas en Clover" />
              ) : (
                <Fila
                  et="Póliza"
                  valor={cuentas ? cuentas.adelanto.poliza : polizaSola}
                  vacio={(cuentas ? cuentas.adelanto.poliza : polizaSola) === null}
                  base={
                    <>
                      <ChipOrigen origen={p.poliza.origen} />
                      <Pct p={p.poliza} /> del valor del premio, con la aseguradora aliada
                    </>
                  }
                />
              )}
              <p className="w5-negra__nota">
                {verGastos || verTimbre ? `Derechos, comisión y ${nombreCargos({ ...(verGastos ? { gastos: 0 } : {}), ...(verTimbre ? { timbre: 0 } : {}) })}` : 'Derechos y comisión'} se ajustan a lo que vendas al cerrar. La póliza no se devuelve.
              </p>
            </section>
          ) : null}

          <section className="w5-pila-2" aria-label="Lo que te queda">
            <div className="w5-fila-sep">
              <h3 className="w5-h3">Lo que te queda</h3>
              {fase === 'resumen' ? null : cuentas && alCalculo ? (
                <button type="button" className="w5-enlace w5-enlace--12 r5-enlace-boton" onClick={() => alCalculo('todo')}>
                  Ver el cálculo completo
                </button>
              ) : (
                <span className="w5-enlace w5-enlace--12 is-inactivo">Ver el cálculo completo</span>
              )}
            </div>
            <p className="w5-pie w5-gris">Lo que te desembolsamos, menos lo que pagaste por adelantado. Son estimaciones: lo que vendas depende de tu rifa.</p>
            <div className="w5-escenarios" aria-live="polite">
              <TarjetaEscenario e={cuentas ? cuentas.siVendeTodo : null} parcial={false} reglas={reglas} />
              <TarjetaEscenario e={cuentas ? cuentas.siVende60 : null} parcial reglas={reglas} />
            </div>
          </section>

          {fase === 'resumen' && cuentas ? (
            <section className="w5-tarjeta w5-tarjeta--12 w5-pila-3" aria-label="Cómo se calcula">
              <h3 className="w5-h3">Cómo se calcula</h3>
              <div className="w5-calc">
                <p className="w5-calc__t">Si vendes todo</p>
                <FilasCalculo e={cuentas.siVendeTodo} r={cuentas} b={b} reglas={reglas} envolver />
              </div>
              <hr className="w5-linea" />
              <div className="w5-calc">
                <p className="w5-calc__t">
                  <TituloEscenario parcial reglas={reglas} />
                </p>
                <FilasCalculo e={cuentas.siVende60} r={cuentas} b={b} reglas={reglas} envolver />
              </div>
              <p className="w5-pie w5-gris">Los boletos que no se vendan no participan en el sorteo.</p>
            </section>
          ) : null}
        </>
      )}

      <NotaComun reglas={reglas} />
    </aside>
  );
}

/** Panel «Cómo se calcula» en la columna del simulador (R8, mesas calculo-todo y calculo-60). */
export function PanelCalculo({ borrador: b, reglas, pestana, alCambiar, alCerrar }: { borrador: BorradorRifa; reglas: ReglasRifa; pestana: Pestana; alCambiar: (p: Pestana) => void; alCerrar: () => void }) {
  const r = simularBorrador(b, reglas);
  if (!r) return null;
  const e = pestana === 'todo' ? r.siVendeTodo : r.siVende60;
  return (
    <aside className="w-crear__sim w5-sim w5-calcpanel" aria-label="Cómo se calcula">
      <div className="w5-calcpanel__cab">
        <h2 className="w5-h3">Cómo se calcula</h2>
        <button className="cl-btn cl-btn--secundario" type="button" onClick={alCerrar}>
          Cerrar
        </button>
      </div>
      <div className="w5-seg w5-seg--texto w5-seg--2" role="tablist" aria-label="Escenario">
        <button type="button" role="tab" id="r5-tab-todo" aria-controls="r5-calculo" aria-selected={pestana === 'todo'} onClick={() => alCambiar('todo')}>
          Si vendes todo
        </button>
        <button type="button" role="tab" id="r5-tab-parcial" aria-controls="r5-calculo" aria-selected={pestana === 'parcial'} onClick={() => alCambiar('parcial')}>
          <TituloEscenario parcial reglas={reglas} />
        </button>
      </div>
      <div className="w5-calc w5-calcpanel__filas" role="tabpanel" id="r5-calculo" aria-labelledby={pestana === 'todo' ? 'r5-tab-todo' : 'r5-tab-parcial'} aria-live="polite">
        <FilasCalculo e={e} r={r} b={b} reglas={reglas} />
      </div>
      <div className="w5-nota">
        <Icono nombre="info" tamano={20} />
        <div>
          <p>Porcentajes de ejemplo. Los valores finales los confirma Clover.</p>
          <p>Los boletos que no se vendan no participan en el sorteo.</p>
        </div>
      </div>
    </aside>
  );
}

/** Simulador con su panel «Cómo se calcula» (R8 a R11). `inicial` abre el panel de una vez (mesas de R8). */
export function SimuladorConCalculo({ borrador, reglas, inicial = null }: { borrador: BorradorRifa; reglas: ReglasRifa; inicial?: Pestana | null }) {
  const [calculo, setCalculo] = useState<Pestana | null>(inicial);
  const r = simularBorrador(borrador, reglas);
  if (calculo && r && r.cumplePremioMinimo) {
    return <PanelCalculo borrador={borrador} reglas={reglas} pestana={calculo} alCambiar={setCalculo} alCerrar={() => setCalculo(null)} />;
  }
  return <Simulador borrador={borrador} reglas={reglas} fase="numeros" alCalculo={setCalculo} />;
}
