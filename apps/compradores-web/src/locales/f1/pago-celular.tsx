'use client';

/**
 * C6 · Resumen y pago en celular, como en la app: el tiempo que queda, qué se paga, a nombre de quién, el medio en una
 * hoja, dónde está la persona si la rifa es de un lugar y, abajo, «Pagar». La lógica sigue en la página.
 */
import Link from 'next/link';
import { useRef, useState, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import {
  MEDIOS_PAGO,
  cantidad,
  nivelDe,
  pesos,
  rechazaEnPrueba,
  type Comprador,
  type LugarVenta,
  type MedioPago,
  type MedioPagoNorma,
  type Municipio,
  type Reserva,
  type Rifa,
  type Rifador,
} from '@clover/datos-compradores';
import { Campo, Casilla, Chip, Chips, Entrada, FRASE_SIN_AUTORIZACION, GrupoOpciones, Icono, Opcion, Segmentado } from '@clover/ui-web';
import { BANCOS_PSE } from '@/locales/bancos';
import { esCombo } from '@/locales/compra2026/combo';
import { nombreCorto, nombreLugar, seCompraDesde } from '@/locales/compra2026/lugar-texto';
import { AvisoLinea, Boton, Caja, Esperando, Hoja, Seccion, useTx } from '@/locales/cuenta-celular/piezas';
import { EstadoCelular } from './celular-piezas';
import { EsperaCompra, MarcoCompraCelular, ReservaVence, ResumenPago, ResumenPagoCombo } from './compra-celular';
import { CabezaCobro, FormularioCobroPasarela, FormularioCodigo, tituloCobro } from './cobro';
import type { CobroAqui, ResultadoPasarela } from './pasarela';

/* ---------- Cómo se ve cada dato mientras se escribe ---------- */

const cifras = (t: string, tope: number) => t.replace(/\D/g, '').slice(0, tope);
const enGrupos = (t: string, cortes: number[]) => cortes.map((c, i) => t.slice(cortes[i - 1] ?? 0, c)).filter(Boolean);
export const FORMATO = {
  tarjeta: (t: string) => enGrupos(cifras(t, 16), [4, 8, 12, 16]).join(' '),
  vence: (t: string) => enGrupos(cifras(t, 4), [2, 4]).join('/'),
  cvv: (t: string) => cifras(t, 4),
  celular: (t: string) => enGrupos(cifras(t.replace(/^\s*\+57/, ''), 10), [3, 6, 10]).join(' '),
} as const;

const CUOTAS = [1, 2, 3, 6, 12] as const;

/** Lo escrito se queda en el campo y no sale de él. */
function CampoPasarela({ etiqueta, ayuda, formato, alEscribir, placeholder, oculto, lista }: { etiqueta: string; ayuda?: string; formato?: keyof typeof FORMATO; alEscribir?: (t: string) => void; placeholder?: string; oculto?: boolean; lista?: readonly string[] }) {
  const t = useTx();
  const [valor, setValor] = useState('');
  return (
    <Campo etiqueta={t(etiqueta)} {...(ayuda ? { ayuda: t(ayuda) } : {})}>
      <Entrada
        {...(formato ? { mono: true, inputMode: 'numeric' as const } : {})}
        {...(oculto ? { className: 'ca-oculta' } : {})}
        {...(lista ? { list: 'ca-bancos' } : {})}
        autoComplete="off"
        placeholder={placeholder ? t(placeholder) : ''}
        valor={valor}
        alCambiar={(v) => {
          const nuevo = formato ? FORMATO[formato](v) : v;
          setValor(nuevo);
          alEscribir?.(nuevo);
        }}
      />
      {lista && (
        <datalist id="ca-bancos">
          {lista.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
      )}
    </Campo>
  );
}

/** La pasarela en su hoja: los campos del medio y un solo botón. */
function HojaPasarela({ medio, total, alResultado, alCerrar }: { medio: MedioPago; total: string; alResultado: (r: ResultadoPasarela) => void; alCerrar: () => void }) {
  const t = useTx();
  const [cuotas, setCuotas] = useState<number>(1);
  const [persona, setPersona] = useState<'natural' | 'juridica'>('natural');
  const rechaza = useRef(false);
  const alEscribir = (v: string) => {
    rechaza.current = rechazaEnPrueba(medio, v);
  };
  return (
    <Hoja titulo="Pasarela de pagos" alCerrar={alCerrar} className="ca-pasarela">
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          alResultado(rechaza.current ? 'rechazar' : 'aprobar');
        }}
      >
        {medio === 'tarjeta' ? (
          <>
            <CampoPasarela etiqueta="Número de la tarjeta" formato="tarjeta" placeholder="0000 0000 0000 0000" alEscribir={alEscribir} />
            <div className="ca-pasarela__dos">
              <CampoPasarela etiqueta="Vence" formato="vence" placeholder="MM/AA" />
              <CampoPasarela etiqueta="CVV" formato="cvv" placeholder="000" ayuda="Los 3 números del respaldo." oculto />
            </div>
            <CampoPasarela etiqueta="Nombre como aparece en la tarjeta" />
            <div className="ca-pasarela__cuotas">
              <b id="ca-cuotas">{t('Cuotas')}</b>
              <Chips aria-labelledby="ca-cuotas">
                {CUOTAS.map((c) => (
                  <Chip key={c} seleccionado={cuotas === c} alPresionar={() => setCuotas(c)}>
                    {t(cantidad(c, 'cuota'))}
                  </Chip>
                ))}
              </Chips>
              <small>{t('Solo con tarjeta de crédito.')}</small>
            </div>
          </>
        ) : medio === 'pse' ? (
          <>
            <Segmentado
              etiqueta={t('Tipo de persona')}
              opciones={[
                { clave: 'natural', etiqueta: t('Natural') },
                { clave: 'juridica', etiqueta: t('Jurídica') },
              ]}
              activa={persona}
              alCambiar={setPersona}
            />
            <CampoPasarela etiqueta="Banco" placeholder="Busca tu banco" ayuda="Te llevamos a tu banco y vuelves aquí al terminar." alEscribir={alEscribir} lista={BANCOS_PSE} />
          </>
        ) : (
          <CampoPasarela
            key={medio}
            etiqueta={`Celular ${MEDIOS_PAGO[medio]}`}
            formato="celular"
            placeholder="300 000 0000"
            ayuda={medio === 'nequi' ? 'Te llega una notificación para aprobar el pago.' : 'Te llega un código para aprobar el pago.'}
            alEscribir={alEscribir}
          />
        )}
        <button type="submit" className="cl-btn cl-btn--compra cl-btn--bloque">
          <span>{t('Pagar')}</span>
          <span>{total}</span>
        </button>
      </form>
    </Hoja>
  );
}

/** La misma hoja con la pasarela de verdad: lámina «PagoNequi». */
function HojaCobro({ medio, total, cobro, alCerrar }: { medio: MedioPago; total: string; cobro: CobroAqui; alCerrar: () => void }) {
  const t = useTx();
  const { paso } = cobro;
  const ocupado = cobro.pagando || paso?.ocupado;
  return (
    <Hoja titulo={paso ? 'Escribe el código' : tituloCobro(medio)} alCerrar={() => !ocupado && alCerrar()} className="ca-pasarela">
      <CabezaCobro total={total} />
      {paso ? (
        <FormularioCodigo id="ca-cobro" paso={paso} />
      ) : (
        <FormularioCobroPasarela key={medio} id="ca-cobro" formulario={cobro.formulario} medio={medio} ocupado={cobro.pagando} error={cobro.error} alCobrar={cobro.alCobrar} />
      )}
      <div className="cw-cobro__botones">
        <button type="submit" form="ca-cobro" className="cl-btn cl-btn--compra cl-btn--bloque" disabled={ocupado} aria-busy={ocupado}>
          {medio === 'daviplata' && !paso ? (
            t('Recibir el código')
          ) : (
            <>
              <span>{t('Pagar')}</span>
              <span>{total}</span>
            </>
          )}
        </button>
        <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque" disabled={ocupado} onClick={paso ? paso.alPedirOtro : alCerrar}>
          {t(paso ? 'Pedir otro código' : 'Cancelar')}
        </button>
      </div>
    </Hoja>
  );
}

/* ---------- Dónde está la persona ---------- */

/** «Estás en Cali · Esta rifa se vende solo ahí», o el permiso por dar. Solo en rifas de un lugar. */
function DondeEstas({ negado, dado, lugar, municipio, mirando, alUsar }: { negado: boolean; dado: boolean; lugar: LugarVenta; municipio: Pick<Municipio, 'codigoDane' | 'nombre'> | null; mirando: boolean; alUsar: () => void }) {
  const t = useTx();
  const donde = nombreLugar(lugar);
  const sirve = municipio !== null && seCompraDesde(lugar, municipio.codigoDane) !== false;
  // Con varios municipios en la lista se nombra el de la persona, no «5 municipios».
  const aqui = lugar.lugares.length > 1 && municipio ? nombreCorto(municipio.nombre) : donde;
  const titulo = dado ? (sirve ? `Estás en ${aqui}` : municipio ? `Estás en ${nombreCorto(municipio.nombre)}` : 'Tu ubicación está lista') : negado ? 'No pudimos ver tu ubicación' : `Confirma que estás en ${donde}`;
  const detalle = dado
    ? municipio && !sirve
      ? `Esta rifa solo se vende en ${donde}`
      : 'Esta rifa se vende solo ahí'
    : negado
      ? 'Actívala en los ajustes del navegador y vuelve a intentarlo.'
      : 'Esta rifa se vende solo ahí. Miramos tu ubicación al pagar.';
  return (
    <div className="ca-tarjeta ca-donde" role="status">
      <div>
        <Caja icono={negado ? 'alerta' : 'ubicacion'} />
        <p>
          <b>{t(titulo)}</b>
          <small>{t(detalle)}</small>
        </p>
        {dado && <Icono nombre={municipio && !sirve ? 'alerta' : 'check'} tamano={24} className={municipio && !sirve ? undefined : 'ca-si'} />}
      </div>
      {!dado && (
        <Boton compacto variante="secundario" cargando={mirando} alTocar={alUsar}>
          {negado ? 'Reintentar' : 'Usar mi ubicación'}
        </Boton>
      )}
    </div>
  );
}

/* ---------- La pantalla ---------- */

export interface DatosPagoCelular {
  compra: { rifa: Rifa; rifador: Rifador; numeros: string[] };
  reserva: Reserva;
  seg: number;
  comprador: Comprador | null;
  medios: MedioPagoNorma[];
  medio: MedioPago | null;
  apoyo: Record<MedioPago, { apoyo: string; icono: NombreIcono }>;
  /** La hoja «¿Cómo pagas?». */
  eligiendo: boolean;
  alAbrirMedios: () => void;
  alCerrarMedios: () => void;
  alElegir: (m: MedioPago) => void;
  /** La ubicación, en las rifas de un lugar. */
  lugar?: LugarVenta;
  permiso: 'concedido' | 'negado' | 'preguntar' | 'sin-soporte';
  municipio: Municipio | null;
  mirando: boolean;
  alMirar: () => void;
  errorPasarela: boolean;
  /** Ventas en pausa: su aviso, y no se puede pagar. */
  pausa?: ReactNode;
  alPagar: () => void;
  pasarela: boolean;
  alCerrarPasarela: () => void;
  alResultado: (r: ResultadoPasarela) => void;
  /** La pasarela deja pagar aquí mismo. */
  cobro?: CobroAqui;
  children?: ReactNode;
}

function HojaMedios({ medios, medio, apoyo, alElegir, alCerrar }: Pick<DatosPagoCelular, 'medios' | 'medio' | 'apoyo' | 'alElegir'> & { alCerrar: () => void }) {
  const t = useTx();
  const [borrador, setBorrador] = useState(medio);
  return (
    <Hoja
      titulo="¿Cómo pagas?"
      alCerrar={alCerrar}
      className="ca-medios"
      acciones={
        <Boton deshabilitado={!borrador} alTocar={() => borrador && alElegir(borrador)}>
          {borrador ? `Usar ${MEDIOS_PAGO[borrador]}` : 'Elige uno'}
        </Boton>
      }
    >
      <GrupoOpciones etiqueta={t('Medio de pago')}>
        {medios.map((m) => (
          <Opcion key={m.codigo} seleccionada={borrador === m.codigo} alElegir={() => setBorrador(m.codigo)} descripcion={t(apoyo[m.codigo].apoyo)} data-codigo-coljuegos={m.codigoColjuegos}>
            {t(MEDIOS_PAGO[m.codigo])}
          </Opcion>
        ))}
      </GrupoOpciones>
    </Hoja>
  );
}

export function PagoCelular(d: DatosPagoCelular) {
  const t = useTx();
  const { rifa, rifador, numeros } = d.compra;
  const { medio, lugar } = d;
  const combo = esCombo(rifa);
  const total = pesos(rifa.precioBoleto * numeros.length, rifa.moneda);
  // En los combos, la app pide decir dónde está y que es mayor de edad antes de pagar.
  const [declara, setDeclara] = useState(false);
  const [falta, setFalta] = useState(false);
  const pagar = () => {
    if (combo && !declara) {
      setFalta(true);
      document.getElementById('c6-declara')?.focus();
      return;
    }
    d.alPagar();
  };
  const verificada = nivelDe(rifa) === 'verificada';
  const nivel = verificada ? `Verificada por Clover. ${FRASE_SIN_AUTORIZACION}` : ['5 garantías · Autorizada', rifa.garantias.autorizacion].filter(Boolean).join(', ');
  const boton = medio ? (
    <button type="button" className="cl-btn cl-btn--compra cc-boton ca-pagar" aria-label={t(`Pagar ${total}`)} aria-disabled={Boolean(d.pausa)} aria-busy={d.mirando} {...(d.pausa ? { 'aria-describedby': 'c6-pausa' } : {})} onClick={d.mirando ? undefined : pagar}>
      {d.mirando ? <span className="cc-giro" aria-hidden="true" /> : null}
      <span>{t('Pagar')}</span>
      {!combo && <span>{total}</span>}
    </button>
  ) : (
    <Boton alTocar={d.alAbrirMedios}>Elige cómo pagar</Boton>
  );
  return (
    <MarcoCompraCelular
      titulo={combo ? 'Revisa y paga' : 'Resumen y pago'}
      reserva={d.reserva}
      seg={d.seg}
      className="ca-pago"
      dock={
        combo && medio ? (
          <div className="cc-dock__fila">
            <p className="cc-dock__total">
              <b>{total}</b>
              <small>{t(cantidad(numeros.length, 'boleto'))}</small>
            </p>
            {boton}
          </div>
        ) : (
          boton
        )
      }
    >
      <ReservaVence seg={d.seg} cuantos={numeros.length} />
      {combo ? <ResumenPagoCombo rifa={rifa} rifador={rifador.nombre} numeros={numeros} /> : <ResumenPago rifa={rifa} numeros={numeros} />}
      {d.comprador?.nombre.trim() && <p className="cc-pie cc-suave">{t(`A nombre de ${d.comprador.nombre} ${d.comprador.apellido} · C.C. *${d.comprador.documentoTerminaEn}`)}</p>}

      <Seccion titulo={combo ? 'Medio de pago' : '¿Cómo pagas?'}>
        <button type="button" className="ca-tarjeta ca-medio" aria-haspopup="dialog" aria-label={t(medio ? `Medio de pago: ${MEDIOS_PAGO[medio]}. Cambiar` : 'Elige un medio de pago')} onClick={d.alAbrirMedios}>
          <Caja icono={medio ? d.apoyo[medio].icono : 'tarjeta'} />
          <span>
            <b>{t(medio ? MEDIOS_PAGO[medio] : 'Elige un medio de pago')}</b>
            {medio && <small>{t(d.apoyo[medio].apoyo)}</small>}
          </span>
          {medio ? <u>{t('Cambiar')}</u> : <Icono nombre="adelante" tamano={20} />}
        </button>
        <p className="ca-candado">
          <Icono nombre="candado" tamano={16} />
          <span>{t('El pago lo procesa la pasarela. Clover no ve los datos de tu tarjeta ni de tu cuenta.')}</span>
        </p>
      </Seccion>

      {lugar && lugar.tipo !== 'pais' && <DondeEstas dado={d.permiso === 'concedido'} negado={d.permiso === 'negado' || d.permiso === 'sin-soporte'} lugar={lugar} municipio={d.municipio} mirando={d.mirando} alUsar={d.alMirar} />}
      {combo && (
        <Casilla
          id="c6-declara"
          marcada={declara}
          alCambiar={(v) => {
            setDeclara(v);
            setFalta(false);
          }}
          {...(falta ? { error: t('Confírmalo para pagar.') } : {})}
        >
          {t(`Estoy en ${lugar ? nombreLugar(lugar) : 'Colombia'} y tengo más de 18 años.`)}
        </Casilla>
      )}
      {d.errorPasarela && <AvisoLinea tono="alerta" icono="alerta">No pudimos abrir la pasarela de pagos. Inténtalo de nuevo.</AvisoLinea>}
      {d.pausa}
      <AvisoLinea icono={verificada ? 'verificado' : 'autorizacion'}>{nivel}</AvisoLinea>
      <p className="cc-pie cc-suave cc-centro">
        {t('Al pagar aceptas el')}{' '}
        <Link className="ca-regla" href={`/rifas/${rifa.id}?ver=reglamento`} target="_blank">
          {t('reglamento')}
        </Link>{' '}
        {t('de esta rifa.')}
      </p>

      {d.eligiendo && <HojaMedios medios={d.medios} medio={medio} apoyo={d.apoyo} alElegir={d.alElegir} alCerrar={d.alCerrarMedios} />}
      {d.pasarela && medio && (d.cobro ? <HojaCobro medio={medio} total={total} cobro={d.cobro} alCerrar={d.alCerrarPasarela} /> : <HojaPasarela medio={medio} total={total} alResultado={d.alResultado} alCerrar={d.alCerrarPasarela} />)}
      {d.children}
    </MarcoCompraCelular>
  );
}

/** Mientras llega la reserva, o si no se pudo leer. */
export function PagoCelularEspera({ atras, alReintentar }: { atras: string | (() => void); /** No cargó. */ alReintentar?: () => void }) {
  return (
    <MarcoCompraCelular titulo="Resumen y pago" atras={atras} className="ca-pago">
      {alReintentar ? (
        <EstadoCelular error nivel={2} icono="alerta" titulo="No pudimos cargar esto" texto="Revisa tu conexión e inténtalo de nuevo.">
          <button type="button" className="cl-btn" onClick={alReintentar}>
            Reintentar
          </button>
        </EstadoCelular>
      ) : (
        <Esperando etiqueta="Cargando tu reserva" altos={[56, 220, 76]} />
      )}
    </MarcoCompraCelular>
  );
}

/** El banco o la app responden en minutos: se espera con la reserva guardada. */
export function PagoCelularProcesando({ desdeApp, alReintentar }: { /** Pagó desde la app y se abrió este navegador, que no tiene su cuenta. */ desdeApp: boolean; /** Volvió de la pasarela sin respuesta todavía. */ alReintentar?: () => void }) {
  const t = useTx();
  return (
    <EsperaCompra titulo="Estamos confirmando tu pago" texto="Puede tardar unos minutos. Apenas confirme, te mostramos tu boleto.">
      {desdeApp && <p className="cc-pie cc-suave">{t('Si compraste desde la app, ya puedes volver a ella: ahí sale tu boleto.')}</p>}
      <p className="cc-pie cc-suave">{t('Tus números siguen reservados. Si cierras esta pantalla, te avisamos y el boleto aparece en Boletos.')}</p>
      {alReintentar && (
        <Boton variante="secundario" alTocar={alReintentar}>
          Volver a intentar
        </Boton>
      )}
    </EsperaCompra>
  );
}
