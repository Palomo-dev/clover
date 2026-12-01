'use client';

/**
 * C15 · Verificador público: formulario, escáner de QR y resultado (válido / no válido), sin sesión.
 * Recibe el repositorio por props para poder probarlo sin el proveedor.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  fecha,
  fechaHora,
  hora,
  miles,
  type RepositorioCompradores,
  type VerificacionBoleto,
} from '@clover/datos-compradores';
import { Esqueleto, Icono } from '@/locales';
import { VisorCamara } from './camara';
import { Aviso, EtiquetaAnulado, EtiquetaBoleto, ErrorZona, LineaTiempo, SelloCompacto, Verificado, type PasoTiempo } from './piezas';

const MINIMO = 13;
const LIMITE_CONSULTAS = 10;

/** Los boletos de ensayo llevan este prefijo (así los entrega la API: ENSAYO-CLV-0427-7KQ2). */
const PREFIJO_ENSAYO = 'ENSAYO-';

/** El código sin el prefijo de ensayo, para medir si está completo. */
function sinPrefijo(codigo: string): string {
  return codigo.startsWith(PREFIJO_ENSAYO) ? codigo.slice(PREFIJO_ENSAYO.length) : codigo;
}

/**
 * Mayúsculas, sin espacios y con guiones automáticos (CLV-0427-7KQ2) mientras no se escriban a mano.
 * Conserva el prefijo «ENSAYO-» de los boletos de ensayo y formatea lo que sigue.
 */
export function formatearCodigo(valor: string): string {
  const v = valor.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (v.startsWith('ENSAYO')) {
    const resto = v.slice('ENSAYO'.length).replace(/^-+/, '');
    return resto ? `${PREFIJO_ENSAYO}${formatearCodigo(resto)}` : v.slice(0, PREFIJO_ENSAYO.length);
  }
  if (v.includes('-')) return v.replace(/-{2,}/g, '-').slice(0, 16);
  const crudo = v;
  if (!crudo.startsWith('CLV') || crudo.length <= 3) return crudo.slice(0, 16);
  const resto = crudo.slice(3);
  const numero = resto.slice(0, 4);
  const sufijo = resto.slice(4, 8);
  return `CLV-${numero}${sufijo ? `-${sufijo}` : ''}`;
}

/** Saca el código de un texto leído en un QR (enlace clover.example/v/CLV-… o el código solo). */
export function codigoDeQr(texto: string): string | null {
  const m = texto.toUpperCase().match(/CLV-\d{4,}-[A-Z0-9]{4}/);
  return m ? m[0] : null;
}

type Resultado =
  | { tipo: 'nada' }
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | { tipo: 'muchas' }
  | { tipo: 'listo'; v: VerificacionBoleto; consultado: Date };

export function Verificador({
  repo,
  codigoInicial,
  movil,
  demo,
}: {
  repo: RepositorioCompradores;
  /** `?demo=cargando|error` para revisar esos estados. */
  demo?: string | null;
  /** Desde el QR o el enlace: el campo llega lleno y se verifica solo. */
  codigoInicial?: string | null;
  movil?: boolean;
}) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const zona = useRef<HTMLDivElement>(null);
  const consultas = useRef<number[]>([]);
  const [codigo, setCodigo] = useState(() => (codigoInicial ? formatearCodigo(codigoInicial) : ''));
  const [errorFormato, setErrorFormato] = useState(false);
  const [resultado, setResultado] = useState<Resultado>(() =>
    demo === 'cargando' ? { tipo: 'cargando' } : demo === 'error' ? { tipo: 'error' } : { tipo: 'nada' },
  );
  const [escaner, setEscaner] = useState(false);
  const ultimo = useRef<string>('');

  const verificar = useCallback(
    async (valor: string, bajar?: boolean) => {
      const ahora = Date.now();
      consultas.current = consultas.current.filter((t) => ahora - t < 60_000);
      if (consultas.current.length >= LIMITE_CONSULTAS) {
        setResultado({ tipo: 'muchas' });
        return;
      }
      consultas.current.push(ahora);
      ultimo.current = valor;
      setErrorFormato(false);
      setResultado({ tipo: 'cargando' });
      try {
        const v = await repo.verificarBoleto(valor);
        setResultado({ tipo: 'listo', v, consultado: new Date() });
        if (bajar) window.setTimeout(() => zona.current?.scrollIntoView?.({ block: 'start' }), 0);
      } catch {
        setResultado({ tipo: 'error' });
      }
    },
    [repo],
  );

  // Llegó por el QR (?codigo=): verifica sin pulsar «Verificar» y baja hasta el resultado.
  const inicial = useRef(codigoInicial);
  useEffect(() => {
    const c = inicial.current;
    if (demo === 'cargando' || demo === 'error') return;
    if (c && sinPrefijo(formatearCodigo(c)).length >= MINIMO) void verificar(formatearCodigo(c), true);
  }, [verificar, demo]);

  const enviar = () => {
    if (sinPrefijo(codigo).length < MINIMO) {
      setErrorFormato(true);
      entrada.current?.focus();
      return;
    }
    void verificar(codigo);
  };

  const otro = () => {
    setCodigo('');
    setResultado({ tipo: 'nada' });
    setErrorFormato(false);
    entrada.current?.focus();
    entrada.current?.scrollIntoView?.({ block: 'center' });
  };

  const cargando = resultado.tipo === 'cargando';
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;

  return (
    <>
      <form
        className={`cl-pila ${movil ? 'cl-pila--4' : 'cl-pila--5'} cw-f2-formulario`}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
      >
        <div className="cw-f2-verificar">
          <div className={`cl-campo${errorFormato ? ' is-error' : ''}`}>
            <label className="cl-campo__etiqueta" htmlFor={id}>
              Código de verificación
            </label>
            <div className="cl-entrada cl-entrada--mono">
              <input
                ref={entrada}
                id={id}
                type="text"
                inputMode="text"
                placeholder="CLV-0000-XXXX"
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                value={codigo}
                aria-invalid={errorFormato || undefined}
                aria-describedby={errorFormato ? `${idError} ${idAyuda}` : idAyuda}
                onChange={(e) => {
                  setCodigo(formatearCodigo(e.target.value));
                  if (errorFormato) setErrorFormato(false);
                }}
                onBlur={() => setErrorFormato(codigo.length > 0 && sinPrefijo(codigo).length < MINIMO)}
              />
            </div>
          </div>
          <button
            className={`cl-btn cl-btn--bloque${cargando ? ' cw-f2-btn-cargando' : ''}`}
            type="submit"
            disabled={cargando || sinPrefijo(codigo).length < MINIMO}
            aria-busy={cargando || undefined}
          >
            {cargando ? (
              <>
                <span className="cw-f2-indicador" aria-hidden="true" />
                Verificando…
              </>
            ) : (
              'Verificar'
            )}
          </button>
          {errorFormato && (
            <p className="cl-campo__error" id={idError}>
              Escribe el código completo: CLV-0000-XXXX.
            </p>
          )}
          <p className="cl-campo__ayuda" id={idAyuda}>
            Está en el talón del boleto, debajo del QR.
          </p>
        </div>
        <p className="cw-f2-o">o</p>
        <div>
          <button className={`cl-btn cl-btn--secundario${movil ? ' cl-btn--bloque' : ''}`} type="button" onClick={() => setEscaner(true)}>
            <Icono nombre="camara" />
            Escanear el QR
          </button>
        </div>
      </form>

      <div ref={zona} className="cw-f2-zona-resultado">
        <ZonaResultado resultado={resultado} alReintentar={() => void verificar(ultimo.current || codigo)} />
      </div>

      {resultado.tipo !== 'nada' && resultado.tipo !== 'cargando' && (
        <div className="cw-f2-otro">
          <button className="cl-btn cl-btn--texto" type="button" onClick={otro}>
            Verificar otro boleto
          </button>
        </div>
      )}
      <p className="cw-f2-ayuda cw-f2-solo-clover">Los boletos de Clover solo se venden en Clover y siempre llevan este código.</p>

      <VisorCamara
        abierto={escaner}
        modo="qr"
        alCerrar={() => setEscaner(false)}
        textoSalida="Escribir el código"
        alSalida={() => {
          setEscaner(false);
          window.setTimeout(() => entrada.current?.focus(), 0);
        }}
        alLeerQr={(texto) => {
          const c = codigoDeQr(texto);
          if (!c) return 'Este QR no es de un boleto de Clover.';
          setEscaner(false);
          setCodigo(c);
          void verificar(c, true);
          return null;
        }}
      />
    </>
  );
}

function ZonaResultado({ resultado, alReintentar }: { resultado: Resultado; alReintentar: () => void }) {
  if (resultado.tipo === 'nada') return null;
  if (resultado.tipo === 'cargando') return <EsqueletoResultado />;
  if (resultado.tipo === 'error')
    return (
      <div className="cw-f2-resultado">
        <ErrorZona titulo="No pudimos verificar el boleto ahora" texto="Revisa tu conexión e intenta de nuevo." alReintentar={alReintentar} />
      </div>
    );
  if (resultado.tipo === 'muchas')
    return (
      <Aviso>
        <p>Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo.</p>
      </Aviso>
    );
  const { v, consultado } = resultado;
  if (!v.valido)
    return (
      <section className="cw-f2-resultado" aria-live="polite" aria-label="Resultado de la verificación">
        <div className="cw-f2-resultado__cabeza">
          <span className="cl-icono-caja">
            <Icono nombre="alerta" />
          </span>
          <h2 className="cl-h3">No encontramos ese código</h2>
        </div>
        <p className="cl-cuerpo">
          Revisa que esté completo: CLV, cuatro cifras y cuatro letras o números. Si lo copiaste de un mensaje, compáralo con el talón del boleto.
        </p>
        <Aviso>
          <p>Si alguien te vendió un boleto por fuera de la app de Clover, no es válido.</p>
        </Aviso>
      </section>
    );

  const { boleto, rifador, historial } = v;
  const rifa = v.rifa;
  const sorteada = rifa.estado === 'sorteada';
  const estadoRifa = rifa.estado;
  const total = rifa.cantidadBoletos;
  const anulado = boleto.estado === 'anulado';
  const primero = historial.findIndex((h) => !h.hecho);
  // «En venta» es un periodo: sigue en curso hasta el cierre de ventas.
  const actual = primero > 0 && historial[primero - 1]?.titulo === 'En venta' ? primero - 1 : primero;

  const textoPaso = (titulo: string, fechaIso: string, hecho: boolean) => {
    switch (titulo) {
      case 'Rifa autorizada':
        return (
          <>
            <span className="cl-mono">{fecha(fechaIso)}</span> · {v.rifa.garantias.autorizacion}
          </>
        );
      case 'En venta':
        return (
          <>
            Desde el <span className="cl-mono">{fecha(fechaIso)}</span>
            {' '}
            · <span className="cl-mono">{miles(rifa.vendidos)}</span> de <span className="cl-mono">{miles(total)}</span> vendidos
          </>
        );
      case 'Cierre de ventas':
        return <span className="cl-mono">{fechaHora(fechaIso)}</span>;
      case 'Sorteo':
        return (
          <>
            <span className="cl-mono">{fechaHora(fechaIso)}</span> · Lotería de {v.rifa.loteria}
          </>
        );
      case 'Resultado':
        return hecho && rifa.resultado ? (
          <>
            Premio mayor <span className="cl-mono">{rifa.resultado.premioMayor}</span>
            {rifa.resultado.serie && (
              <>
                , serie <span className="cl-mono">{rifa.resultado.serie}</span>
              </>
            )}{' '}
            · ganó el <span className="cl-mono">{rifa.resultado.numeroGanador}</span>
          </>
        ) : (
          'Se publica aquí después del sorteo'
        );
      default:
        return hecho ? 'Entregado' : sorteada ? 'En coordinación' : 'Pendiente';
    }
  };

  const pasos: PasoTiempo[] = historial.map((h, i) => ({
    titulo: h.titulo,
    texto: textoPaso(h.titulo, h.fecha, h.hecho),
    estado: i === actual ? 'actual' : h.hecho ? 'hecho' : 'pendiente',
  }));

  const historialVista = (
    <section className="cw-f2-seccion cw-f2-historial" aria-label="Historial de la rifa">
      <h2 className="cl-h3">Historial de la rifa</h2>
      <LineaTiempo pasos={pasos} />
    </section>
  );

  if (anulado)
    return (
      <>
        <section className="cw-f2-resultado" aria-live="polite" aria-label="Resultado de la verificación">
          <div className="cw-f2-resultado__cabeza">
            <span className="cl-icono-caja cl-icono-caja--tinta">
              <Icono nombre="alerta" />
            </span>
            <div className="cw-f2-fila" style={{ gap: 12 }}>
              <h2 className="cl-h3">Boleto anulado</h2>
              <EtiquetaAnulado />
            </div>
          </div>
          <dl className="cl-datos">
            <div>
              <dt>Rifa</dt>
              <dd>{rifa.nombre}</dd>
            </div>
            <div>
              <dt>Número</dt>
              <dd className="cl-dato">{boleto.numero}</dd>
            </div>
            {v.anulacion && (
              <>
                <div>
                  <dt>Anulado el</dt>
                  <dd className="cl-dato">{fecha(v.anulacion.fecha)}</dd>
                </div>
                <div>
                  <dt>Motivo</dt>
                  <dd>{v.anulacion.motivo}</dd>
                </div>
              </>
            )}
          </dl>
          <p className="cl-cuerpo">Este boleto ya no participa en el sorteo. El número volvió a quedar disponible.</p>
        </section>
        {historialVista}
      </>
    );

  return (
    <>
      <section className="cw-f2-resultado" aria-live="polite" aria-label="Resultado de la verificación">
        <div className="cw-f2-resultado__cabeza">
          <span className="cl-icono-caja cl-icono-caja--verde">
            <Icono nombre="verificado" />
          </span>
          <div>
            <h2 className="cl-h3">Boleto válido</h2>
            <p className="cl-pie cl-mono cl-texto-2">
              Consultado el {fecha(consultado)} · {hora(consultado)}
            </p>
          </div>
        </div>
        <dl className="cl-datos">
          <div>
            <dt>Rifa</dt>
            <dd>{v.rifa.nombre}</dd>
          </div>
          <div>
            <dt>Número</dt>
            <dd className="cl-dato">{boleto.numero}</dd>
          </div>
          <div>
            <dt>Titular</dt>
            <dd>{boleto.titular}</dd>
          </div>
          <div>
            <dt>Estado del boleto</dt>
            {boleto.estado === 'ganador' || boleto.estado === 'no_ganador' ? (
              <dd style={{ marginTop: 4 }}>
                <EtiquetaBoleto estado={boleto.estado} />
              </dd>
            ) : (
              <dd>Participa en el sorteo</dd>
            )}
          </div>
          <div>
            <dt>Estado de la rifa</dt>
            {estadoRifa === 'sorteada' ? (
              <dd>
                Sorteada el <span className="cl-mono">{fecha(v.rifa.fechaSorteo)}</span>
              </dd>
            ) : estadoRifa === 'cancelada' ? (
              <dd>Cancelada</dd>
            ) : (
              <dd style={{ marginTop: 4 }}>
                <EtiquetaBoleto estado={estadoRifa} />
              </dd>
            )}
          </div>
          <div>
            <dt>Sorteo</dt>
            <dd>
              <span className="cl-mono" style={{ fontSize: 14 }}>
                {fechaHora(v.rifa.fechaSorteo)}
              </span>{' '}
              · Lotería de {v.rifa.loteria}
            </dd>
          </div>
          <div>
            <dt>Rifador</dt>
            <dd className="cw-f2-dd-fila">
              {rifador.nombre} {rifador.verificado && <Verificado />}
            </dd>
          </div>
          <div>
            <dt>Autorización</dt>
            <dd className="cl-dato">{v.rifa.garantias.autorizacion}</dd>
          </div>
        </dl>
        <div>
          <SelloCompacto garantias={v.rifa.garantias} />
        </div>
      </section>
      {historialVista}
    </>
  );
}

function EsqueletoResultado() {
  const anchos = [200, 64, 96, 170, 80, 190, 180, 150];
  const pasos = [
    [140, 260],
    [90, 210],
    [150, 270],
    [80, 200],
    [110, 230],
    [160, 280],
  ] as const;
  return (
    <div aria-busy="true">
      <p className="cl-oculto" role="status">
        Verificando…
      </p>
      <div className="cw-f2-resultado" aria-hidden="true">
        <div className="cw-f2-resultado__cabeza">
          <Esqueleto ancho={48} alto={48} className="cw-f2-esq-caja" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Esqueleto ancho={180} alto={20} />
            <Esqueleto ancho={220} alto={12} />
          </div>
        </div>
        <div className="cw-f2-esq-datos">
          {anchos.map((a, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Esqueleto ancho={96} alto={12} />
              <Esqueleto ancho={a} alto={16} />
            </div>
          ))}
        </div>
      </div>
      <div className="cw-f2-seccion" aria-hidden="true">
        <Esqueleto ancho={200} alto={20} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {pasos.map(([a, b], i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '20px 1fr', gap: 16, alignItems: 'start' }}>
              <Esqueleto ancho={20} alto={20} className="cw-f2-esq-punto" />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 2 }}>
                <Esqueleto ancho={a} alto={16} />
                <Esqueleto ancho={b} alto={12} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
