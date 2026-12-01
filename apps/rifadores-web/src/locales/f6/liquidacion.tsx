'use client';

/**
 * R17 · Liquidación (rweb/f6.md, plantilla Tablero). Mesas: R17-1440 (transferido),
 * `?estado=revision` y `?estado=comprobante` (diálogo del comprobante). Variantes sin mesa:
 * `aprobado`, `devuelto`, `cargando` y `error`. Todas las cifras salen de `obtenerLiquidacion`;
 * los porcentajes y su origen («Supuesto» o «Regla legal»), de `obtenerReglas`.
 * La línea del desembolso trae los pasos hechos y el actual (`actual: true`, sin fecha si aún no
 * ocurre): el actual se muestra en curso. La cuenta de destino y el texto de la doble aprobación salen
 * de la API cuando vienen.
 */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import {
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  formatearPorcentaje,
  MENOS,
  type EstadoDesembolso,
  type Liquidacion,
  type OrigenPorcentaje,
  type ReglasRifa,
  type ResultadoSorteo,
  type Rifa,
  type Rifador,
} from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/dialogo';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { EtiquetaContorno, FranjaLegal, migasRifa, Paso, TituloConEtiqueta, useRifaId, type EstadoPaso } from './comunes';
import { REFERENCIA_LIQUIDACION } from './datos-locales';

interface DatosLiquidacion {
  rifa: Rifa;
  liquidacion: Liquidacion | null;
  reglas: ReglasRifa;
  rifador: Rifador;
  resultado: ResultadoSorteo | null;
}

type Fase = 'revision' | 'aprobado' | 'transferido' | 'devuelto';

export function LiquidacionRifa() {
  const id = useRifaId();
  const variante = useVariante();
  const datos = useDatos<DatosLiquidacion>(async (r) => {
    const [rifa, liquidacion, reglas, rifador, resultado] = await Promise.all([r.obtenerRifa(id), r.obtenerLiquidacion(id), r.obtenerReglas(), r.obtenerRifador(), r.obtenerResultado(id)]);
    return { rifa, liquidacion, reglas, rifador, resultado };
  }, [id]);

  if (variante === 'error' || datos.estado === 'error' || (datos.estado === 'listo' && !datos.datos.liquidacion)) {
    return (
      <MarcoEscritorio activo="rifas" migas="Mis rifas" titulo="Liquidación">
        <ErrorCarga titulo="No pudimos cargar tu liquidación. Revisa tu conexión." texto="" reintentar={datos.recargar} />
      </MarcoEscritorio>
    );
  }
  if (variante === 'cargando' || datos.estado === 'cargando') {
    return (
      <MarcoEscritorio activo="rifas" migas="Mis rifas" titulo="Liquidación">
        <Cargando texto="Cargando la liquidación…" />
      </MarcoEscritorio>
    );
  }
  const d = datos.datos;
  const liq = d.liquidacion as Liquidacion;
  const forzada = variante === 'revision' || variante === 'aprobado' || variante === 'devuelto';
  const fase: Fase = forzada ? (variante as Fase) : faseReal(liq);
  return <Pantalla d={d} liq={liq} fase={fase} real={!forzada} comprobanteAbierto={variante === 'comprobante'} />;
}

const PASOS_DESEMBOLSO: readonly EstadoDesembolso[] = ['Entrega registrada', 'En revisión', 'Aprobado', 'Transferido'];

/** Fase según la línea: el paso marcado `actual` manda; sin él (fuente de ejemplo), el último paso con fecha. */
function faseReal(liq: Liquidacion): Fase {
  const enCurso = liq.linea.find((l) => l.actual);
  if (enCurso) return enCurso.estado === 'Transferido' ? (enCurso.fecha ? 'transferido' : 'aprobado') : 'revision';
  const ultimo = liq.linea[liq.linea.length - 1];
  return ultimo?.estado === 'Transferido' && ultimo.fecha ? 'transferido' : 'revision';
}

/** Chip «Supuesto» o «Regla legal» según el origen del porcentaje. */
function Origen({ origen }: { origen: OrigenPorcentaje }) {
  return <span className="w6-supuesto">{origen === 'ley' ? 'Regla legal' : 'Supuesto'}</span>;
}

function Fila({ titulo, formula, valor }: { titulo: ReactNode; formula?: ReactNode; valor: string }) {
  return (
    <div className="w6-desglose__fila">
      <div>
        <p>{titulo}</p>
        {formula ? <small>{formula}</small> : null}
      </div>
      <span>{valor}</span>
    </div>
  );
}

const ETIQUETA: Record<Fase, string> = { revision: 'En revisión', aprobado: 'Aprobado', transferido: 'Transferido', devuelto: 'Pago devuelto' };

function Pantalla({ d, liq, fase, real, comprobanteAbierto }: { d: DatosLiquidacion; liq: Liquidacion; fase: Fase; real: boolean; comprobanteAbierto: boolean }) {
  const { rifa, reglas, rifador } = d;
  // Referencia del comprobante: marcador de la escena, solo con la fuente de ejemplo.
  const escena = useRepositorio().origen === 'ejemplo';
  const [comprobante, setComprobante] = useState(comprobanteAbierto);
  const p = reglas.porcentajes;
  const emitido = rifa.boletos * rifa.precio;
  const vendidos = Math.round(liq.ventas / rifa.precio);
  const derechosAdelanto = liq.derechosAjustados + liq.devolucionDerechos;
  const comisionAdelanto = liq.comisionAjustada + liq.devolucionComision;
  const poliza = liq.adelanto - derechosAdelanto - comisionAdelanto;
  const netoCostos = liq.desembolso - liq.adelanto;
  const netoPremio = netoCostos - rifa.premio.valor;
  const cuenta = rifador.cuentaBancaria;
  // Cuenta de destino: la de la API si viene; si no, la cuenta bancaria del rifador.
  const destino = liq.cuentaDestino;
  const terminaEn = destino?.terminaEn || liq.cuentaTerminaEn;
  const titular = destino?.titular || cuenta?.titular || rifador.nombre;
  const tipoCuenta = destino ? `${destino.banco} · ${destino.tipo}` : (cuenta?.tipo ?? '');
  const transferido = fase === 'transferido';
  const etiqueta = transferido ? (
    <span className="cl-etiqueta cl-etiqueta--exito">
      <Icono nombre="check" tamano={16} />
      Transferido
    </span>
  ) : (
    <EtiquetaContorno>{real && liq.estadoTexto ? liq.estadoTexto : ETIQUETA[fase]}</EtiquetaContorno>
  );

  // Línea de tiempo del desembolso: siempre los cuatro pasos. Hechos antes del actual, el actual en curso
  // (aunque no tenga fecha) y los siguientes pendientes. El paso `actual` de la API manda sobre la fase.
  const indiceActual: Record<Fase, number> = { revision: 1, aprobado: 3, transferido: 4, devuelto: 3 };
  const enCurso = real ? liq.linea.find((l) => l.actual) : undefined;
  const actual = enCurso ? PASOS_DESEMBOLSO.indexOf(enCurso.estado) : indiceActual[fase];
  const fechaDe = (e: EstadoDesembolso) => liq.linea.find((l) => l.estado === e)?.fecha;
  const textos = (e: EstadoDesembolso, i: number): { fecha?: string; texto?: ReactNode } => {
    const nota = enCurso && i === actual && enCurso.nota ? enCurso.nota : undefined;
    if (e === 'En revisión') {
      const desde = i <= actual ? (fechaDe('En revisión') ?? fechaDe('Entrega registrada')) : undefined;
      return { ...(desde ? { fecha: `Desde el ${formatearFecha(desde)}` } : {}), ...(nota ? { texto: nota } : {}) };
    }
    const f = fechaDe(e);
    if (e === 'Aprobado') {
      return {
        ...(i < actual && f ? { fecha: formatearFecha(f) } : {}),
        ...(liq.dobleAprobacion
          ? {
              texto: liq.textoDobleAprobacion ? (
                liq.textoDobleAprobacion
              ) : (
                <>
                  Con doble aprobación, por ser más de <span className="w6-mono">{formatearPesos(reglas.umbralDobleAprobacion)}</span>.
                </>
              ),
            }
          : nota
            ? { texto: nota }
            : {}),
      };
    }
    if (e === 'Transferido') {
      if (fase === 'aprobado' && f) return { fecha: `Programado para el ${formatearFecha(f)}` };
      return { ...(i < actual && f ? { fecha: `${formatearFecha(f)} · Cuenta terminada en ${terminaEn}` } : {}), ...(nota ? { texto: nota } : {}) };
    }
    return { ...(i < actual && f ? { fecha: formatearFecha(f) } : {}), ...(nota ? { texto: nota } : {}) };
  };

  const formulaDesembolso = `${formatearPesos(liq.ventas)} ${MENOS} ${formatearPesos(liq.pasarela)} + ${formatearPesos(liq.devolucionDerechos)} + ${formatearPesos(liq.devolucionComision)}`;

  return (
    <MarcoEscritorio
      activo="rifas"
      migas={migasRifa(rifa)}
      titulo={<TituloConEtiqueta titulo="Liquidación" etiqueta={etiqueta} />}
      acciones={
        <button className="cl-btn cl-btn--secundario" type="button">
          <Icono nombre="descargar" tamano={20} />
          Descargar la liquidación en PDF
        </button>
      }
      sinContenido
    >
      <FranjaLegal
        rifa={rifa}
        extra={
          <span>
            <span className="w6-mono">{formatearCantidad(vendidos)}</span> de <span className="w6-mono">{formatearCantidad(rifa.boletos)}</span> boletos vendidos
          </span>
        }
      />
      <main className="w6-contenido r6-contenido">
        <div className="w6-cifras">
          <div className="w6-cifra">
            <span className="w6-cifra__nombre">{transferido ? 'Te desembolsamos' : 'Te vamos a desembolsar'}</span>
            <span className="w6-cifra__valor" data-prueba="desembolso">
              {formatearPesos(liq.desembolso)}
            </span>
            <span className="w6-cifra__nota">
              {destino ? `A ${destino.banco} · ${destino.tipo}` : 'A la cuenta'} terminada en <span className="w6-mono">{terminaEn}</span> · {titular}
            </span>
          </div>
          <div className="w6-cifra">
            <span className="w6-cifra__nombre">Pagaste por adelantado</span>
            <span className="w6-cifra__valor">{formatearPesos(liq.adelanto)}</span>
            <span className="w6-cifra__nota">
              Derechos <span className="w6-mono">{formatearPesos(derechosAdelanto)}</span> + comisión <span className="w6-mono">{formatearPesos(comisionAdelanto)}</span> + póliza <span className="w6-mono">{formatearPesos(poliza)}</span>{' '}
              <Origen origen={p.poliza.origen} />
            </span>
          </div>
          <div className="w6-cifra">
            <span className="w6-cifra__nombre">Neto después de costos</span>
            <span className="w6-cifra__valor">{formatearPesos(netoCostos)}</span>
          </div>
          <div className="w6-cifra">
            <span className="w6-cifra__nombre">Neto después del premio</span>
            <span className="w6-cifra__valor">{formatearPesos(netoPremio)}</span>
            <span className="w6-cifra__nota">
              Valor del premio · <span className="w6-mono">{formatearPesos(-rifa.premio.valor)}</span>
            </span>
          </div>
        </div>
        <div className="w6-pie" style={{ margin: '16px 0 24px' }}>
          <p>
            La póliza (<span className="w6-mono">{formatearPorcentaje(p.poliza.valor)}</span> del valor del premio) no se devuelve.
          </p>
          <p>Este resultado es una referencia para ti. No incluye impuestos ni otros gastos de tu empresa.</p>
        </div>
        <div className="w-reticula">
          <section className="w6-tarjeta w-c8" aria-label="Desglose">
            <h2 className="w6-h3">Desglose</h2>
            <p className="w6-desglose__grupo">Ventas</p>
            <Fila titulo="Boletos vendidos" formula={`${formatearCantidad(vendidos)} × ${formatearPesos(rifa.precio)}`} valor={formatearPesos(liq.ventas)} />
            <Fila
              titulo={
                <>
                  Pasarela de pagos <Origen origen={p.pasarela.origen} />
                </>
              }
              formula={`${formatearPorcentaje(p.pasarela.valor)} de lo vendido`}
              valor={formatearPesos(-liq.pasarela)}
            />
            <p className="w6-desglose__grupo">
              Derechos de explotación <Origen origen={p.derechos.origen} />
            </p>
            <Fila titulo="Pagaste por adelantado" formula={`${formatearPorcentaje(p.derechos.valor)} de ${formatearPesos(emitido)} emitidos`} valor={formatearPesos(derechosAdelanto)} />
            <Fila titulo="Corresponden a lo vendido" formula={`${formatearPorcentaje(p.derechos.valor)} de ${formatearPesos(liq.ventas)}`} valor={formatearPesos(liq.derechosAjustados)} />
            <Fila titulo="Te devolvemos" valor={formatearPesos(liq.devolucionDerechos, { signo: true })} />
            <p className="w6-desglose__grupo">
              Comisión de Clover <Origen origen={p.comision.origen} />
            </p>
            <Fila titulo="Pagaste por adelantado" formula={`${formatearPorcentaje(p.comision.valor)} de ${formatearPesos(emitido)} emitidos`} valor={formatearPesos(comisionAdelanto)} />
            <Fila titulo="Corresponde a lo vendido" formula={`${formatearPorcentaje(p.comision.valor)} de ${formatearPesos(liq.ventas)}`} valor={formatearPesos(liq.comisionAjustada)} />
            <Fila titulo="Te devolvemos" valor={formatearPesos(liq.devolucionComision, { signo: true })} />
            <div className="w6-desglose__fila w6-desglose__total">
              <div>
                <p>Desembolso</p>
                <small>{formulaDesembolso}</small>
              </div>
              <span>{formatearPesos(liq.desembolso)}</span>
            </div>
            <p className="w6-pie" style={{ marginTop: 12 }}>
              Porcentajes de ejemplo. Los valores finales los confirma Clover.
            </p>
          </section>

          <section className="w6-tarjeta w-c4 r6-fija" aria-label="Estado del desembolso">
            <h2 className="w6-h3" style={{ marginBottom: 20 }}>
              Estado del desembolso
            </h2>
            {fase === 'revision' ? (
              <div className="cl-aviso" style={{ marginBottom: 20 }}>
                <Icono nombre="reloj" />
                <p>Liberamos tu desembolso cuando Clover valide la entrega del premio.</p>
              </div>
            ) : null}
            {fase === 'devuelto' ? (
              <div className="cl-aviso cl-aviso--alerta" style={{ marginBottom: 20 }} role="alert">
                <Icono nombre="alerta" className="r6-icono-negro" />
                <p>El banco devolvió la transferencia a la cuenta terminada en {terminaEn}. Revisa tus datos bancarios y la volvemos a enviar.</p>
              </div>
            ) : null}
            <ol className="cl-pasos" aria-label="Pasos del desembolso">
              {PASOS_DESEMBOLSO.map((paso, i) => {
                const estado: EstadoPaso = i < actual ? 'hecho' : i === actual ? 'actual' : 'pendiente';
                const t = textos(paso, i);
                return <Paso key={paso} estado={estado} n={i + 1} titulo={paso} fecha={t.fecha} texto={t.texto} envuelto />;
              })}
            </ol>
            {fase === 'devuelto' ? (
              <Link className="cl-btn cl-btn--bloque" href="/cuenta/banco" style={{ marginTop: 24 }}>
                Revisar datos bancarios
              </Link>
            ) : transferido ? (
              <button className="cl-btn cl-btn--bloque" type="button" style={{ marginTop: 24 }} onClick={() => setComprobante(true)}>
                Ver comprobante
              </button>
            ) : (
              <>
                <p className="w6-pie" style={{ marginTop: 24 }} id="r6-ayuda-comprobante">
                  El comprobante aparece cuando hagamos la transferencia.
                </p>
                <button className="cl-btn cl-btn--bloque" type="button" disabled aria-describedby="r6-ayuda-comprobante" style={{ marginTop: 8 }}>
                  Ver comprobante
                </button>
              </>
            )}
            <Link className="cl-btn cl-btn--texto cl-btn--bloque" href="/historial?seccion=soporte" style={{ marginTop: 8 }}>
              ¿Algo no cuadra? Escríbenos
            </Link>
          </section>
        </div>
      </main>

      {comprobante ? (
        <Dialogo etiqueta="Comprobante de transferencia" alCerrar={() => setComprobante(false)} className="r6-dialogo-comprobante">
          <div className="w6-tarjeta__cabeza">
            <h2 className="w6-h3 r6-foco-titulo" tabIndex={-1} data-foco-inicial>
              Comprobante de transferencia
            </h2>
            <button className="cl-btn-icono" type="button" aria-label="Cerrar" style={{ margin: '-8px -8px 0 0' }} onClick={() => setComprobante(false)}>
              <Icono nombre="cerrar" />
            </button>
          </div>
          <div className="w6-datos">
            <div className="w6-datos__fila">
              <span>Fecha</span>
              <span>{fechaDe('Transferido') ? formatearFecha(fechaDe('Transferido') as string) : ''}</span>
            </div>
            <div className="w6-datos__fila">
              <span>Valor</span>
              <span>{formatearPesos(liq.desembolso)}</span>
            </div>
            <div className="w6-datos__fila">
              <span>Titular</span>
              <span className="w6-texto">{titular}</span>
            </div>
            <div className="w6-datos__fila">
              <span>NIT</span>
              <span>{cuenta?.documentoTitular ?? rifador.nit}</span>
            </div>
            <div className="w6-datos__fila">
              <span>Cuenta</span>
              <span className="w6-texto">
                {tipoCuenta} terminada en <span className="w6-dato">{terminaEn}</span>
              </span>
            </div>
            {escena ? (
              <div className="w6-datos__fila">
                <span>Referencia</span>
                <span>{REFERENCIA_LIQUIDACION}</span>
              </div>
            ) : null}
          </div>
          <div className="w-dialogo__botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setComprobante(false)}>
              Cerrar
            </button>
            <button className="cl-btn" type="button">
              <Icono nombre="descargar" tamano={20} />
              Descargar (PDF)
            </button>
          </div>
        </Dialogo>
      ) : null}
    </MarcoEscritorio>
  );
}
