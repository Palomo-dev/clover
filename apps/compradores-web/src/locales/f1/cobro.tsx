'use client';

/**
 * Pagar sin salir de Clover (C6 y C31), con una pasarela de verdad. Lo escrito vive en esta pantalla: el número de la
 * tarjeta va del navegador a la pasarela (`codigoDeTarjeta`) y Clover nunca lo recibe.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { buscarBanco, cantidad, COBRO_VACIO, ErrorDatos, MEDIOS_PAGO, revisarCobro, type CamposCobro, type ErroresCobro, type FormularioCobro, type MedioPago, type ResultadoPago } from '@clover/datos-compradores';
import { Campo, Casilla, Chip, Chips, CodigoVerificacion, Entrada, Icono, Segmentado } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { useTx } from '@/locales/cuenta-celular/piezas';

const CUOTAS = [1, 2, 3, 6, 12] as const;

const cifras = (t: string, tope: number) => t.replace(/\D/g, '').slice(0, tope);
const enGrupos = (t: string, cortes: number[]) => cortes.map((c, i) => t.slice(cortes[i - 1] ?? 0, c)).filter(Boolean);
const TARJETA = (t: string) => enGrupos(cifras(t, 19), [4, 8, 12, 16, 19]).join(' ');
/** El navegador puede llenarlo con el año completo: «12/2029». */
const VENCE = (t: string) => {
  const n = cifras(t, 6);
  return enGrupos(n.length === 6 ? n.slice(0, 2) + n.slice(4) : n.slice(0, 4), [2, 4]).join('/');
};
const CELULAR = (t: string) => enGrupos(cifras(t.replace(/^\s*\+57/, ''), 10), [3, 6, 10]).join(' ');

export const tituloCobro = (medio: MedioPago) => `Paga con ${medio === 'tarjeta' ? 'tarjeta' : MEDIOS_PAGO[medio]}`;

/** Daviplata, después de «Recibir el código»: la persona escribe el que le llegó por mensaje de texto. */
export interface PasoCodigo {
  ocupado: boolean;
  /** «Ese no es. Te queda 1 intento.» */
  error: string | null;
  aviso: string | null;
  /** Cambia con cada código pedido: las casillas empiezan vacías. */
  vuelta: number;
  alEntregar: (codigo: string) => void;
  alPedirOtro: () => void;
}

const SIN_PASO = { error: null, aviso: null, ocupado: false };

/** El paso del código en una reserva. `paso` es null mientras no se está esperando uno. */
export function usePasoCodigo(
  reservaId: string,
  cada: {
    /** Pasados `esperaMs`, la pasarela todavía no dice cómo quedó. */
    alEsperar: () => void;
    esperaMs: number;
    /** No era, o no se pudo entregar: se vuelve a las casillas. */
    alVolver: () => void;
    alTerminar: (pago: Exclude<ResultadoPago, { estado: 'codigo' }>) => void;
  },
) {
  const repo = useRepositorio();
  const [estado, setEstado] = useState<{ reservaId: string; vuelta: number; ocupado: boolean; error: string | null; aviso: string | null } | null>(null);
  const abrir = () => setEstado((e) => ({ reservaId, vuelta: (e?.vuelta ?? 0) + 1, ...SIN_PASO }));
  const poner = (c: Partial<typeof SIN_PASO> | { error: string } | { aviso: string }) => setEstado((e) => e && { ...e, ...SIN_PASO, ...c });
  const falla = (e: unknown) => poner({ error: e instanceof ErrorDatos && e.message ? e.message : 'No pudimos confirmar el pago. Inténtalo de nuevo.' });
  const entregar = async (codigo: string) => {
    poner({ ocupado: true });
    const espera = setTimeout(cada.alEsperar, cada.esperaMs);
    try {
      const pago = await repo.entregarCodigoPago(reservaId, codigo);
      clearTimeout(espera);
      if (pago.estado === 'codigo') {
        abrir();
        cada.alVolver();
      } else {
        setEstado(null);
        cada.alTerminar(pago);
      }
    } catch (e) {
      clearTimeout(espera);
      falla(e);
      cada.alVolver();
    }
  };
  const pedirOtro = async () => {
    poner({ ocupado: true });
    try {
      await repo.pedirOtroCodigoPago(reservaId);
      setEstado((e) => e && { ...e, ...SIN_PASO, vuelta: e.vuelta + 1, aviso: 'Te enviamos otro código.' });
    } catch (e) {
      falla(e);
    }
  };
  const paso: PasoCodigo | null =
    estado?.reservaId === reservaId
      ? { ocupado: estado.ocupado, error: estado.error, aviso: estado.aviso, vuelta: estado.vuelta, alEntregar: (c) => void entregar(c), alPedirOtro: () => void pedirOtro() }
      : null;
  return { paso, abrir, cerrar: () => setEstado(null) };
}

/** Las seis casillas. Los botones van aparte, como en el formulario del medio. */
export function FormularioCodigo({ id, paso }: { id: string; paso: PasoCodigo }) {
  return <CasillasCodigo key={paso.vuelta} id={id} paso={paso} />;
}

function CasillasCodigo({ id, paso }: { id: string; paso: PasoCodigo }) {
  const t = useTx();
  const [codigo, setCodigo] = useState('');
  const [faltan, setFaltan] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const error = faltan ? 'Escribe las 6 cifras.' : paso.error;
  useEffect(() => {
    if (!paso.ocupado) form.current?.querySelector('input')?.focus();
  }, [paso.ocupado]);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (paso.ocupado) return;
    setFaltan(codigo.length < 6);
    if (codigo.length === 6) paso.alEntregar(codigo);
  };
  return (
    <form id={id} ref={form} className="cw-cobro cw-cobro--codigo" noValidate autoComplete="off" onSubmit={enviar}>
      <p>{t('Te lo envió Daviplata por mensaje de texto. Al escribirlo, apruebas el pago.')}</p>
      <Campo como="grupo" etiqueta={t('Código de 6 cifras')} deshabilitado={paso.ocupado} {...(error ? { error: t(error) } : { ayuda: t('No se lo des a nadie. Clover no lo guarda.') })}>
        <CodigoVerificacion
          valor={codigo}
          alCambiar={(v) => {
            setCodigo(v);
            setFaltan(false);
          }}
        />
      </Campo>
      {paso.aviso && !error && <p role="status">{t(paso.aviso)}</p>}
    </form>
  );
}

export type ComoSePaga = { estado: 'cargando' | 'simulado' | 'afuera' } | { estado: 'dentro'; formulario: FormularioCobro };

/** Cómo se paga esa reserva con ese medio: aquí mismo o en la página de la pasarela. */
export function useComoSePaga(reservaId: string, medio: MedioPago): ComoSePaga {
  const repo = useRepositorio();
  const clave = `${reservaId} ${medio}`;
  const [listo, setListo] = useState<{ clave: string; como: ComoSePaga } | null>(null);
  useEffect(() => {
    let vigente = true;
    const poner = (como: ComoSePaga) => vigente && setListo({ clave, como });
    repo
      .pagoExterno()
      .then(async (externo) => {
        if (!externo) return poner({ estado: 'simulado' });
        const formulario = await repo.formularioPago(reservaId, medio);
        poner(formulario ? { estado: 'dentro', formulario } : { estado: 'afuera' });
      })
      .catch(() => poner({ estado: 'afuera' }));
    return () => {
      vigente = false;
    };
  }, [repo, reservaId, medio, clave]);
  return listo?.clave === clave ? listo.como : { estado: 'cargando' };
}

/** El formulario del medio. El botón de pagar va aparte, con `form={id}`: cada pantalla lo pone en su sitio. */
export function FormularioCobroPasarela({
  id,
  formulario,
  medio,
  ocupado,
  error,
  alCobrar,
}: {
  id: string;
  formulario: FormularioCobro;
  medio: MedioPago;
  ocupado: boolean;
  /** Lo que la pasarela no aceptó: va bajo el primer campo. */
  error?: string | null;
  alCobrar: (campos: CamposCobro) => void;
}) {
  const t = useTx();
  const [campos, setCampos] = useState<CamposCobro>(COBRO_VACIO);
  const [errores, setErrores] = useState<ErroresCobro>({});
  const [escrito, setEscrito] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const poner = <C extends keyof CamposCobro>(campo: C, valor: CamposCobro[C]) => {
    setCampos((c) => ({ ...c, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
  };
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (ocupado) return;
    const faltan = revisarCobro(medio, campos);
    setErrores(faltan);
    if (Object.keys(faltan).length === 0) return alCobrar(campos);
    /* El primero que falta, cuando ya esté marcado. */
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  };
  const mal = (campo: keyof CamposCobro, primero = false) => {
    const texto = errores[campo] ?? (primero ? error : undefined);
    return texto ? { error: t(texto) } : {};
  };
  const comun = { deshabilitado: ocupado } as const;
  const hallados = escrito.trim() && !campos.banco ? buscarBanco(formulario.bancos, escrito) : null;
  return (
    <form id={id} ref={form} className="cw-cobro" noValidate onSubmit={enviar}>
      {medio === 'tarjeta' ? (
        <>
          <Campo etiqueta={t('Número de la tarjeta')} {...mal('numero', true)} {...comun}>
            <Entrada mono inputMode="numeric" placeholder="0000 0000 0000 0000" autoComplete="cc-number" valor={campos.numero} alCambiar={(v) => poner('numero', TARJETA(v))} />
          </Campo>
          <div className="cw-cobro__dos">
            <Campo etiqueta={t('Vence')} {...mal('vence')} {...comun}>
              <Entrada mono inputMode="numeric" placeholder="MM/AA" autoComplete="cc-exp" valor={campos.vence} alCambiar={(v) => poner('vence', VENCE(v))} />
            </Campo>
            <Campo etiqueta="CVV" ayuda={t('Los 3 números del respaldo.')} {...mal('cvv')} {...comun}>
              <Entrada mono inputMode="numeric" placeholder="000" autoComplete="cc-csc" className="cw-cobro__oculta" valor={campos.cvv} alCambiar={(v) => poner('cvv', cifras(v, 4))} />
            </Campo>
          </div>
          <Campo etiqueta={t('Nombre como aparece en la tarjeta')} {...mal('nombre')} {...comun}>
            <Entrada autoComplete="cc-name" autoCapitalize="characters" maxLength={60} valor={campos.nombre} alCambiar={(v) => poner('nombre', v)} />
          </Campo>
          <div className="cw-cobro__cuotas">
            <b id={`${id}-cuotas`}>{t('Cuotas')}</b>
            <Chips aria-labelledby={`${id}-cuotas`}>
              {CUOTAS.map((c) => (
                <Chip key={c} seleccionado={campos.cuotas === c} alPresionar={() => poner('cuotas', c)}>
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
            activa={campos.persona}
            alCambiar={(v) => poner('persona', v)}
          />
          <div>
            <Campo etiqueta={t('Banco')} ayuda={t('Te llevamos a tu banco y vuelves aquí al terminar.')} {...mal('banco', true)} {...comun}>
              <Entrada
                placeholder={t('Busca tu banco')}
                autoComplete="off"
                valor={escrito}
                alCambiar={(v) => {
                  setEscrito(v);
                  poner('banco', '');
                }}
              />
            </Campo>
            {hallados && (
              <ul className="cw-cobro__bancos">
                {hallados.map((b) => (
                  <li key={b.codigo}>
                    <button
                      type="button"
                      onClick={() => {
                        setEscrito(b.nombre);
                        poner('banco', b.codigo);
                      }}
                    >
                      {b.nombre}
                    </button>
                  </li>
                ))}
                {hallados.length === 0 && <li>{t('No encontramos ese banco.')}</li>}
              </ul>
            )}
          </div>
        </>
      ) : medio === 'daviplata' ? (
        <>
          <p className="cw-cobro__cedula">
            <b>{formulario.documento}</b>
            <small>{t('La cédula de tu registro')}</small>
          </p>
          <p className="cw-cobro__nota">{t('Te llega un código por mensaje de texto al celular de tu Daviplata.')}</p>
          {error && (
            <p className="cl-campo__error" role="alert">
              <Icono nombre="alerta" tamano={16} />
              {t(error)}
            </p>
          )}
        </>
      ) : (
        <Campo etiqueta={t(`Celular ${MEDIOS_PAGO[medio]}`)} ayuda={t('Te llega una notificación para aprobar el pago.')} {...mal('celular', true)} {...comun}>
          <Entrada mono inputMode="tel" placeholder="300 000 0000" autoComplete="tel-national" valor={campos.celular} alCambiar={(v) => poner('celular', CELULAR(v))} />
        </Campo>
      )}
      <Casilla marcada={campos.acepta} alCambiar={(v) => poner('acepta', v)} deshabilitado={ocupado} {...mal('acepta')}>
        {t('Acepto los')}{' '}
        <a className="cl-enlace" href={formulario.terminosUrl} target="_blank" rel="noreferrer">
          {t('términos de la pasarela')}
        </a>{' '}
        {t('y el')}{' '}
        <a className="cl-enlace" href={formulario.datosUrl} target="_blank" rel="noreferrer">
          {t('uso de mis datos')}
        </a>{' '}
        {t('para este pago.')}
      </Casilla>
    </form>
  );
}

/** «Formulario de la pasarela de pagos» y el valor en grande, como en la lámina PagoNequi. */
export function CabezaCobro({ total }: { total: string }) {
  const t = useTx();
  return (
    <>
      <p className="cw-pasarela__quien">
        <Icono nombre="candado" tamano={20} />
        {t('Formulario de la pasarela de pagos')}
      </p>
      <p className="cw-pasarela__monto">{total}</p>
    </>
  );
}
