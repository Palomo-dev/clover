'use client';

/**
 * Un código que autoriza algo (guardar la cuenta bancaria, firmar el respaldo): casillas, tiempo, reenvío, cambio de
 * canal y cada error con el mensaje del servidor. Quien lo usa pone los botones, según `falta`.
 */
import { useEffect, useId, useState } from 'react';
import { ErrorRepositorio, type CanalCodigo, type CodigoEnviado } from '@clover/datos-rifadores';
import { CodigoVerificacion, Icono } from '@clover/ui-web';
import { useCelular } from '@/locales/kit';
import { minutosSegundos, useCuentaRegresiva } from './comun';
import { EnlaceAlta } from './piezas-alta';

type Fallo = { tipo: 'no-coincide' | 'agotado' | 'vencido' | 'otros-datos' | 'red' | 'otro'; texto: string };

const SIN_RED = 'No pudimos verificar el código. Revisa tu conexión: sigue escrito.';

/** El mensaje del servidor, o `null` si no hubo respuesta. Un 429 también es respuesta. */
export function mensajeServidor(e: unknown): string | null {
  return e instanceof ErrorRepositorio && (e.codigoApi || e.codigo !== 'red') && e.message ? e.message : null;
}

function leerFallo(e: unknown): Fallo {
  const texto = mensajeServidor(e);
  if (!texto) return { tipo: 'red', texto: SIN_RED };
  const api = (e as ErrorRepositorio).codigoApi;
  if (api === 'CODIGO_INCORRECTO') return { tipo: 'no-coincide', texto };
  if (api === 'DEMASIADOS_INTENTOS') return { tipo: 'agotado', texto };
  if (api === 'CODIGO_VENCIDO' || api === 'CODIGO_INEXISTENTE') return { tipo: 'vencido', texto };
  if (api === 'CODIGO_DE_OTROS_DATOS') return { tipo: 'otros-datos', texto };
  return { tipo: 'otro', texto };
}

/** Lo que deja armado cada `?estado=` terminado en estas claves. */
const ARMADOS: Record<string, { codigo?: string; fallo?: Fallo; segundos?: number; aviso?: string; bien?: boolean; verificando?: boolean }> = {
  incorrecto: { codigo: '4829', fallo: { tipo: 'no-coincide', texto: 'El código no es correcto. Te quedan 2 intentos.' }, segundos: 0 },
  vencido: { codigo: '4829', fallo: { tipo: 'vencido', texto: 'Este código venció. Pide uno nuevo.' }, segundos: 0 },
  agotado: { fallo: { tipo: 'agotado', texto: 'Hiciste demasiados intentos. Pide un código nuevo.' }, segundos: 0 },
  reenviado: { segundos: 59, aviso: 'Te enviamos un código nuevo.' },
  red: { codigo: '4829', fallo: { tipo: 'red', texto: SIN_RED } },
  verificando: { codigo: '4829', verificando: true },
};

export interface OpcionesCodigo {
  enviado: CodigoEnviado;
  /** Pide otro, por el mismo medio o por el que diga. */
  pedir: (canal?: CanalCodigo) => Promise<CodigoEnviado>;
  /** Usa el código. Si lanza, el error se muestra aquí. */
  usar: (codigo: string) => Promise<void>;
  /** `incorrecto`, `vencido`, `agotado`, `reenviado`, `red` o `verificando`, para verlo sin pasar por ahí. */
  armado?: string | undefined;
}

export function useCodigo({ enviado, pedir, usar, armado }: OpcionesCodigo) {
  const inicio = ARMADOS[armado ?? ''];
  const cifras = enviado.cifras ?? 6;
  const [envio, setEnvio] = useState(enviado);
  const [codigo, setCodigo] = useState(() => (inicio?.codigo ? '482931'.slice(0, cifras) : ''));
  const [fallo, setFallo] = useState<Fallo | null>(inicio?.fallo ?? null);
  const [verificando, setVerificando] = useState(!!inicio?.verificando);
  const [pidiendo, setPidiendo] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; bien: boolean } | null>(inicio?.aviso ? { texto: inicio.aviso, bien: true } : null);
  const [segundos, reiniciar] = useCuentaRegresiva(inicio?.segundos ?? enviado.segundosParaReenviar ?? 45);
  const caja = useId();
  const primera = () => requestAnimationFrame(() => document.getElementById(caja)?.querySelector('input')?.focus());

  useEffect(() => {
    if (!aviso) return undefined;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  async function verificar(valor = codigo) {
    if (verificando) return;
    // Al completar las cifras ya se probó: repetir el mismo código solo gastaría otro intento.
    if (fallo?.tipo === 'no-coincide' && valor === codigo) {
      primera();
      return;
    }
    if (valor.length < cifras) {
      setFallo({ tipo: 'otro', texto: `Escribe las ${cifras} cifras del código.` });
      primera();
      return;
    }
    setVerificando(true);
    setFallo(null);
    try {
      await usar(valor);
    } catch (e) {
      const f = leerFallo(e);
      setFallo(f);
      if (f.tipo === 'agotado' || f.tipo === 'otros-datos') setCodigo('');
      setVerificando(false);
      if (f.tipo === 'no-coincide') primera();
    }
  }

  async function reenviar(canal?: CanalCodigo) {
    if (pidiendo) return;
    setPidiendo(true);
    try {
      const nuevo = await pedir(canal ?? envio.canal);
      setEnvio(nuevo);
      reiniciar(nuevo.segundosParaReenviar ?? 45);
      setAviso({ texto: 'Te enviamos un código nuevo.', bien: true });
      setCodigo('');
      setFallo(null);
      primera();
    } catch (e) {
      const espera = e instanceof ErrorRepositorio ? Number(e.detalles.segundos) : 0;
      if (espera > 0) reiniciar(espera);
      setAviso({ texto: mensajeServidor(e) ?? 'No pudimos enviar el código. Revisa tu conexión e inténtalo de nuevo.', bien: false });
    } finally {
      setPidiendo(false);
    }
  }

  return {
    cifras,
    envio,
    codigo,
    fallo,
    aviso,
    segundos,
    verificando,
    pidiendo,
    caja,
    escribir: (v: string) => {
      setCodigo(v);
      if (fallo && fallo.tipo !== 'agotado') setFallo(null);
    },
    verificar,
    reenviar,
    /** Ya no sirve el que se envió: el botón principal pide otro. */
    pideOtro: fallo?.tipo === 'agotado' || fallo?.tipo === 'vencido' || fallo?.tipo === 'otros-datos',
  };
}

export type EstadoCodigo = ReturnType<typeof useCodigo>;

/** «Escribe el código que enviamos al correo la***@ejemplo.com». */
export const aDonde = (e: CodigoEnviado): string => `Escribe el código que enviamos ${e.canal === 'celular' ? 'por SMS al celular' : e.canal === 'correo' ? 'al correo' : 'a'} ${e.enviadoA.replace(/^(correo|celular) /, '')}`;

export function CajaCodigo({ c, etiqueta = 'Código de verificación' }: { c: EstadoCodigo; etiqueta?: string }) {
  const otro = c.envio.otrosCanales?.find((x) => x !== c.envio.canal);
  const celular = useCelular();
  const esperando = celular && c.verificando;
  return (
    <>
      <div id={c.caja} className="rw-al-codigo">
        <CodigoVerificacion
          longitud={c.cifras}
          valor={c.codigo}
          alCambiar={c.escribir}
          alCompletar={(v) => void c.verificar(v)}
          error={!!c.fallo && c.fallo.tipo !== 'red' && c.fallo.tipo !== 'otro'}
          deshabilitado={c.verificando || c.fallo?.tipo === 'agotado' || (celular && c.pideOtro)}
          aria-label={etiqueta}
        />
      </div>
      <div className="rw-al-debajo">
        {c.fallo ? (
          <p className="rw-al-error" role="alert">
            <Icono nombre={c.fallo.tipo === 'red' && !celular ? 'sin-red' : 'alerta'} tamano={20} />
            {c.fallo.texto}
          </p>
        ) : (
          <p className="rw-al-codigo__tiempo">{esperando ? 'Verificando…' : 'El código vence en 10 minutos.'}</p>
        )}
        {c.pideOtro || esperando ? null : c.segundos > 0 ? (
          <p className={celular ? 'rw-al-pie' : 'rw-al-codigo__tiempo'}>Puedes pedir otro en {minutosSegundos(c.segundos)}</p>
        ) : (
          <EnlaceAlta alPresionar={() => void c.reenviar()} deshabilitado={c.pidiendo}>
            Reenviar código
          </EnlaceAlta>
        )}
        {otro && c.segundos === 0 && !esperando ? (
          <EnlaceAlta alPresionar={() => void c.reenviar(otro)} deshabilitado={c.pidiendo}>
            {otro === 'celular' ? 'Enviarlo a mi celular' : 'Enviarlo a mi correo'}
          </EnlaceAlta>
        ) : null}
        <div aria-live="polite">
          {c.aviso && c.aviso.texto !== c.fallo?.texto ? (
            <p className="rw-al-tinta">
              <Icono nombre={c.aviso.bien ? 'check' : 'alerta'} tamano={20} />
              {c.aviso.texto}
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}
