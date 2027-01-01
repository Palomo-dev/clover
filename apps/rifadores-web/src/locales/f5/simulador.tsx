'use client';

/**
 * Las cuentas de crear rifa: la regla del premio mínimo, «Te quedan», «Las cuentas» y el diálogo «Cómo se calcula».
 * Todas las cifras salen de `simular()` con los porcentajes de `obtenerReglas()` (`cuentas.ts`). Los gastos de
 * administración y el timbre (Coljuegos 2025, A-21) solo aparecen si la API publica sus parámetros.
 */
import { useState, type ReactNode } from 'react';
import { formatearPesos, formatearPorcentaje, type BorradorRifa, type ReglasRifa } from '@clover/datos-rifadores';
import { Boton, Etiqueta, Icono, Segmentado } from '@clover/ui-web';
import { Dialogo, useCelular } from '@/locales/kit';
import { sinCortar } from './comun';
import { cuentasR8, type CuentasR8, type FilaCuenta } from './cuentas';
import { Enlace, Nota, SIN_AUTORIZACION } from './piezas';

export type Escenario = 'todo' | 'parcial';

export const NOTA_PORCENTAJES = 'Los boletos que no se vendan no participan. Son estimaciones.';

/** Las cuentas de un borrador. Sin precio o sin premio, `listas` es false. */
export function cuentasDe(b: BorradorRifa, reglas: ReglasRifa): CuentasR8 {
  return cuentasR8({ boletos: b.boletos ?? 0, precio: b.precio, valorPremio: b.premio.valor, polizaPropia: b.poliza?.modo === 'propia', ...(b.combo ? { combo: { premios: b.combo.premios.length, impuesto: b.combo.gastos?.quienPaga === 'rifador' ? b.combo.gastos.impuesto : 0 } } : {}), reglas });
}

/** Total emitido y premio mínimo, con la barra (la marca es el mínimo) y si cumple. */
export function TarjetaRegla({ c, reglas, valorPremio, calculando, combo = false }: { c: CuentasR8; reglas: ReglasRifa; valorPremio: number; calculando?: boolean; combo?: boolean }) {
  const pm = formatearPorcentaje(reglas.porcentajes.premioMinimo.valor);
  const minimo = c.r?.premioMinimo ?? 0;
  const lleno = minimo ? Math.max(4, Math.min(98, (valorPremio / minimo) * 80)) : 4;
  const mal = !c.cumple;
  const celular = useCelular();
  const estado = calculando ? 'Calculando…' : mal ? `No cumple. Faltan ${c.falta} ${combo ? 'en premios' : celular ? 'de valor en el premio' : 'de valor de premio'}.` : combo && celular ? `Cumple. Tu combo ${c.justo ? 'está justo en el' : 'supera el'} mínimo.` : combo && !c.justo ? `Cumple. Te sobran ${formatearPesos(valorPremio - minimo)}.` : c.justo ? 'Cumple. Tu premio está justo en el mínimo.' : 'Cumple. Tu premio supera el mínimo.';
  return (
    <section className={`rw-c-tarjeta rw-c-regla${mal ? ' is-mal' : ''}`} aria-label={sinCortar(`Regla del ${pm}`)}>
      <dl>
        <div>
          <dt>Total emitido</dt>
          <dd>{sinCortar(c.totalEmitido)}</dd>
        </div>
        <div>
          <dt>Premio mínimo, {sinCortar(pm)}</dt>
          <dd>{sinCortar(c.premioMinimo)}</dd>
        </div>
      </dl>
      <div className="rw-c-regla__barra" aria-hidden="true">
        <i style={{ width: `${lleno}%` }} />
        <b />
      </div>
      <p aria-live="polite">
        <Icono nombre={calculando ? 'reloj' : mal ? 'alerta' : 'check'} tamano={20} />
        <span>{sinCortar(estado)}</span>
      </p>
    </section>
  );
}

export function FilaDesglose({ f, conOrigen }: { f: FilaCuenta; conOrigen?: boolean }) {
  return (
    <div className={`rw-c-desglose${f.total ? ' rw-c-desglose--total' : ''}`}>
      <dt>{f.concepto}</dt>
      <dd>{sinCortar(f.valor)}</dd>
      {f.base || (conOrigen && f.origen) ? (
        <dd className="rw-c-desglose__base">
          {f.base ? sinCortar(f.base) : null}
          {conOrigen && f.origen ? <Etiqueta tono={f.origen === 'ley' ? 'exito' : 'neutra'}>{f.origen === 'ley' ? 'Regla legal' : 'Supuesto'}</Etiqueta> : null}
        </dd>
      ) : null}
    </div>
  );
}

function Grupo({ titulo, filas, conOrigen }: { titulo?: string; filas: FilaCuenta[]; conOrigen?: boolean }) {
  if (!filas.length) return null;
  return (
    <div className="rw-c-cuentas__grupo">
      {titulo ? <h3>{titulo}</h3> : null}
      <dl>
        {filas.map((f) => (
          <FilaDesglose key={f.concepto} f={f} {...(conOrigen ? { conOrigen } : {})} />
        ))}
      </dl>
    </div>
  );
}

/** Bloque Menta «Te quedan», con los dos escenarios. */
function TeQuedan({ c, escenario, alCambiar, calculando }: { c: CuentasR8; escenario: Escenario; alCambiar: (e: Escenario) => void; calculando: boolean }) {
  const e = c[escenario];
  const otro = c[escenario === 'todo' ? 'parcial' : 'todo'];
  const celular = useCelular();
  return (
    <section className="rw-c-menta rw-c-quedan" aria-label="Lo que te queda">
      <Segmentado
        className="rw-c-segmentado"
        etiqueta="Escenario"
        activa={escenario}
        alCambiar={alCambiar}
        opciones={[
          { clave: 'todo', etiqueta: sinCortar(c.todo.titulo) },
          { clave: 'parcial', etiqueta: sinCortar(c.parcial.titulo) },
        ]}
      />
      <div className={calculando ? 'is-calculando' : undefined} aria-live="polite" aria-busy={calculando}>
        <p className="rw-c-quedan__rotulo">Te quedan</p>
        <p className="rw-c-quedan__cifra">{sinCortar(e.teQuedan)}</p>
        <p className="rw-c-quedan__rotulo">{celular && c.despuesDe ? c.despuesDe : sinCortar(e.base)}</p>
        <p className="rw-c-quedan__otro">
          {sinCortar(`${otro.titulo}, te quedan ${otro.teQuedan}`)}
          {celular && c.despuesDe ? null : <br />}
          {c.despuesDe ? (celular ? null : c.despuesDe) : (
            <>
              Ganancia estimada <b>{sinCortar(e.ganancia)}</b>, después del premio
            </>
          )}
        </p>
      </div>
    </section>
  );
}

/** «Cómo se calcula»: cada fila con su base y de dónde sale el porcentaje, en los dos escenarios. */
export function DialogoCalculo({ c, reglas, escenario, alCambiar, alCerrar }: { c: CuentasR8; reglas: ReglasRifa; escenario: Escenario; alCambiar: (e: Escenario) => void; alCerrar: () => void }) {
  const pm = reglas.porcentajes.premioMinimo;
  const id = 'rw-c-calculo';
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Cómo se calcula" ancho={600} pie={<Boton onClick={alCerrar}>Entendido</Boton>}>
      <Segmentado
        etiqueta="Escenario"
        activa={escenario}
        alCambiar={alCambiar}
        idPanel={() => id}
        opciones={[
          { clave: 'todo', etiqueta: sinCortar(c.todo.titulo) },
          { clave: 'parcial', etiqueta: sinCortar(c.parcial.titulo) },
        ]}
      />
      <div id={id} role="tabpanel" aria-label={c[escenario].titulo} className="rw-c-cuentas rw-c-cuentas--dialogo">
        <Grupo titulo="La regla" conOrigen filas={[{ concepto: 'Premio mínimo', base: `${formatearPorcentaje(pm.valor)} del total emitido`, valor: c.premioMinimo, origen: pm.origen }]} />
        <Grupo titulo="Pagas ahora" conOrigen filas={c.filasAdelanto} />
        <Grupo titulo="Al cerrar las ventas" conOrigen filas={c[escenario].filas} />
      </div>
      <p className="rw-c-pequeno">
        {c.notaAjuste} {NOTA_PORCENTAJES} Los valores finales los confirma Clover.
      </p>
    </Dialogo>
  );
}

/** El lateral de «Números y precio»: lo que te queda y las cuentas, o por qué no se ven. */
export function LateralCuentas({ c, reglas, calculando = false, inicial = null, previa }: { c: CuentasR8; reglas: ReglasRifa; calculando?: boolean; inicial?: Escenario | null; /** La vista previa, entre lo que te queda y las cuentas. */ previa?: ReactNode }) {
  const [escenario, setEscenario] = useState<Escenario>(inicial ?? 'todo');
  const [calculo, setCalculo] = useState(inicial !== null);
  const celular = useCelular();
  if (!c.cumple) {
    return (
      <section className="rw-c-tarjeta rw-c-sin-cuentas" aria-label="Las cuentas">
        <h2>{sinCortar(`Las cuentas aparecen cuando cumplas la regla del ${formatearPorcentaje(reglas.porcentajes.premioMinimo.valor)}`)}</h2>
        <p>Ajusta el precio, la cantidad o el premio para seguir.</p>
      </section>
    );
  }
  const filas = c[escenario].filas;
  return (
    <>
      <TeQuedan c={c} escenario={escenario} alCambiar={setEscenario} calculando={calculando} />
      {previa}
      <section className={`rw-c-cuentas-sec${calculando ? ' is-calculando' : ''}`} aria-label="Las cuentas">
        <div className="rw-c-cabeza">
          <h2>Las cuentas</h2>
          <Enlace onClick={() => setCalculo(true)}>Cómo se calcula</Enlace>
        </div>
        <div className="rw-c-cuentas">
          <Grupo titulo="Pagas ahora" filas={c.despuesDe && c.filasAdelanto.length ? [...c.filasAdelanto, { concepto: 'Total', grupo: 'cierre', valor: c.adelanto, total: true }] : c.filasAdelanto} />
          <Grupo titulo="Entra" filas={filas.filter((f) => f.grupo === 'entra')} />
          <Grupo titulo="Sale" filas={filas.filter((f) => f.grupo === 'sale')} />
          <Grupo filas={filas.filter((f) => f.grupo === 'cierre')} />
        </div>
        <p className="rw-c-pequeno">
          {c.notaAjuste} {NOTA_PORCENTAJES}
          {c.despuesDe && !celular ? ' Los gastos de escritura y traspaso van aparte.' : ''}
        </p>
        <Nota>{`${SIN_AUTORIZACION} Clover revisa tu identidad y el premio, y la aprueba a mano.`}</Nota>
      </section>
      {calculo ? <DialogoCalculo c={c} reglas={reglas} escenario={escenario} alCambiar={setEscenario} alCerrar={() => setCalculo(false)} /> : null}
    </>
  );
}
