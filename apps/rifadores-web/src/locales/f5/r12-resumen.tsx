'use client';

/**
 * R12 · Resumen y pagos. Mesas: R12-1440 y R12-1440-enviado.
 * «Pagar y enviar a revisión» abre la pasarela SIMULADA (la app nunca ve los datos del banco ni de
 * la tarjeta) y llama a `pagarYEnviar`. Si el repositorio responde `sin-cupo`, se muestra el aviso.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  buscarTamano,
  calcularAdelanto,
  capitalizar,
  cifrasEnPalabras,
  ErrorRepositorio,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  loteria as datosLoteria,
  nombreDia,
  type ReglasRifa,
  type ResultadoPago,
  type Rifa,
  type TamanoRifa,
} from '@clover/datos-rifadores';
import { useDatos } from '@/datos/proveedor';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/dialogo';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { AsistentePasos } from './asistente-pasos';
import { ChipOrigen, ChipSupuesto, M, Pct, reglaCierre, textoCierre } from './comun';
import { useAsistente } from './contexto';
import { HORA_PAGO_EJEMPLO, vigenciaMinima, type MedioPago } from './ejemplo';
import { textoSinCupo } from './r7-premio';
import { BaseGastos, BaseTimbre, cargosDelAdelanto, Simulador, simularBorrador } from './simulador';

const MEDIOS: { id: MedioPago; d: string }[] = [
  { id: 'PSE', d: 'Débito desde tu cuenta bancaria' },
  { id: 'Tarjeta débito o crédito', d: 'A nombre de la empresa' },
  { id: 'Nequi', d: 'Apruebas el pago en tu app de Nequi' },
  { id: 'Daviplata', d: 'Apruebas el pago en tu app de Daviplata' },
];

/** «Últimas tres cifras del premio mayor», según la regla del tamaño. */
export function textoGanador(t: TamanoRifa): string {
  const r = t.regla;
  if (r.tipo === 'ultimas-cifras') return r.cifras >= t.cifras ? `Las ${cifrasEnPalabras(r.cifras)} cifras del premio mayor` : `Últimas ${cifrasEnPalabras(r.cifras)} cifras del premio mayor`;
  return `Última cifra de la serie y ${cifrasEnPalabras(r.cifrasNumero)} cifras del número del premio mayor`;
}

export interface DatosEnvio {
  rifa: Rifa;
  pago: Pick<ResultadoPago, 'referencia'>;
  medio: MedioPago;
  hora: string;
}

export function R12Resumen() {
  const variante = useVariante();
  const [enviado, setEnviado] = useState<DatosEnvio | null>(null);
  if (enviado) return <Enviado datos={enviado} />;
  if (variante === 'enviado') return <EnviadoEjemplo />;
  return <Resumen alEnviar={setEnviado} />;
}

function Resumen({ alEnviar }: { alEnviar: (d: DatosEnvio) => void }) {
  const a = useAsistente();
  const repo = useRepositorio();
  const { borrador: b, locales: l, reglas, cupo } = a;
  const [casillas, setCasillas] = useState<[boolean, boolean] | null>(null);
  const [fase, setFase] = useState<'pasarela' | 'confirmando' | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'rechazado' | 'sin-cupo' | 'cancelado'; texto: string } | null>(null);

  const marcadas = casillas ?? [a.ejemplo, a.ejemplo];
  const r = reglas ? simularBorrador(b, reglas) : null;
  const total = r?.adelanto.total ?? 0;
  // A-21: gastos de administración y timbre solo si el adelanto los trae (la API publica sus parámetros).
  const cargos = r ? cargosDelAdelanto(r.adelanto) : {};
  const pGastos = reglas?.porcentajes.gastosAdministracion;
  const pTimbre = reglas?.porcentajes.timbre;
  const sinCupo = (cupo ? cupo.usadas >= cupo.maximo : false) || aviso?.tipo === 'sin-cupo';
  const listas = marcadas[0] && marcadas[1];

  const pagar = async () => {
    setFase('confirmando');
    const guardado = await a.guardar(6);
    try {
      if (!guardado) throw new Error('sin-guardar');
      const { rifa, pago } = await repo.pagarYEnviar(guardado.id);
      a.reiniciar();
      alEnviar({ rifa, pago, medio: l.medio, hora: formatearHora(guardado.actualizado) });
    } catch (e) {
      setFase(null);
      if (e instanceof ErrorRepositorio && e.codigo === 'sin-cupo') setAviso({ tipo: 'sin-cupo', texto: e.message });
      else setAviso({ tipo: 'rechazado', texto: 'Tu pago no se aprobó. No se hizo ningún cobro. Intenta de nuevo o usa otro medio de pago.' });
    }
  };

  const ayuda = sinCupo && cupo?.proximaFecha ? `Podrás enviarla desde el ${formatearFecha(cupo.proximaFecha)}.` : !listas ? 'Marca las dos casillas para seguir.' : undefined;

  return (
    <AsistentePasos
      paso={6}
      claseForm="w5-form-r7"
      simulador={reglas ? <Simulador borrador={b} reglas={reglas} fase="resumen" /> : null}
      textoSiguiente={aviso?.tipo === 'rechazado' ? 'Intentar de nuevo' : 'Pagar y enviar a revisión'}
      siguienteDeshabilitado={!listas || sinCupo || !r?.cumplePremioMinimo}
      {...(ayuda ? { ayuda } : {})}
      alPrincipal={() => {
        setAviso(null);
        setFase('pasarela');
      }}
      total={
        <div className="w5-total-barra">
          <span>Total a pagar</span>
          <span className="w5-mono" style={{ fontSize: 20, lineHeight: '25px' }}>
            {formatearPesos(total)}
          </span>
        </div>
      }
      capas={
        <>
          {fase === 'pasarela' ? (
            <Pasarela
              total={total}
              medio={l.medio}
              alCerrar={() => {
                setFase(null);
                setAviso({ tipo: 'cancelado', texto: 'No completaste el pago. Tu rifa sigue guardada como borrador.' });
              }}
              alPagar={() => void pagar()}
            />
          ) : null}
          {fase === 'confirmando' ? (
            <div className="r5-velo-negro" role="alertdialog" aria-modal="true" aria-label="Confirmando tu pago" aria-live="assertive">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/marca/clover_simbolo_negativo_sinfondo.svg" alt="" />
              <p className="cl-h3">Confirmando tu pago…</p>
              <p>No cierres esta página. Puede tardar unos segundos.</p>
            </div>
          ) : null}
        </>
      }
    >
      <div className="w5-form w5-r12" style={{ gap: 16 }}>
        <div className="w5-encabezado">
          <h2>Revisa y paga</h2>
          <p>Revisa tu rifa. Al pagar, la enviamos a revisión.</p>
        </div>
        {aviso ? (
          <div className="r5-aviso-negro" role="alert">
            <Icono nombre={aviso.tipo === 'sin-cupo' ? 'fecha' : 'alerta'} />
            <p>{aviso.texto}</p>
          </div>
        ) : sinCupo && cupo ? (
          <div className="r5-aviso-cupo" role="status">
            <Icono nombre="fecha" tamano={20} />
            <p>{textoSinCupo(cupo)}</p>
          </div>
        ) : null}
        {reglas ? <TuRifa reglas={reglas} cumple={!!r?.cumplePremioMinimo} /> : null}
        {r && reglas ? (
          <section className="w5-tarjeta w5-tarjeta--tinta w5-pila-2" aria-label="Pagas ahora">
            <h3 className="w5-h3">Pagas ahora</h3>
            <FilaPago
              et="Derechos de explotación"
              cifra={r.adelanto.derechos}
              base={
                <>
                  <ChipOrigen origen={reglas.porcentajes.derechos.origen} />
                  <Pct p={reglas.porcentajes.derechos} /> de <M>{formatearPesos(r.totalEmitido)}</M>
                </>
              }
            />
            <FilaPago
              et="Comisión Clover"
              cifra={r.adelanto.comision}
              base={
                <>
                  <ChipOrigen origen={reglas.porcentajes.comision.origen} />
                  <Pct p={reglas.porcentajes.comision} /> de <M>{formatearPesos(r.totalEmitido)}</M>
                </>
              }
            />
            {cargos.gastos !== undefined && pGastos ? <FilaPago et="Gastos de administración" cifra={cargos.gastos} base={<BaseGastos p={pGastos} />} /> : null}
            {cargos.timbre !== undefined && pTimbre ? <FilaPago et="Impuesto de timbre" cifra={cargos.timbre} base={<BaseTimbre p={pTimbre} valor={cargos.timbre} />} /> : null}
            {b.poliza?.modo === 'propia' ? (
              <FilaPago et="Póliza" cifra={0} base="Póliza propia · No la pagas en Clover" />
            ) : (
              <FilaPago
                et="Póliza"
                cifra={r.adelanto.poliza}
                base={
                  <>
                    <ChipOrigen origen={reglas.porcentajes.poliza.origen} />
                    <Pct p={reglas.porcentajes.poliza} /> de <M>{formatearPesos(b.premio.valor ?? 0)}</M>, aseguradora aliada
                  </>
                }
              />
            )}
            <div className="w5-des w5-des--total">
              <span className="w5-des__et" style={{ fontSize: 20, lineHeight: '25px' }}>
                Total
              </span>
              <span className="w5-des__cifra" style={{ fontSize: 20, lineHeight: '25px' }}>
                {formatearPesos(r.adelanto.total)}
              </span>
            </div>
            <div className="w5-pila-1 w5-pie w5-gris">
              <p>
                Al cerrar las ventas, ajustamos {cargos.gastos !== undefined || cargos.timbre !== undefined ? 'derechos, comisión, gastos de administración y timbre' : 'derechos y comisión'} a lo que vendas y te devolvemos la diferencia. La
                póliza no se devuelve.
              </p>
              <p>
                Si la rifa no se autoriza, te devolvemos los derechos y la comisión. <ChipSupuesto />
              </p>
              <p>Porcentajes de ejemplo. Los valores finales los confirma Clover.</p>
            </div>
          </section>
        ) : null}
        <div className="cl-campo">
          <span className="w5-h4" id="r12-medio">
            Medio de pago
          </span>
          <div className="w5-opciones" role="radiogroup" aria-labelledby="r12-medio" style={{ gap: '12px 24px' }}>
            {MEDIOS.map((m) => {
              const es = l.medio === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={es}
                  className={`w5-opcion${es ? ' is-elegida' : ''}`}
                  style={{ alignItems: 'center', minHeight: 64 }}
                  onClick={() => a.cambiarLocales((x) => ({ ...x, medio: m.id }))}
                >
                  <span className="w5-radio" />
                  <div>
                    <p className="w5-opcion__t">{m.id}</p>
                    <p className="w5-opcion__d">{m.d}</p>
                  </div>
                </button>
              );
            })}
          </div>
          <span className="cl-campo__ayuda">Paga desde una cuenta o tarjeta a nombre de {a.titular.nombre}. Todos los medios los procesa la pasarela de pagos.</span>
        </div>
        <div className="w5-nota">
          <Icono nombre="candado" tamano={20} />
          <p>Al pagar, se abre la pasarela de pagos. Clover no ve ni guarda los datos de tu banco ni de tu tarjeta.</p>
        </div>
        <div>
          <label className="cl-casilla">
            <input type="checkbox" checked={marcadas[0]} onChange={(e) => setCasillas([e.target.checked, marcadas[1]])} />
            <span className="cl-casilla__texto">Confirmo que la información y los documentos son verdaderos, y que el premio es nuevo y está a nombre de {a.titular.nombre}.</span>
          </label>
          <label className="cl-casilla">
            <input type="checkbox" checked={marcadas[1]} onChange={(e) => setCasillas([marcadas[0], e.target.checked])} />
            <span className="cl-casilla__texto">
              Acepto el{' '}
              <a className="w5-enlace" href="#reglamento" onClick={(e) => e.preventDefault()}>
                reglamento de la rifa
              </a>{' '}
              y los{' '}
              <a className="w5-enlace" href="#terminos" onClick={(e) => e.preventDefault()}>
                términos para rifadores
              </a>
              .
            </span>
          </label>
        </div>
        {cupo ? (
          <p className="w5-cupo">
            <Icono nombre="fecha" tamano={20} />
            <span>
              Al enviarla, usas <M>1</M> de tus <M>{cupo.maximo}</M> rifas de {cupo.mes}.
            </span>
          </p>
        ) : null}
      </div>
    </AsistentePasos>
  );
}

function FilaPago({ et, cifra, base }: { et: string; cifra: number; base: React.ReactNode }) {
  return (
    <div className="w5-des">
      <span className="w5-des__et">{et}</span>
      <span className="w5-des__cifra">{formatearPesos(cifra)}</span>
      <span className="w5-des__base">{base}</span>
    </div>
  );
}

function TuRifa({ reglas, cumple }: { reglas: ReglasRifa; cumple: boolean }) {
  const a = useAsistente();
  const { borrador: b } = a;
  const t = b.boletos ? buscarTamano(b.boletos, reglas.tamanos) : undefined;
  // TR1: con número aleatorio no hay lotería; la hora la eligió el rifador.
  const aleatorio = b.tipoSorteo === 'aleatorio';
  const lot = !aleatorio && b.loteria ? datosLoteria(b.loteria) : null;
  const f = b.fechaSorteo;
  const horaSorteo = aleatorio ? b.horaSorteo : lot?.hora;
  const hayFecha = !!f && !!horaSorteo;
  const ev = b.evidencias.filter((e) => e.archivo).length;
  const vig = f ? vigenciaMinima(f) : null;
  // A-01: el cierre lo da el borrador guardado; si aún no hay, se dice la regla.
  const cierre = f ? textoCierre(b.cierreVentas) : null;
  const regla = reglaCierre(reglas);
  const editar = (ruta: string) => (
    <Link className="w5-enlace" href={ruta}>
      Editar
    </Link>
  );
  const linea = { borderTop: '1px solid var(--cl-linea)', padding: '14px 0' } as const;
  return (
    <section className="w5-tarjeta" style={{ padding: '0 16px' }} aria-label="Tu rifa">
      <div className="w5-fila" style={{ padding: '14px 0', gap: 16 }}>
        <h3 className="w5-h4" style={{ width: 112, flex: 'none' }}>
          Premio
        </h3>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="w5-fila" style={{ gap: 16, alignItems: 'center' }}>
            <span className="w5-mini w5-mini--56">
              <Icono nombre="premio" />
            </span>
            <div>
              <p className="w5-fuerte w5-sin">{b.premio.nombre}</p>
              <p className="w5-pie w5-gris">
                {b.premio.categoria} · <M>{b.premio.fotos ?? 0}</M> fotos · <M>{b.premio.tieneVideo ? 1 : 0}</M> video
              </p>
            </div>
            <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
              <p className="w5-pie w5-gris">Valor del premio</p>
              <p className="w5-dato">{formatearPesos(b.premio.valor ?? 0)}</p>
            </div>
          </div>
        </div>
        {editar('/crear/premio')}
      </div>
      <div className="w5-pila-2" style={linea}>
        <div className="w5-fila-sep">
          <div className="w5-fila" style={{ gap: 12 }}>
            <h3 className="w5-h4">Números y precio</h3>
            {cumple ? (
              <span className="w5-coincide">
                <Icono nombre="verificado" tamano={16} />
                <span>
                  Cumple la regla del <Pct p={reglas.porcentajes.premioMinimo} />
                </span>
              </span>
            ) : null}
          </div>
          {editar('/crear/numeros')}
        </div>
        <dl className="w5-dl" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
          <div>
            <dt>Boletos</dt>
            <dd className="w5-dato">{formatearCantidad(b.boletos ?? 0)}</dd>
          </div>
          <div>
            <dt>Numeración</dt>
            {/* Con cinco cifras o más no cabe en una línea: se parte antes de «a» (los N.º no se separan). */}
            <dd style={{ whiteSpace: t && t.cifras > 4 ? 'normal' : 'nowrap' }}>
              {t ? (
                <>
                  N.º&nbsp;<M>{formatearBoleto(0, t.cifras).slice(4)}</M> a N.º&nbsp;<M>{formatearBoleto(t.boletos - 1, t.cifras).slice(4)}</M>
                </>
              ) : (
                '—'
              )}
            </dd>
          </div>
          <div>
            <dt>Precio del boleto</dt>
            <dd className="w5-dato">{formatearPesos(b.precio ?? 0)}</dd>
          </div>
          <div>
            <dt>Total emitido</dt>
            <dd className="w5-dato">{formatearPesos((b.boletos ?? 0) * (b.precio ?? 0))}</dd>
          </div>
        </dl>
      </div>
      <div className="w5-pila-2" style={linea}>
        <div className="w5-fila-sep">
          <h3 className="w5-h4">Sorteo</h3>
          {editar('/crear/sorteo')}
        </div>
        <dl className="w5-dl">
          <div>
            <dt>{aleatorio ? 'Tipo de sorteo' : 'Lotería'}</dt>
            {aleatorio ? (
              <dd>
                Número aleatorio en vivo
                {f && horaSorteo ? (
                  <>
                    {' · '}
                    <M>{formatearFecha(f)}</M> · <M>{horaSorteo}</M>
                  </>
                ) : null}
              </dd>
            ) : (
              <dd>{lot?.nombre ?? '—'}</dd>
            )}
          </div>
          <div>
            <dt>Fecha</dt>
            <dd className="w5-dato">{f && hayFecha ? `${capitalizar(nombreDia(f))} ${formatearFecha(f)} · ${horaSorteo}` : '—'}</dd>
          </div>
          <div>
            <dt>Cierre de ventas</dt>
            {cierre ? <dd className="w5-dato">{cierre}</dd> : <dd>{hayFecha ? regla.texto : '—'}</dd>}
          </div>
          <div>
            <dt>Ganador</dt>
            <dd>{aleatorio ? 'Últimas cifras del número al azar' : t ? textoGanador(t) : '—'}</dd>
          </div>
        </dl>
        {f ? (
          <p className="w5-pie w5-gris">
            {aleatorio
              ? 'Si el número cae en un boleto sin vender, la rifa queda «Próximo a reprogramar»: pides una nueva fecha a la autoridad y se sortea otra vez, en vivo.'
              : 'Si el boleto ganador no se vendió, la rifa queda «Próximo a reprogramar»: el sorteo se reprograma con el operador y Clover te avisa la nueva fecha.'}
          </p>
        ) : null}
      </div>
      <div className="w5-fila" style={{ ...linea, gap: 16 }}>
        <h3 className="w5-h4" style={{ width: 112, flex: 'none' }}>
          Evidencias
        </h3>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="w5-fila-sep w5-sin">
            <p>Factura, serial y prueba de propiedad</p>
            <p className={ev === b.evidencias.length ? 'w5-coincide' : 'w5-gris'} style={{ fontSize: 16, lineHeight: '24px' }}>
              {ev === b.evidencias.length ? <Icono nombre="verificado" tamano={20} /> : null}
              <span>
                <M>{ev}</M> de <M>{b.evidencias.length}</M> listas
              </span>
            </p>
          </div>
        </div>
        {editar('/crear/evidencias')}
      </div>
      <div className="w5-fila" style={{ ...linea, gap: 16 }}>
        <h3 className="w5-h4" style={{ width: 112, flex: 'none' }}>
          Póliza
        </h3>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p>{b.poliza?.modo === 'propia' ? `Póliza propia · Póliza N.º ${b.poliza.numero ?? ''}` : 'Aseguradora aliada'}</p>
          <p>
            Cubre <M>{formatearPesos(b.poliza?.valorAsegurado ?? b.premio.valor ?? 0)}</M>
            {vig ? (
              <>
                {' '}
                hasta el <M>{formatearFecha(vig)}</M>
              </>
            ) : null}
          </p>
        </div>
        {editar('/crear/poliza')}
      </div>
    </section>
  );
}

/** La pasarela simulada: un marcador, nunca campos de tarjeta. */
function Pasarela({ total, medio, alCerrar, alPagar }: { total: number; medio: MedioPago; alCerrar: () => void; alPagar: () => void }) {
  return (
    <Dialogo etiqueta="Pasarela de pagos" alCerrar={alCerrar} className="r5-pasarela">
      <div className="r5-pasarela__cab">
        <span className="cl-icono-caja">
          <Icono nombre="candado" />
        </span>
        <div>
          <p className="w5-h4">Pasarela de pagos</p>
          <p className="w5-pie w5-gris">Formulario seguro de la pasarela de pagos. Clover no ve estos datos.</p>
        </div>
        <button className="cl-btn-icono" type="button" aria-label="Cerrar pago" onClick={alCerrar}>
          <Icono nombre="cerrar" tamano={20} />
        </button>
      </div>
      <div className="r5-pasarela__cuerpo">
        <div className="r5-pasarela__marcador">
          <p>Formulario de la pasarela de pagos</p>
          <p className="w5-mono" style={{ fontSize: 28, lineHeight: '32px', color: 'var(--cl-texto)' }}>
            {formatearPesos(total)}
          </p>
          <p className="w5-pie">{medio}</p>
          <button className="cl-btn" type="button" data-foco-inicial onClick={alPagar}>
            Pagar
          </button>
        </div>
      </div>
    </Dialogo>
  );
}

function EnviadoEjemplo() {
  const datos = useDatos(async (r) => (await r.listarRifas())[0] ?? null, []);
  if (datos.estado !== 'listo' || !datos.datos) {
    return datos.estado === 'error' ? <ErrorCarga reintentar={datos.recargar} /> : <Cargando />;
  }
  const rifa = datos.datos;
  return <Enviado datos={{ rifa, pago: { referencia: rifa.comprobanteDerechos ?? '' }, medio: 'PSE', hora: HORA_PAGO_EJEMPLO }} />;
}

function Enviado({ datos }: { datos: DatosEnvio }) {
  const router = useRouter();
  const reglas = useDatos((r) => r.obtenerReglas(), []);
  const { rifa, pago, medio, hora } = datos;
  const total =
    reglas.estado === 'listo'
      ? calcularAdelanto({ boletos: rifa.boletos, precio: rifa.precio, valorPremio: rifa.premio.valor, polizaPropia: rifa.poliza?.modo === 'propia', porcentajes: reglas.datos.porcentajes }).total
      : null;
  const comprobante = rifa.comprobanteDerechos ?? `Comprobante N.º ${pago.referencia}`;
  const numero = comprobante.replace(/^Comprobante N\.º\s*/, '');
  const descargar = () => {
    const texto = [comprobante, `Valor: ${total !== null ? formatearPesos(total) : ''}`, `Fecha: ${rifa.enviada ? formatearFecha(rifa.enviada) : ''} · ${hora}`, `Medio: ${medio}`, 'Pago simulado: la pasarela de pagos es de ejemplo.'].join('\n');
    const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `comprobante-${numero}.txt`;
    enlace.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="r5-enviado">
    <MarcoEscritorio activo="rifas" sinContenido migas={`Mis rifas / ${rifa.titulo}`} titulo="Crear rifa">
      <main className="w5-centro">
        <div className="w5-exito">
          <span className="w5-exito__ico">
            <Icono nombre="verificado" tamano={32} />
          </span>
          <div className="w5-pila-2" role="status">
            <h2 className="cl-h2">Tu rifa está en revisión</h2>
            <p className="w5-gris">Recibimos tu pago. Revisamos el premio, las evidencias y la póliza, y te avisamos aquí y por correo.</p>
          </div>
          <section className="w5-tarjeta w5-pila-3" aria-label="Comprobante">
            <p className="w5-fila-sep">
              <span className="w5-h4">
                Comprobante N.º&nbsp;<M>{numero}</M>
              </span>
              <Icono nombre="derechos-pagados" tamano={20} />
            </p>
            <hr className="w5-linea" />
            <div className="w5-fila-sep">
              <span className="w5-gris">Valor</span>
              <span className="w5-dato">{total !== null ? formatearPesos(total) : '—'}</span>
            </div>
            <div className="w5-fila-sep">
              <span className="w5-gris">Fecha</span>
              <span className="w5-dato">
                {rifa.enviada ? formatearFecha(rifa.enviada) : ''} · {hora}
              </span>
            </div>
            <div className="w5-fila-sep">
              <span className="w5-gris">Medio</span>
              <span>{medio}</span>
            </div>
          </section>
          <div className="w5-fila" style={{ gap: 12 }}>
            <button className="cl-btn" type="button" onClick={() => router.push(`/rifas/${rifa.id}/revision`)}>
              Ver el estado de la revisión
            </button>
            <button className="cl-btn cl-btn--texto" type="button" onClick={descargar}>
              <Icono nombre="descargar" tamano={20} />
              Descargar comprobante
            </button>
          </div>
        </div>
      </main>
    </MarcoEscritorio>
    </div>
  );
}
