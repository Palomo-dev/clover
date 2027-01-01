'use client';

/**
 * R17 · Liquidación: cuánto te desembolsa Clover, en qué va el pago y la cuenta grupo por grupo.
 * Tableros: Liquidacion, LiqDetalle, LiqNoCuadra, LiqAprobada, LiqTransferida, LiqComprobante, LiqDevuelta y LiqCargando.
 *
 * Abre en lo que diga la línea del desembolso. `?estado=` para revisar: espera, revision, detalle, no-cuadra, aprobado, devuelto,
 * comprobante, negativo, sin-liquidacion, cargando, error.
 * Las cifras salen de `obtenerLiquidacion` y los porcentajes de `obtenerReglas`. La hora de los pasos y la referencia del
 * comprobante todavía no vienen del servidor: solo salen con los datos de ejemplo.
 */
import Link from 'next/link';
import { useCallback, useState } from 'react';
import {
  formatearFecha,
  formatearPesos,
  formatearPorcentaje,
  type Conversacion,
  type EstadoDesembolso,
  type Liquidacion,
  type ReglasRifa,
  type ResultadoSorteo,
  type Rifa,
  type Rifador,
  type PedidoDescarga,
} from '@clover/datos-rifadores';
import { Bloque, Boton, Icono, useIdioma } from '@clover/ui-web';
import { descargar } from '@/datos/descargas';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { AvisoFlotante, Dialogo, EstadoCentrado, useCelular } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { LiquidacionCelular, PagoSoloCelular } from './celular/liquidacion';
import { MarcoEsperaApp, MarcoRifaApp } from './celular/marco-rifa';
import { EstadoApp, FilasDatoApp, HojaApp } from './celular/piezas';
import { rutaConversacion, useRifaId } from './comunes';
import { cuentaDe, type GrupoCuenta } from './cuenta';
import { cuentaCombo, esperaEntregas, PagoGuardado, pasosCombo } from './liquidacion-combo';
import { REFERENCIA_LIQUIDACION } from './datos-locales';
import { bajarPdf } from './pdf';
import { Acciones, CargandoRifa, Datos, ErrorRifa, Fila, Filas, LineaPasos, MarcoRifa, type Dato, type PasoLinea } from './piezas-sorteo';

interface DatosLiquidacion {
  rifa: Rifa;
  liquidacion: Liquidacion | null;
  reglas: ReglasRifa;
  rifador: Rifador;
  resultado: ResultadoSorteo | null;
  conversaciones: Conversacion[];
}

type Fase = 'espera' | 'revision' | 'aprobado' | 'transferido' | 'devuelto';

const POR_VARIANTE: Record<string, Fase> = {
  espera: 'espera',
  revision: 'revision',
  detalle: 'revision',
  'no-cuadra': 'revision',
  negativo: 'revision',
  aprobado: 'aprobado',
  devuelto: 'devuelto',
  comprobante: 'transferido',
};

const SOPORTE = '/historial?seccion=soporte';
/** Horas de la escena de ejemplo. */
const HORAS: Partial<Record<EstadoDesembolso | 'devuelta', string>> = { 'Entrega registrada': '10:35', Transferido: '14:08', devuelta: '15:40' };

export function LiquidacionRifa() {
  const id = useRifaId();
  const variante = useVariante();
  const datos = useDatos<DatosLiquidacion>(async (r) => {
    const [rifa, liquidacion, reglas, rifador, resultado, conversaciones] = await Promise.all([
      r.obtenerRifa(id),
      r.obtenerLiquidacion(id),
      r.obtenerReglas(),
      r.obtenerRifador(),
      r.obtenerResultado(id),
      r.listarConversaciones(),
    ]);
    return { rifa, liquidacion, reglas, rifador, resultado, conversaciones };
  }, [id]);

  const celular = useCelular();
  const fallo = variante === 'error' || datos.estado === 'error';
  if (celular && (fallo || variante === 'cargando' || datos.estado !== 'listo')) {
    return <MarcoEsperaApp id={id} titulo="Liquidación" {...(fallo ? { error: 'No pudimos cargar tu liquidación' } : {})} texto="Revisa tu conexión e intenta de nuevo. Tu plata sigue segura en Clover." alReintentar={datos.recargar} cargando="Cargando tu liquidación" filas={4} />;
  }
  if (fallo) return <ErrorRifa id={id} tituloCelular="Liquidación" titulo="No pudimos cargar tu liquidación" alReintentar={datos.recargar} />;
  if (variante === 'cargando' || datos.estado === 'cargando') return <CargandoRifa id={id} titulo="Liquidación" etiqueta="Cargando tu liquidación" />;
  const d = datos.datos;
  return <Pantalla key={variante} d={d} liq={variante === 'sin-liquidacion' ? null : d.liquidacion} variante={variante} />;
}

/** El paso marcado `actual` manda; sin él, el último paso con fecha. */
export function faseReal(liq: Liquidacion): Fase {
  if (liq.devuelto) return 'devuelto';
  const paso = liq.linea.find((l) => l.actual) ?? [...liq.linea].reverse().find((l) => l.fecha);
  if (!paso || (paso.estado === 'Entrega registrada' && paso.actual && !paso.fecha)) return 'espera';
  if (paso.estado === 'Transferido') return paso.fecha ? 'transferido' : 'aprobado';
  return paso.estado === 'Aprobado' && paso.fecha ? 'aprobado' : 'revision';
}

function pasosDe(liq: Liquidacion, fase: Fase, reglas: ReglasRifa, escena: boolean, devuelta: string): PasoLinea[] {
  const paso = (e: EstadoDesembolso) => liq.linea.find((l) => l.estado === e);
  const fecha = (e: EstadoDesembolso) => {
    const f = paso(e)?.fecha;
    return f ? `${formatearFecha(f)}${escena && HORAS[e] ? ` · ${HORAS[e]}` : ''}` : '';
  };
  const nota = liq.linea.find((l) => l.actual)?.nota ?? '';
  const doble = liq.textoDobleAprobacion ?? (liq.dobleAprobacion ? `La revisan dos personas, por ser más de ${formatearPesos(reglas.umbralDobleAprobacion)}` : '');
  const aprobada = fase === 'aprobado' || fase === 'transferido' || fase === 'devuelto';
  return [
    { titulo: 'Entrega registrada', detalle: fase === 'espera' ? nota || 'Haz el acta cuando entregues el premio' : fecha('Entrega registrada'), estado: fase === 'espera' ? 'actual' : 'hecho' },
    {
      titulo: 'En revisión',
      detalle: aprobada && fecha('En revisión') ? fecha('En revisión') : doble || (fase === 'revision' && nota) || 'La revisa una persona de Clover',
      estado: aprobada ? 'hecho' : fase === 'revision' ? 'actual' : 'pendiente',
    },
    { titulo: 'Aprobado', detalle: aprobada ? fecha('Aprobado') : liq.dobleAprobacion ? 'Faltan las dos revisiones' : 'Falta la revisión', estado: aprobada ? 'hecho' : 'pendiente' },
    ...(fase === 'devuelto' ? [{ titulo: 'El banco la devolvió', detalle: devuelta, estado: 'observacion' } satisfies PasoLinea] : []),
    {
      titulo: 'Transferido',
      detalle: fase === 'transferido' ? fecha('Transferido') : fase === 'devuelto' ? 'Cuando corrijas la cuenta' : (fase === 'aprobado' && nota) || (reglas.pagoDiasHabiles ? `Llega en máximo ${reglas.pagoDiasHabiles} días hábiles` : 'Llega en 1 día hábil'),
      estado: fase === 'transferido' ? 'hecho' : fase === 'aprobado' ? 'actual' : 'pendiente',
    },
  ];
}

function Pantalla({ d, liq, variante }: { d: DatosLiquidacion; liq: Liquidacion | null; variante: string }) {
  const repo = useRepositorio();
  const escena = repo.origen === 'ejemplo';
  const { t } = useIdioma();
  const { rifa: original, reglas, rifador, resultado, conversaciones } = d;
  // Para ver el resultado negativo con los datos de ejemplo.
  const rifa = variante === 'negativo' ? { ...original, premio: { ...original.premio, valor: 90_000_000 } } : original;
  const [comprobante, setComprobante] = useState(variante === 'comprobante');
  const [abiertos, setAbiertos] = useState<'todos' | string[]>(variante === 'detalle' ? 'todos' : []);
  const [aviso, setAviso] = useState('');
  const celular = useCelular();
  const [verCuenta, setVerCuenta] = useState(false);
  const cerrar = useCallback(() => setComprobante(false), []);
  const base = `/rifas/${encodeURIComponent(rifa.id)}`;
  // En un combo la plata sale completa: mientras falte un premio, espera.
  const guardada = Boolean(liq && esperaEntregas(liq));
  const fase: Fase = !liq || guardada ? 'espera' : (POR_VARIANTE[variante] ?? faseReal(liq));
  const marco = {
    rifa,
    activa: 'pago' as const,
    tituloCelular: 'Liquidación',
    etapa: fase === 'transferido' || (liq?.combo && !guardada) ? ('terminada' as const) : ('cerrada' as const),
    vendidos: resultado?.vendidosAlCierre ?? (liq ? Math.round(liq.ventas / rifa.precio) : rifa.vendidos),
    canal: rutaConversacion(conversaciones, (c) => c.tipo === 'canal' && c.rifaId === rifa.id),
  };

  const tituloVacio = rifa.estado === 'Premio entregado' ? 'Estamos haciendo tu liquidación' : rifa.estado === 'Sorteada' ? 'Tu liquidación aparece cuando entregues el premio' : 'Tu liquidación aparece cuando se cierre el sorteo';
  if (!liq && celular) {
    const sorteada = rifa.estado === 'Premio entregado' || rifa.estado === 'Sorteada';
    return (
      <MarcoRifaApp rifa={rifa} tono={null} titulo="Liquidación">
        <EstadoApp
          icono="finanzas"
          titulo={tituloVacio}
          texto="Aquí vas a ver cuánto te desembolsa Clover, en qué va el pago y la cuenta completa."
          acciones={
            <Link className="cl-btn cl-btn--secundario" href={`${base}/${sorteada ? 'entrega' : 'sorteo'}`}>
              {t(sorteada ? 'Ver la entrega' : 'Ver el sorteo')}
            </Link>
          }
        />
      </MarcoRifaApp>
    );
  }
  if (!liq) {
    return (
      <MarcoRifa {...marco} {...(rifa.estado === 'En venta' ? { etapa: 'venta' as const } : {})}>
        <EstadoCentrado
          icono="finanzas"
          nivel={2}
          titulo={tituloVacio}
          texto={rifa.estado === 'Premio entregado' ? 'Clover ya validó el acta. Aquí vas a ver cuánto te llega, en qué va el pago y la cuenta completa.' : 'Aquí vas a ver cuánto te desembolsa Clover, en qué va el pago y la cuenta completa.'}
          acciones={
            rifa.estado === 'Premio entregado' || rifa.estado === 'Sorteada' ? (
              <Boton href={`${base}/entrega`} comoEnlace={Link}>
                Ver la entrega
              </Boton>
            ) : (
              <Boton href={`${base}/sorteo`} comoEnlace={Link}>
                Ver el sorteo
              </Boton>
            )
          }
        />
      </MarcoRifa>
    );
  }

  const cuenta = cuentaDe(liq, rifa, reglas.porcentajes);
  // La cuenta de un combo va renglón por renglón con las cifras del servidor: siempre suma.
  const cuadra = (cuenta.cuadra || Boolean(liq.combo)) && variante !== 'no-cuadra';
  const registrada = rifador.cuentaBancaria;
  const destino = liq.cuentaDestino;
  const banco = destino?.banco ?? registrada?.banco;
  const tipo = destino?.tipo ?? registrada?.tipo;
  const terminaEn = destino?.terminaEn || liq.cuentaTerminaEn || registrada?.terminaEn || '';
  const titular = destino?.titular ?? registrada?.titular ?? rifador.nombre;
  const documento = titular === registrada?.titular ? registrada.documentoTitular : titular === rifador.nombre ? rifador.nit : undefined;
  const fechaTransferida = liq.linea.find((l) => l.estado === 'Transferido')?.fecha;
  // La app no dice la hora de los pasos: en celular, solo la fecha.
  const conHoras = escena && !celular;
  const cuando = fechaTransferida ? `${formatearFecha(fechaTransferida)}${conHoras ? ` · ${HORAS.Transferido}` : ''}` : '';
  const transferido = fase === 'transferido';
  const devuelto = fase === 'devuelto';
  const combo = liq.combo ? { ...liq, combo: liq.combo } : null;
  const pasos = combo && !guardada ? pasosCombo(combo, fase, reglas.umbralDobleAprobacion) : pasosDe(liq, fase, reglas, conHoras, conHoras && fechaTransferida ? `${formatearFecha(fechaTransferida)} · ${HORAS.devuelta}` : liq.devuelto?.motivo ?? `La cuenta terminada en ${terminaEn} no la recibió${celular ? '.' : ''}`);

  const estaAbierto = (g: GrupoCuenta) => abiertos === 'todos' || abiertos.includes(g.titulo);
  const todos = cuenta.grupos.every(estaAbierto);
  const alternar = (g: GrupoCuenta) => {
    const lista = cuenta.grupos.filter(estaAbierto).map((x) => x.titulo);
    setAbiertos(lista.includes(g.titulo) ? lista.filter((x) => x !== g.titulo) : [...lista, g.titulo]);
  };

  const resultadoFilas: Dato[] = [
    { concepto: 'Te desembolsamos', valor: formatearPesos(liq.desembolso) },
    ...(liq.comisionDescontada === undefined ? [{ concepto: 'Pagaste por adelantado', valor: formatearPesos(-liq.adelanto), ...(cuenta.textoAdelanto ? { apoyo: cuenta.textoAdelanto } : {}) }] : []),
    { concepto: 'Después de costos', valor: formatearPesos(cuenta.despuesDeCostos) },
    { concepto: 'Valor del premio', valor: formatearPesos(-rifa.premio.valor) },
    { concepto: 'Te queda', valor: formatearPesos(cuenta.teQueda), fuerte: true },
  ];
  const comprobanteFilas: Dato[] = [
    { concepto: 'Valor', valor: formatearPesos(liq.desembolso), fuerte: true },
    ...(cuando ? [{ concepto: 'Fecha', valor: cuando }] : []),
    ...(banco ? [{ concepto: 'Banco', valor: banco }] : []),
    { concepto: 'Cuenta', valor: [tipo, `termina en ${terminaEn}`].filter(Boolean).join(' · ') },
    { concepto: 'Titular', valor: titular },
    ...(documento && !celular ? [{ concepto: rifador.tipoPersona === 'juridica' ? 'NIT' : 'Documento', valor: documento }] : []),
    ...(escena || liq.comprobante?.referencia ? [{ concepto: 'Referencia', valor: liq.comprobante?.referencia ?? REFERENCIA_LIQUIDACION }] : []),
  ];
  const textos = (filas: Dato[]) => filas.map((f) => [f.concepto, String(f.valor)] as const);
  const bajar = async (clave: PedidoDescarga['clave'], nombre: string, titulo: string, renglones: Parameters<typeof bajarPdf>[1]['renglones'], listo: string) => {
    const r = await descargar(repo, { clave, rifaId: rifa.id }, () => bajarPdf(nombre, { titulo, renglones }));
    setAviso(r.ok ? listo : r.mensaje);
  };
  const bajarCuenta = () =>
    void bajar(
      'liquidacion',
      `liquidacion-${rifa.id}.pdf`,
      transferido ? 'Liquidación' : 'Liquidación en curso',
      [
        ['Rifa', `${rifa.titulo} · ${rifa.id}`],
        ['Titular', titular],
        ['Estado', liq.estadoTexto ?? pasos.find((p) => p.estado === 'actual' || p.estado === 'observacion')?.titulo ?? 'Transferido'],
        '',
        ...cuenta.grupos.flatMap((g) => [g.titulo, ...g.filas.map((f) => [f.formula ? `${f.concepto} (${f.formula})` : f.concepto, f.valor] as const), '']),
        ['Desembolso', formatearPesos(liq.desembolso)],
        ...(cuadra ? ['', 'Tu resultado', ...textos(resultadoFilas)] : []),
        '',
        'Es una referencia. No incluye impuestos ni otros gastos de tu empresa. Los valores finales los confirma Clover.',
      ],
      'Liquidación descargada.',
    );
  const notaPoliza = cuenta.poliza > 0 ? `La póliza${reglas.porcentajes.poliza.valor ? ` (${formatearPorcentaje(reglas.porcentajes.poliza.valor)} del valor del premio)` : ''} no se devuelve. ` : '';
  const botonComprobante = (
    <Boton
      icono="descargar"
      onClick={() => {
        cerrar();
        void bajar('transferencia', `comprobante-${rifa.id}.pdf`, 'Comprobante de transferencia', [['Rifa', `${rifa.titulo} · ${rifa.id}`], ...textos(comprobanteFilas)], 'Comprobante descargado.');
      }}
    >
      Descargar PDF
    </Boton>
  );

  if (celular) {
    // Los datos de ejemplo no traen un pago que salga solo: `?estado=auto` lo muestra.
    const solo = variante === 'auto' ? { ...liq, saleSolo: true, programadoPara: new Date().toISOString() } : liq;
    if (solo.saleSolo && !verCuenta && (!variante || variante === 'auto')) return <PagoSoloCelular liq={solo} rifa={rifa} alVerCuenta={() => setVerCuenta(true)} />;
    return (
      <LiquidacionCelular
        rifa={rifa}
        liq={liq}
        reglas={reglas}
        fase={fase}
        guardada={guardada}
        vendidos={marco.vendidos}
        destino={`${banco ? `${banco}, cuenta` : 'Cuenta'} terminada en ${terminaEn}`}
        titular={titular}
        cuando={cuando}
        cuadra={cuadra}
        cuenta={cuenta}
        cuentaDelCombo={combo ? cuentaCombo(liq, rifa, reglas.porcentajes).map((f) => ({ concepto: f.concepto, valor: String(f.valor), ...(f.apoyo ? { detalle: String(f.apoyo) } : {}), ...(f.fuerte ? { fuerte: true } : {}) })) : null}
        pasos={pasos}
        abierto={estaAbierto}
        alAlternar={alternar}
        todos={todos}
        alVerTodo={() => setAbiertos(todos ? [] : 'todos')}
        alBajar={bajarCuenta}
        alVerComprobante={() => setComprobante(true)}
        atras={verCuenta ? () => setVerCuenta(false) : undefined}
        soporte={SOPORTE}
        capas={
          <>
            {comprobante ? (
              <HojaApp titulo="Comprobante" alCerrar={cerrar} acciones={botonComprobante}>
                <FilasDatoApp filas={comprobanteFilas.map((f) => ({ concepto: f.concepto, valor: String(f.valor), ...(f.fuerte ? { fuerte: true } : {}) }))} />
              </HojaApp>
            ) : null}
            {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null}
          </>
        }
      />
    );
  }


  return (
    <MarcoRifa
      {...marco}
      capas={
        <>
          <Dialogo abierto={comprobante} alCerrar={cerrar} titulo="Comprobante" ancho={520} pie={botonComprobante}>
            <Datos filas={comprobanteFilas} />
          </Dialogo>
          {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null}
        </>
      }
    >
      <div className="rw-dos rw-dos--480">
        <div className="rw-dos__principal">
          {combo && guardada ? (
            <PagoGuardado liq={combo} rutaEntrega={`${base}/entrega`} />
          ) : (
          <Bloque tono={transferido || combo ? 'trebol' : 'menta'}>
            <div className="rw-monto rw-monto--pago">
              <span>{combo ? 'Te enviamos' : transferido ? 'Te desembolsamos' : 'Te vamos a desembolsar'}</span>
              <b data-prueba="desembolso">{formatearPesos(liq.desembolso)}</b>
              {devuelto ? (
                <span>La plata sigue segura en Clover</span>
              ) : (
                <>
                  <span>{banco ? `${banco}, cuenta terminada en\u00a0${terminaEn}` : `Cuenta terminada en\u00a0${terminaEn}`}</span>
                  <span>{titular}</span>
                  {transferido && cuando ? <span>{cuando}</span> : fase === 'aprobado' && fechaTransferida ? <span>Llega el {formatearFecha(fechaTransferida)}</span> : null}
                </>
              )}
            </div>
          </Bloque>
          )}
          {devuelto ? (
            <div className="rw-aviso-pago is-alerta rw-aire-12" role="alert">
              <Icono nombre="alerta" />
              <div>
                <h2>Tu banco devolvió la transferencia</h2>
                <p>{escena ? 'El número de cuenta no existe. Revísalo y la enviamos otra vez.' : 'Revisa tus datos bancarios y la enviamos otra vez.'}</p>
              </div>
            </div>
          ) : null}
          {cuadra ? null : (
            <div className="rw-aviso-pago rw-aire-12" role="status">
              <Icono nombre="info" />
              <p>Estamos revisando esta cuenta. Escríbenos si tienes dudas.</p>
              <Link className="cl-enlace" href={SOPORTE}>
                Escribir
              </Link>
            </div>
          )}
          {guardada ? null : (
            <section className={combo ? 'rw-aire-12' : 'rw-aire-28'} aria-label="Cómo va">
              {combo ? null : <h2 className="rw-h2">Cómo va</h2>}
              <LineaPasos etiqueta="Pasos del desembolso" pasos={pasos} />
            </section>
          )}
          {devuelto ? (
            <Acciones>
              <Boton variante="compra" href="/cuenta/banco" comoEnlace={Link}>
                Revisar datos bancarios
              </Boton>
            </Acciones>
          ) : transferido ? (
            <Acciones>
              <Boton onClick={() => setComprobante(true)}>Ver comprobante</Boton>
            </Acciones>
          ) : combo ? (
            guardada ? null : (
              <Acciones>
                <Boton icono="descargar" onClick={bajarCuenta}>
                  Descargar en PDF
                </Boton>
              </Acciones>
            )
          ) : fase === 'espera' ? (
            <Acciones>
              <Boton variante="compra" href={`${base}/entrega`} comoEnlace={Link}>
                Ir a la entrega
              </Boton>
            </Acciones>
          ) : null}
        </div>

        <div className="rw-dos__lateral">
          <section aria-label="La cuenta">
            <div className="rw-cabeza-enlace">
              <h2 className="rw-h2">La cuenta</h2>
              {combo ? null : (
                <button type="button" className="cl-enlace" onClick={() => setAbiertos(todos ? [] : 'todos')}>
                  {todos ? 'Cerrar los grupos' : 'Ver todo'}
                </button>
              )}
            </div>
            {combo ? (
              <Datos className="rw-filas" filas={cuentaCombo(liq, rifa, reglas.porcentajes)} />
            ) : (
            <div className="rw-filas">
              {cuenta.grupos.map((g) => (
                <Grupo key={g.titulo} grupo={g} abierto={estaAbierto(g)} alAlternar={() => alternar(g)} />
              ))}
              <Datos className="rw-grupo__total" filas={[{ concepto: 'Desembolso', valor: formatearPesos(liq.desembolso), apoyo: cuenta.textoDesembolso, fuerte: true }]} />
            </div>
            )}
          </section>
          {combo && guardada ? (
            <div className="rw-c-tarjeta rw-ec-aviso">
              <Icono nombre="info" tamano={20} />
              <p>No lo mandamos por partes: así quien ganó sabe que va a recibir todo.</p>
            </div>
          ) : null}
          {devuelto || !cuadra || guardada ? null : (
            <section className="rw-aire-28" aria-label="Tu resultado">
              <h2 className="rw-h2">Tu resultado</h2>
              {cuenta.teQueda < 0 ? (
                <Bloque tono="pino">
                  <div className="rw-monto rw-monto--pago">
                    <span>En esta rifa pusiste más de lo que recibiste</span>
                    <b>{formatearPesos(-cuenta.teQueda)}</b>
                  </div>
                </Bloque>
              ) : null}
              <Datos className={`rw-filas${cuenta.teQueda < 0 ? ' rw-aire-12' : ''}`} filas={resultadoFilas} />
              <p className="rw-nota rw-aire-12">
                {notaPoliza}Es una referencia para ti. No incluye impuestos ni otros gastos de tu empresa. Los valores finales los confirma Clover.
              </p>
            </section>
          )}
          <Filas className="rw-aire-20">
            {combo && !guardada && !transferido && !devuelto ? null : <Fila icono="descargar" titulo="Descargar en PDF" alPresionar={bajarCuenta} />}
            <Fila icono="mensajes" titulo="¿Algo no cuadra? Escríbenos" href={SOPORTE} />
          </Filas>
        </div>
      </div>
    </MarcoRifa>
  );
}

/** Un grupo de la cuenta: cerrado dice cuánto suma; abierto, cada renglón con su fórmula. */
function Grupo({ grupo, abierto, alAlternar }: { grupo: GrupoCuenta; abierto: boolean; alAlternar: () => void }) {
  const id = `r17-${grupo.titulo.replace(/\s/g, '-').toLowerCase()}`;
  return (
    <div className="rw-grupo">
      <button type="button" aria-expanded={abierto} aria-controls={id} onClick={alAlternar}>
        <span>{grupo.titulo}</span>
        <b>{grupo.neto}</b>
        <Icono nombre={abierto ? 'arriba' : 'abajo'} tamano={16} />
      </button>
      <div id={id} hidden={!abierto}>
        <Datos filas={grupo.filas.map((f) => ({ concepto: f.concepto, valor: f.valor, ...(f.formula ? { apoyo: f.formula } : {}) }))} />
      </div>
    </div>
  );
}
