'use client';

/**
 * La «pasarela de pagos» dentro del chat (C31): los campos de verdad si la pasarela deja pagar aquí mismo, los simulados
 * (se validan y se descartan) o solo el botón, si se paga en su página. El número de la tarjeta nunca llega a Clover.
 * Enter en los campos no paga ni envía el chat: el pago sale solo con «Confirmar y pagar».
 */
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { MEDIOS_PAGO, pesos, rechazaEnPrueba, type CamposCobro, type FormularioCobro, type MedioPago, type Rifa } from '@clover/datos-compradores';
import { Icono } from '@/locales';
import { Aviso, Chip, GrupoOpciones, Opcion, Segmentado } from '@clover/ui-web';
import { useCelular } from './celular';
import { Modal } from './comunes';
import { BANCOS_PSE } from '@/locales/bancos';
import { FormularioCobroPasarela, FormularioCodigo, useComoSePaga, type PasoCodigo } from '@/locales/f1/cobro';

const ORDEN: MedioPago[] = ['pse', 'tarjeta', 'nequi', 'daviplata'];
const CUOTAS = ['1 cuota', '2 cuotas', '3 cuotas', '6 cuotas', '12 cuotas'];

type Errores = Partial<Record<'numero' | 'vence' | 'cvv' | 'nombre' | 'celular' | 'banco', string>>;

function validarTarjeta(numero: string, vence: string, cvv: string, nombre: string): Errores {
  const e: Errores = {};
  const digitos = numero.replace(/\D/g, '');
  let suma = 0;
  for (let i = 0; i < digitos.length; i++) {
    let d = Number(digitos[digitos.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    suma += d;
  }
  if (digitos.length < 13 || digitos.length > 19 || suma % 10 !== 0) e.numero = 'Revisa el número de la tarjeta.';
  const m = /^(\d{2})\/(\d{2})$/.exec(vence.trim());
  const hoy = new Date();
  const mes = m ? Number(m[1]) : 0;
  const anio = m ? 2000 + Number(m[2]) : 0;
  if (!m || mes < 1 || mes > 12 || anio < hoy.getFullYear() || (anio === hoy.getFullYear() && mes < hoy.getMonth() + 1)) {
    e.vence = 'La fecha de vencimiento no es válida.';
  }
  if (!/^\d{3}$/.test(cvv)) e.cvv = 'Escribe los 3 números del CVV.';
  if (nombre.trim().length < 3) e.nombre = 'Escribe el nombre como aparece en la tarjeta.';
  return e;
}

const sinEnter = (e: KeyboardEvent<HTMLElement>) => {
  if (e.key === 'Enter') e.preventDefault();
};

/** `rechaza`: se escribió el dato de prueba con el que el pago no pasa. */
export interface PagoEnChat {
  rechaza?: boolean;
  cobro?: { formulario: FormularioCobro; campos: CamposCobro };
}

export function Pasarela({
  reservaId,
  rifa,
  numero,
  total,
  moneda,
  procesando,
  sinConexion,
  rechazo,
  sinConfirmar,
  error,
  paso,
  alDejarCodigo,
  alConfirmar,
}: {
  reservaId: string;
  rifa: Rifa;
  numero: string;
  total: number;
  /** Solo si no son pesos colombianos. */
  moneda?: string;
  procesando: boolean;
  sinConexion: boolean;
  /** Aviso de pago rechazado (va sobre el bloque). */
  rechazo?: ReactNode;
  /** En celular: falló la conexión al pagar y la reserva sigue. */
  sinConfirmar?: boolean;
  /** Lo que la pasarela no aceptó de lo escrito. */
  error?: string | null;
  /** Daviplata: ya pidió el código y falta escribirlo. */
  paso: PasoCodigo | null;
  /** Eligió otro medio con el código pedido. */
  alDejarCodigo: () => void;
  alConfirmar: (medio: MedioPago, pago: PagoEnChat) => void;
}) {
  const id = useId();
  const enCelular = useCelular();
  const [medio, setMedio] = useState<MedioPago>('tarjeta');
  const como = useComoSePaga(reservaId, medio);
  const [elegir, setElegir] = useState(false);
  const [provisional, setProvisional] = useState<MedioPago>('tarjeta');
  const [numeroTarjeta, setNumeroTarjeta] = useState('');
  const [vence, setVence] = useState('');
  const [cvv, setCvv] = useState('');
  const [cuotas, setCuotas] = useState(CUOTAS[0]);
  const [nombre, setNombre] = useState('');
  const [persona, setPersona] = useState<'natural' | 'juridica'>('natural');
  const [banco, setBanco] = useState('');
  const [celular, setCelular] = useState('');
  const [errores, setErrores] = useState<Errores>({});
  const panel = useRef<HTMLDivElement>(null);
  const cambiar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (elegir) panel.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
  }, [elegir]);

  const abrirMedios = () => {
    setProvisional(medio);
    setElegir(true);
  };
  const confirmar = () => {
    if (como.estado === 'afuera') return alConfirmar(medio, {});
    let e: Errores = {};
    if (medio === 'tarjeta') e = validarTarjeta(numeroTarjeta, vence, cvv, nombre);
    else if (medio === 'pse') {
      if (!banco.trim()) e.banco = 'Elige tu banco';
    } else if (!/^3\d{9}$/.test(celular.replace(/\D/g, ''))) e.celular = 'Revisa el número de celular.';
    setErrores(e);
    if (Object.keys(e).length > 0) {
      const primero = Object.keys(e)[0];
      document.getElementById(`${id}-${primero}`)?.focus();
      return;
    }
    // Los datos de la tarjeta no salen de este formulario.
    const rechaza = rechazaEnPrueba(medio, medio === 'tarjeta' ? numeroTarjeta : medio === 'pse' ? banco : celular);
    setNumeroTarjeta('');
    setCvv('');
    alConfirmar(medio, { rechaza });
  };

  const campo = (clave: keyof Errores, etiqueta: string, control: ReactNode, ayuda?: string) => (
    <div className={`cl-campo${errores[clave] ? ' is-error' : ''}`}>
      <label className="cl-campo__etiqueta" htmlFor={`${id}-${clave}`}>
        {etiqueta}
      </label>
      {control}
      {errores[clave] && (
        <p className="cl-campo__error" id={`${id}-${clave}-error`}>
          <Icono nombre="alerta" tam={16} />
          {errores[clave]}
        </p>
      )}
      {ayuda && <p className="cl-campo__ayuda">{ayuda}</p>}
    </div>
  );
  const desc = (clave: keyof Errores) => (errores[clave] ? `${id}-${clave}-error` : undefined);

  // Un formulario no puede ir dentro de otro: el de la pasarela de verdad trae el suyo.
  const Marco = como.estado === 'dentro' ? 'div' : 'form';
  const simulado = como.estado === 'simulado';
  const pideCodigo = como.estado === 'dentro' && medio === 'daviplata' && !paso;
  return (
    <>
      {rechazo}
      <Marco className="cw-pas" aria-label="Formulario de la pasarela de pagos" {...(como.estado === 'dentro' ? { role: 'group' } : { onSubmit: (e: FormEvent) => e.preventDefault() })} onKeyDown={sinEnter}>
        {enCelular ? (
          <div className="cs-pas__medio">
            <span className="cl-icono-caja">
              <Icono nombre={medio === 'pse' ? 'banco' : medio === 'tarjeta' ? 'tarjeta' : 'celular'} tam={20} />
            </span>
            <b>{MEDIOS_PAGO[medio]}</b>
            <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" aria-label="Cambiar el medio de pago" disabled={procesando} onClick={abrirMedios}>
              Cambiar
            </button>
          </div>
        ) : (
        <div className="cw-pas__franja">
          <div>
            <Icono nombre="candado" />
            <b>Pasarela de pagos</b>
            <span className="cl-pie cl-texto-2">Pago seguro</span>
          </div>
          <p className="cl-pie cl-texto-2">Este formulario es de la pasarela de pagos. El Asistente de Clover no ve ni guarda los datos de tu tarjeta.</p>
        </div>
        )}
        {enCelular && sinConfirmar && (
          <Aviso tono="alerta" titulo="No pudimos confirmar el pago">
            Tu número sigue reservado. Revisa tu conexión e inténtalo otra vez.
          </Aviso>
        )}
        <fieldset className="cw-pas__cuerpo" disabled={procesando}>
          {!enCelular && (<>
          <div className="cw-pas__total">
            <span className="cl-cuerpo">
              Boleto <b>{numero}</b> · {rifa.nombre}
            </span>
            <span className="cl-dato">Total {pesos(total, moneda)}</span>
          </div>
          <div className="cw-pas__medio">
            <span className="cl-pie cl-texto-2">Medio de pago</span>
            <span className="cl-cuerpo">{MEDIOS_PAGO[medio]}</span>
            <button
              ref={cambiar}
              className="cl-btn cl-btn--secundario cl-btn--compacto"
              type="button"
              aria-expanded={elegir}
              onClick={() => {
                setProvisional(medio);
                setElegir((v) => !v);
              }}
            >
              Cambiar
            </button>
            {elegir && (
              <div
                ref={panel}
                className="cw-pas-medios"
                role="dialog"
                aria-label="Medio de pago"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setElegir(false);
                    cambiar.current?.focus();
                  }
                }}
              >
                <p className="cl-cuerpo-fuerte">Medio de pago</p>
                <div role="radiogroup" aria-label="Medio de pago">
                  {ORDEN.map((m) => (
                    <label key={m} className="cl-casilla">
                      <input type="radio" name={`${id}-medio`} checked={provisional === m} onChange={() => setProvisional(m)} />
                      <span className="cl-casilla__texto">{MEDIOS_PAGO[m]}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  className="cl-btn"
                  onClick={() => {
                    setMedio(provisional);
                    alDejarCodigo();
                    setErrores({});
                    setElegir(false);
                    cambiar.current?.focus();
                  }}
                >
                  Usar este medio
                </button>
              </div>
            )}
          </div>
          </>)}

          {como.estado === 'dentro' && paso && <FormularioCodigo id={`${id}-cobro`} paso={paso} />}
          {como.estado === 'dentro' && !paso && (
            <FormularioCobroPasarela
              key={medio}
              id={`${id}-cobro`}
              formulario={como.formulario}
              medio={medio}
              ocupado={procesando}
              {...(error ? { error } : {})}
              alCobrar={(campos) => alConfirmar(medio, { cobro: { formulario: como.formulario, campos } })}
            />
          )}
          {simulado && medio === 'tarjeta' && (
            <>
              {campo(
                'numero',
                'Número de la tarjeta',
                <div className="cl-entrada cl-entrada--mono">
                  {!enCelular && <Icono nombre="tarjeta" />}
                  <input
                    id={`${id}-numero`}
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-number"
                    placeholder="0000 0000 0000 0000"
                    value={numeroTarjeta}
                    onChange={(e) =>
                      setNumeroTarjeta(
                        e.target.value
                          .replace(/\D/g, '')
                          .slice(0, 19)
                          .replace(/(\d{4})(?=\d)/g, '$1 '),
                      )
                    }
                    aria-invalid={Boolean(errores.numero) || undefined}
                    aria-describedby={desc('numero')}
                  />
                </div>,
              )}
              <div className="cw-pas__tres">
                {campo(
                  'vence',
                  'Vence',
                  <div className="cl-entrada cl-entrada--mono">
                    <input
                      id={`${id}-vence`}
                      type="text"
                      inputMode="numeric"
                      autoComplete="cc-exp"
                      placeholder="MM/AA"
                      value={vence}
                      onChange={(e) => {
                        const d = e.target.value.replace(/\D/g, '').slice(0, 4);
                        setVence(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
                      }}
                      aria-invalid={Boolean(errores.vence) || undefined}
                      aria-describedby={desc('vence')}
                    />
                  </div>,
                )}
                {campo(
                  'cvv',
                  'CVV',
                  <div className="cl-entrada cl-entrada--mono">
                    <input
                      id={`${id}-cvv`}
                      type="password"
                      inputMode="numeric"
                      autoComplete="cc-csc"
                      placeholder="000"
                      maxLength={3}
                      value={cvv}
                      onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, 3))}
                      aria-invalid={Boolean(errores.cvv) || undefined}
                      aria-describedby={desc('cvv')}
                    />
                  </div>,
                  'Los 3 números del respaldo.',
                )}
                {!enCelular && <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor={`${id}-cuotas`}>
                    Cuotas
                  </label>
                  <div className="cl-entrada">
                    <select id={`${id}-cuotas`} value={cuotas} onChange={(e) => setCuotas(e.target.value)}>
                      {CUOTAS.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                    <Icono nombre="abajo" />
                  </div>
                </div>}
              </div>
              {campo(
                'nombre',
                'Nombre como aparece en la tarjeta',
                <div className="cl-entrada">
                  <input
                    id={`${id}-nombre`}
                    type="text"
                    autoComplete="cc-name"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    aria-invalid={Boolean(errores.nombre) || undefined}
                    aria-describedby={desc('nombre')}
                  />
                </div>,
              )}
              {enCelular && (
                <div className="cs-pas__cuotas" role="group" aria-label="Cuotas">
                  <b>Cuotas</b>
                  <div className="cs-chips">
                    {CUOTAS.map((c) => (
                      <Chip key={c} seleccionado={cuotas === c} alPresionar={() => setCuotas(c)}>
                        {c}
                      </Chip>
                    ))}
                  </div>
                  <p>Solo con tarjeta de crédito.</p>
                </div>
              )}
            </>
          )}

          {simulado && medio === 'pse' && (
            <>
              {enCelular ? (
                <Segmentado
                  etiqueta="Tipo de persona"
                  activa={persona}
                  alCambiar={setPersona}
                  opciones={[
                    { clave: 'natural', etiqueta: 'Natural' },
                    { clave: 'juridica', etiqueta: 'Jurídica' },
                  ]}
                />
              ) : (
              <fieldset className="cw-pas__persona">
                <legend className="cl-campo__etiqueta">Tipo de persona</legend>
                <div className="cw-pas__fila">
                  {(['natural', 'juridica'] as const).map((p) => (
                    <label key={p} className="cl-casilla">
                      <input type="radio" name={`${id}-persona`} checked={persona === p} onChange={() => setPersona(p)} />
                      <span className="cl-casilla__texto">{p === 'natural' ? 'Natural' : 'Jurídica'}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              )}
              {campo(
                'banco',
                'Banco',
                <div className="cl-entrada">
                  {!enCelular && <Icono nombre="buscar" tam={20} />}
                  <input
                    id={`${id}-banco`}
                    type={enCelular ? 'text' : 'search'}
                    list={`${id}-bancos`}
                    placeholder="Busca tu banco"
                    title="Elige tu banco"
                    value={banco}
                    onChange={(e) => setBanco(e.target.value)}
                    aria-invalid={Boolean(errores.banco) || undefined}
                    aria-describedby={desc('banco')}
                  />
                  <datalist id={`${id}-bancos`}>
                    {BANCOS_PSE.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>,
                'Te llevamos a tu banco y vuelves aquí al terminar.',
              )}
            </>
          )}

          {simulado &&
            (medio === 'nequi' || medio === 'daviplata') &&
            campo(
              'celular',
              medio === 'nequi' ? 'Celular Nequi' : 'Celular Daviplata',
              <div className="cl-entrada cl-entrada--mono">
                <input
                  id={`${id}-celular`}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="300 000 0000"
                  value={celular}
                  onChange={(e) => setCelular(e.target.value)}
                  aria-invalid={Boolean(errores.celular) || undefined}
                  aria-describedby={desc('celular')}
                />
              </div>,
              medio === 'nequi' ? 'Te llega una notificación para aprobar el pago.' : 'Te llega un código para aprobar el pago.',
            )}

          {sinConexion && procesando && (
            <div className="cl-aviso cl-aviso--exito" role="status">
              <Icono nombre="info" />
              <p className="cl-cuerpo">
                Sin conexión. Si ya elegiste “Confirmar y pagar”, no lo elijas otra vez: te confirmamos el resultado apenas vuelva la conexión.
              </p>
            </div>
          )}
          <button
            className="cl-btn cl-btn--compra cl-btn--bloque"
            {...(como.estado === 'dentro' ? { type: 'submit', form: `${id}-cobro` } : { type: 'button', onClick: confirmar })}
            disabled={procesando || paso?.ocupado || como.estado === 'cargando'}
          >
            {procesando && <span className="cw-girando" aria-hidden="true" />}
            {procesando ? 'Procesando pago…' : pideCodigo ? 'Recibir el código' : enCelular && sinConfirmar ? 'Intentar otra vez' : 'Confirmar y pagar'}
            {enCelular && !procesando && !pideCodigo && <span className="cs-monto">{pesos(total, moneda)}</span>}
          </button>
          {paso && !procesando && (
            <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque" disabled={paso.ocupado} onClick={paso.alPedirOtro}>
              Pedir otro código
            </button>
          )}
          {enCelular && sinConfirmar && (
            <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque" onClick={abrirMedios}>
              Usar otro medio
            </button>
          )}
          {procesando && <p className="cl-pie" role="status">No cierres esta pantalla.</p>}
          <p className="cl-pie cl-texto-2">{enCelular || como.estado === 'dentro' ? 'Formulario de la pasarela de pagos. El asistente no ve tus datos.' : 'Al pagar aceptas los términos de la pasarela de pagos.'}</p>
        </fieldset>
      </Marco>
      {enCelular && (
        <Modal abierto={elegir} alCerrar={() => setElegir(false)} titulo="Medio de pago">
          <div className="cs-pila">
            <GrupoOpciones etiqueta="Elige un medio" className="cs-motivos">
              {ORDEN.map((m) => (
                <Opcion key={m} seleccionada={provisional === m} alElegir={() => setProvisional(m)}>
                  {MEDIOS_PAGO[m]}
                </Opcion>
              ))}
            </GrupoOpciones>
            <button
              type="button"
              className="cl-btn cs-bloque"
              onClick={() => {
                setMedio(provisional);
                alDejarCodigo();
                setErrores({});
                setElegir(false);
              }}
            >
              Usar este medio
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

/** Franja plegada de la pasarela: «Pago aprobado · $ 80.000 · …» o la reserva vencida. */
export function PasarelaPlegada({ texto, dato }: { texto: string; dato?: string }) {
  return (
    <div className="cw-pas cw-pas--plegada">
      <Icono nombre="candado" />
      <b>Pasarela de pagos</b>
      <span className="cl-pie">
        {texto}
        {dato && (
          <>
            {' · '}
            <span className="cl-mono">{dato}</span>
          </>
        )}
      </span>
    </div>
  );
}
