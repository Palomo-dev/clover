'use client';

/** R17 · Liquidación en celular, igual que la app (`app/rifa/[id]/liquidacion.tsx`). Las cifras llegan calculadas de `liquidacion.tsx`. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatearCantidad, formatearFecha, formatearPesos, type Liquidacion, type OrigenPorcentaje, type Porcentajes, type ReglasRifa, type Rifa } from '@clover/datos-rifadores';
import { Bloque, Boton, Etiqueta, Icono, useIdioma } from '@clover/ui-web';
import type { Cuenta, GrupoCuenta } from '../cuenta';
import type { PasoLinea } from '../piezas-sorteo';
import { MarcoRifaApp, PasosApp } from './marco-rifa';
import { CifraApp, DockApp, EncabezadoRifaApp, EnlaceApp, FilaApp, FilasDatoApp, GrupoApp, SeccionApp, sinCorte, TarjetaApp, type FilaDato } from './piezas';

const ORDEN = ['Ventas', 'Derechos de explotación', 'Comisión de Clover'];

/** Los grupos en el orden de la app y con su manera de escribir las fórmulas. */
export function gruposApp(grupos: readonly GrupoCuenta[]): GrupoCuenta[] {
  const lugar = (g: GrupoCuenta) => (ORDEN.includes(g.titulo) ? ORDEN.indexOf(g.titulo) : ORDEN.length);
  return [...grupos]
    .sort((a, b) => lugar(a) - lugar(b))
    .map((g) => ({
      ...g,
      filas: g.filas.map(({ concepto, formula, valor }) => (concepto === 'Te devolvemos' ? { concepto, valor: g.neto } : { concepto, valor, ...(formula ? { formula: formula.replace(/, por ley$/, '') } : {}) })),
    }));
}

const origenDe = (titulo: string, p: Porcentajes): OrigenPorcentaje | undefined =>
  ({ 'Derechos de explotación': p.derechos, 'Comisión de Clover': p.comision, 'Gastos de administración': p.gastosAdministracion, 'Impuesto de timbre': p.timbre })[titulo]?.origen;

function ChipOrigen({ origen }: { origen: OrigenPorcentaje | undefined }) {
  const { t } = useIdioma();
  return origen ? <span><Etiqueta tono={origen === 'ley' ? 'exito' : 'pendiente'}>{t(origen === 'ley' ? 'Regla legal' : 'Supuesto')}</Etiqueta></span> : null;
}

export interface PropsLiquidacionCelular {
  rifa: Rifa;
  liq: Liquidacion;
  reglas: ReglasRifa;
  fase: 'espera' | 'revision' | 'aprobado' | 'transferido' | 'devuelto';
  guardada: boolean;
  vendidos: number;
  /** Banco y final de la cuenta; quién la tiene. */
  destino: string;
  titular: string;
  cuando: string;
  cuadra: boolean;
  cuenta: Cuenta;
  cuentaDelCombo: readonly FilaDato[] | null;
  pasos: readonly PasoLinea[];
  abierto: (g: GrupoCuenta) => boolean;
  alAlternar: (g: GrupoCuenta) => void;
  todos: boolean;
  alVerTodo: () => void;
  alBajar: () => void;
  alVerComprobante: () => void;
  atras?: (() => void) | undefined;
  soporte: string;
  capas: ReactNode;
}

export function LiquidacionCelular(p: PropsLiquidacionCelular) {
  const { rifa, liq, reglas, fase, guardada, cuenta } = p;
  const { t } = useIdioma();
  const base = `/rifas/${encodeURIComponent(rifa.id)}`;
  const combo = liq.combo;
  const transferido = fase === 'transferido';
  const devuelto = fase === 'devuelto';
  const fuerte = transferido || combo ? '' : ' is-verde';
  const descontada = liq.comisionDescontada !== undefined;
  const accion = devuelto ? (
    <Link className="cl-btn cl-btn--compra" href="/cuenta/banco">{t('Revisar datos bancarios')}</Link>
  ) : transferido ? (
    <Boton onClick={p.alVerComprobante}>{t('Ver comprobante')}</Boton>
  ) : guardada ? (
    <Link className="cl-btn" href={`${base}/entrega`}>{t('Ver las entregas')}</Link>
  ) : combo ? (
    <Boton icono="descargar" onClick={p.alBajar}>{t('Descargar en PDF')}</Boton>
  ) : fase === 'espera' ? (
    <Link className="cl-btn cl-btn--compra" href={`${base}/entrega`}>{t('Ir a la entrega')}</Link>
  ) : null;
  const resultado: FilaDato[] = [
    { concepto: 'Te desembolsamos', valor: formatearPesos(liq.desembolso) },
    ...(descontada
      ? []
      : [
          { concepto: 'Pagaste por adelantado', valor: formatearPesos(-liq.adelanto), ...(cuenta.textoAdelanto ? { detalle: cuenta.textoAdelanto } : {}) },
          { concepto: 'Después de costos', valor: formatearPesos(cuenta.despuesDeCostos), fuerte: true },
        ]),
    { concepto: 'Valor del premio', valor: formatearPesos(-rifa.premio.valor), detalle: rifa.premio.nombre },
    { concepto: 'Te queda', valor: formatearPesos(cuenta.teQueda), fuerte: true },
  ];

  return (
    <MarcoRifaApp rifa={rifa} tono={null} titulo={combo ? 'Tu pago' : 'Liquidación'} aire={24} capas={p.capas} {...(p.atras ? { atras: p.atras } : {})}>
      <div className="rwa-pila">
        {combo ? null : <EncabezadoRifaApp rifa={rifa} lado={44} detalle={`${formatearCantidad(p.vendidos)} boletos vendidos · Sorteo ${formatearFecha(rifa.fechaSorteo)}`} />}
        {guardada && combo ? (
          <Bloque tono="pino" className="rwa-bloque rwa-bloque--2">
            <Icono nombre="candado" tamano={24} className="rwa-candado" />
            <p className="rwa-pief">{t('Está guardado')}</p>
            <CifraApp valor={formatearPesos(liq.desembolso)} />
            <p className="rwa-fuerte">{t(`Te lo enviamos cuando entregues los ${combo.total} premios. ${combo.entregados ? `Vas en ${combo.entregados}.` : 'Todavía no has entregado ninguno.'}`)}</p>
          </Bloque>
        ) : (
          <Bloque tono={transferido || combo ? 'trebol' : 'menta'} className="rwa-bloque rwa-bloque--2">
            <p className={`rwa-pief${fuerte}`}>{t(combo ? 'Te enviamos' : transferido ? 'Te desembolsamos' : 'Te vamos a desembolsar')}</p>
            <CifraApp valor={formatearPesos(liq.desembolso)} className={fuerte.trim()} />
            {(devuelto ? ['La plata sigue segura en Clover'] : [p.destino, p.titular, transferido ? p.cuando : fase === 'aprobado' && p.cuando ? `Llega el ${p.cuando}` : '']).map((x) => (x ? <p key={x} className={`rwa-fuerte${fuerte}`}>{t(x)}</p> : null))}
          </Bloque>
        )}
        {devuelto ? (
          <div className="rwa-tarjeta rwa-devuelto" role="alert">
            <h2 className="rwa-h3"><Icono nombre="alerta" tamano={24} />{t('Tu banco devolvió la transferencia')}</h2>
            <p className="rwa-cuerpo is-2">{t(liq.devuelto?.motivo ? `${liq.devuelto.motivo.replace(/\.$/, '')}. Revisa tu cuenta y la enviamos otra vez.` : 'Revisa tus datos bancarios y la enviamos otra vez.')}</p>
          </div>
        ) : null}
        {p.cuadra ? null : (
          <div className="rwa-tarjeta rwa-sinred" role="status">
            <Icono nombre="info" tamano={20} />
            <p className="rwa-pief">{t('Estamos revisando esta cuenta. Escríbenos si tienes dudas.')}</p>
            <EnlaceApp href={p.soporte} etiqueta="Escribir a soporte">Escribir</EnlaceApp>
          </div>
        )}
      </div>

      {guardada ? null : (
        <SeccionApp arriba={0} titulo="Cómo va">
          <PasosApp pasos={p.pasos} iguales />
        </SeccionApp>
      )}

      <SeccionApp arriba={0} titulo="La cuenta" accion={combo ? undefined : <EnlaceApp alTocar={p.alVerTodo}>{p.todos ? 'Cerrar los grupos' : 'Ver todo'}</EnlaceApp>}>
        <TarjetaApp className={combo ? 'rwa-tarjeta--datos' : 'rwa-tarjeta--datos rwa-cuenta'}>
          {p.cuentaDelCombo ? (
            <FilasDatoApp filas={p.cuentaDelCombo} />
          ) : (
            <>
              {gruposApp(cuenta.grupos).map((g) => (
                <GrupoDeCuenta key={g.titulo} grupo={g} abierto={p.abierto(g)} alAlternar={() => p.alAlternar(g)} porcentajes={reglas.porcentajes} />
              ))}
              <div className="rwa-cuenta__total">
                <p className="rwa-entre"><span className="rwa-fuerte">{t('Desembolso')}</span><b className="rwa-h3">{formatearPesos(liq.desembolso)}</b></p>
                <p className="rwa-pie is-2">{t(descontada ? 'Ventas netas − comisión' : 'Ventas netas + lo que te devolvemos')}</p>
              </div>
            </>
          )}
        </TarjetaApp>
      </SeccionApp>

      {guardada ? (
        <div className="rwa-tarjeta rwa-gris">
          <Icono nombre="info" tamano={20} />
          <p className="rwa-cuerpo">{t('No lo mandamos por partes: así quien ganó sabe que va a recibir todo.')}</p>
        </div>
      ) : null}

      {devuelto || !p.cuadra || combo ? null : (
        <SeccionApp arriba={0} titulo="Tu resultado">
          <TarjetaApp className="rwa-tarjeta--datos">
            <FilasDatoApp filas={resultado} />
          </TarjetaApp>
          <div className="rwa-notas">
            {cuenta.poliza > 0 ? (
              <p className="rwa-pie is-2">{t(`La póliza (${String(reglas.porcentajes.poliza.valor).replace('.', ',')} % del valor del premio) no se devuelve.`)} <ChipOrigen origen={reglas.porcentajes.poliza.origen} /></p>
            ) : null}
            <p className="rwa-pie is-2">{t('Es una referencia para ti. No incluye impuestos ni otros gastos de tu empresa. Los valores finales los confirma Clover.')}</p>
          </div>
        </SeccionApp>
      )}

      <GrupoApp>
        {combo && !guardada && !transferido && !devuelto ? null : <FilaApp icono="descargar" titulo="Descargar en PDF" alTocar={p.alBajar} />}
        <FilaApp icono="mensajes" titulo="¿Algo no cuadra? Escríbenos" href={p.soporte} />
      </GrupoApp>
      {accion ? <DockApp>{accion}</DockApp> : null}
    </MarcoRifaApp>
  );
}

/** Un grupo de la cuenta: cerrado dice cuánto suma; abierto, cada renglón con su fórmula y de dónde sale. */
function GrupoDeCuenta({ grupo, abierto, alAlternar, porcentajes }: { grupo: GrupoCuenta; abierto: boolean; alAlternar: () => void; porcentajes: Porcentajes }) {
  const { t } = useIdioma();
  const id = `r17-${grupo.titulo.replace(/\s/g, '-').toLowerCase()}`;
  return (
    <div className="rwa-cuenta__grupo">
      <button type="button" aria-expanded={abierto} aria-controls={id} onClick={alAlternar}>
        <span className="rwa-fuerte">{t(grupo.titulo)}</span>
        <b className="rwa-dato">{grupo.neto}</b>
        <Icono nombre={abierto ? 'arriba' : 'abajo'} tamano={20} />
      </button>
      <div id={id} hidden={!abierto}>
        <ChipOrigen origen={origenDe(grupo.titulo, porcentajes)} />
        {grupo.filas.map((f) => (
          <div key={f.concepto}>
            <div className="rwa-entre rwa-pief">
              <div>
                <p>{t(f.concepto)}</p>
                {f.formula ? <p className="rwa-pie is-2">{t(sinCorte(f.formula))}</p> : null}
              </div>
              <span>{f.valor}</span>
            </div>
            {f.concepto === 'Pasarela de pagos' ? <ChipOrigen origen={porcentajes.pasarela.origen} /> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** «Te enviamos hoy», «Te enviamos mañana» o con su fecha: el pago que sale solo. */
export function cuandoSale(programado: string, ahora: number = Date.now()): string {
  const dia = (x: number) => new Date(x - 5 * 3600_000).toISOString().slice(0, 10);
  const d = dia(Date.parse(programado));
  if (d <= dia(ahora)) return 'Te enviamos hoy';
  if (d === dia(ahora + 86_400_000)) return 'Te enviamos mañana';
  return `Te enviamos el ${formatearFecha(d)}`;
}

/** El servidor solo programa el pago si todo esto se cumple. */
export function PagoSoloCelular({ liq, rifa, alVerCuenta }: { liq: Liquidacion; rifa: Rifa; alVerCuenta: () => void }) {
  const { t } = useIdioma();
  return (
    <MarcoRifaApp rifa={rifa} tono={null} titulo="" aire={24}>
      <h1 className="cl-solo-lector">{t('Liquidación')}</h1>
      <Bloque tono="trebol" className="rwa-bloque rwa-bloque--2">
        <p className="rwa-pief">{t(liq.programadoPara ? cuandoSale(liq.programadoPara) : 'Te enviamos')}</p>
        <CifraApp valor={formatearPesos(liq.desembolso)} />
        <p className="rwa-fuerte">{rifa.premio.nombre} · {t('Llega el próximo día hábil')}</p>
      </Bloque>
      <SeccionApp arriba={0} titulo="Todo salió en orden">
        <ul className="rwa-tarjeta rwa-enorden">
          {['Acta firmada por las dos partes', 'Clover validó la entrega', 'La cuenta está a tu nombre', 'Sin reclamos abiertos'].map((x) => (
            <li key={x} className="rwa-fuerte"><i aria-hidden="true"><Icono nombre="check" tamano={16} /></i>{t(x)}</li>
          ))}
        </ul>
      </SeccionApp>
      <p className="rwa-pie is-2">{t(liq.textoPagoSolo ?? 'Por debajo del tope, el pago sale solo si todo está en orden. Por encima, lo aprueban dos personas.')}</p>
      <DockApp><Boton onClick={alVerCuenta}>{t('Ver la cuenta completa')}</Boton></DockApp>
    </MarcoRifaApp>
  );
}
