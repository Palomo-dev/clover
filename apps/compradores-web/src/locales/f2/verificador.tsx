'use client';

/**
 * C15 · Verificador público: formulario, escáner de QR y resultado (válido / no válido), sin sesión, ampliado con
 * TC2 (comprobar por código, QR o PDF, con el sello público y su prueba).
 * Recibe el repositorio por props para poder probarlo sin el proveedor.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  fecha,
  fechaHora,
  hora,
  leerQrBoleto,
  miles,
  type RepositorioCompradores,
  type VerificacionBoleto,
  type VerificacionSello,
} from '@clover/datos-compradores';
import { FilaArchivo, ResultadoSello, ZonaPdf } from '@/locales/sorteo/comprobacion';
import { Esqueleto, Icono } from '@/locales';
import { TEXTO_ESTADO_NUMERO, estadoDeNorma } from '@/locales/estados-numero';
import { HuellaBoleto } from '@/locales/huella';
import { VisorCamara } from './camara';
import { Aviso, EtiquetaAnulado, EtiquetaBoleto, ErrorZona, LineaTiempo, SelloCompacto, Verificado, useAvisoBreve, useMedia, type PasoTiempo } from './piezas';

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
  | {
      tipo: 'listo';
      /** Con el código: la verificación de C15 (con `sello` cuando el repositorio lo trae). */
      v?: VerificacionBoleto;
      /** Con el QR (código y huella), el PDF o en revisión: la comprobación del sello (TC2). */
      s?: VerificacionSello;
      consultado: Date;
    };

/** Lo que lee una consulta del verificador (sin el estado ni la hora). */
type Leer = () => Promise<Omit<Extract<Resultado, { tipo: 'listo' }>, 'tipo' | 'consultado'>>;

type Forma = 'codigo' | 'qr' | 'pdf';
const FORMAS: { id: Forma; texto: string }[] = [
  { id: 'codigo', texto: 'Código' },
  { id: 'qr', texto: 'QR' },
  { id: 'pdf', texto: 'PDF' },
];

/** Revisión de las mesas TC2 (`?estado=`): el resultado de la comprobación que se fuerza en el repositorio de ejemplo. */
const ESTADOS_COMPROBACION = ['coincide', 'no_coincide', 'sellando'] as const;
type EstadoComprobacion = (typeof ESTADOS_COMPROBACION)[number];

/**
 * C15 · Verificador público, ampliado con TC2: tres formas de comprobar un boleto (código, QR con la cámara y el PDF
 * del boleto), el resultado con su sello y su prueba, y el reporte de un archivo alterado. Sin sesión.
 * En celular (< 1024) las tres formas van una debajo de otra y, con un resultado, el formulario se oculta (como en
 * TC2b y TC2c); en escritorio (TC2d) van en pestañas a la izquierda y el resultado a la derecha.
 */
export function Verificador({
  repo,
  codigoInicial,
  huellaInicial,
  pdfInicial,
  estado,
  demo,
}: {
  repo: RepositorioCompradores;
  /** `?demo=cargando|error` para revisar esos estados. */
  demo?: string | null;
  /** Desde el QR o el enlace: el campo llega lleno y se verifica solo. */
  codigoInicial?: string | null;
  /** Desde el enlace «Comprobar el sello» (C10) o el QR: la huella que trae (`?huella=`). */
  huellaInicial?: string | null;
  /** Revisión (TC2d): comprueba un PDF de ejemplo por su nombre (`?pdf=boleto-0427.pdf`). */
  pdfInicial?: string | null;
  /** Revisión de las mesas (`?estado=coincide|no_coincide|sellando`). */
  estado?: string | null;
}) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const zona = useRef<HTMLDivElement>(null);
  const consultas = useRef<number[]>([]);
  const ancho = useMedia('(min-width: 1024px)');
  const simular = (ESTADOS_COMPROBACION as readonly string[]).includes(estado ?? '') ? (estado as EstadoComprobacion) : undefined;
  const [codigo, setCodigo] = useState(() => (codigoInicial ? formatearCodigo(codigoInicial) : ''));
  const [forma, setForma] = useState<Forma>(pdfInicial ? 'pdf' : 'codigo');
  const [errorFormato, setErrorFormato] = useState(false);
  const [resultado, setResultado] = useState<Resultado>(() =>
    demo === 'cargando' ? { tipo: 'cargando' } : demo === 'error' ? { tipo: 'error' } : { tipo: 'nada' },
  );
  const [archivo, setArchivo] = useState<{ nombre: string; tamano?: number } | null>(null);
  const [escaner, setEscaner] = useState(false);
  const ultimo = useRef<{ leer: Leer; bajar?: boolean } | null>(null);
  const { mostrar, aviso } = useAvisoBreve();

  /** Corre una consulta con el límite de 10 por minuto, el estado «cargando» y el foco en el resultado. */
  const consultar = useCallback(async (leer: Leer, bajar?: boolean) => {
    const ahora = Date.now();
    consultas.current = consultas.current.filter((t) => ahora - t < 60_000);
    if (consultas.current.length >= LIMITE_CONSULTAS) {
      setResultado({ tipo: 'muchas' });
      return;
    }
    consultas.current.push(ahora);
    ultimo.current = { leer, bajar };
    setErrorFormato(false);
    setResultado({ tipo: 'cargando' });
    try {
      const r = await leer();
      setResultado({ tipo: 'listo', ...r, consultado: new Date() });
      window.setTimeout(() => {
        const titulo = zona.current?.querySelector<HTMLElement>('.cw-s-resultado__titulo, h2');
        if (bajar) zona.current?.scrollIntoView?.({ block: 'start' });
        titulo?.focus?.({ preventScroll: !bajar });
      }, 0);
    } catch {
      setResultado({ tipo: 'error' });
    }
  }, []);

  /** Con el código: C15 y, si el repositorio no trae el sello y se revisa una mesa, la comprobación forzada. */
  const porCodigo = useCallback(
    (valor: string, bajar?: boolean) =>
      consultar(async () => {
        const v = await repo.verificarBoleto(valor);
        if (simular && v.valido && v.boleto.estado !== 'anulado') {
          const s = await repo.comprobarSello(valor, { simular });
          if (s.encontrado) return { v, s };
        }
        return { v };
      }, bajar),
    [consultar, repo, simular],
  );

  /** Con el QR (o el enlace del sello): código y huella. Si el sello no conoce el boleto, queda la verificación de C15. */
  const porQr = useCallback(
    (valor: string, huella: string | undefined, bajar?: boolean) =>
      consultar(async () => {
        if (!huella) return { v: await repo.verificarBoleto(valor) };
        const s = await repo.comprobarSello(valor, { huella, ...(simular ? { simular } : {}) });
        if (!s.encontrado && s.motivo === 'no_existe') return { v: await repo.verificarBoleto(valor) };
        return { s };
      }, bajar),
    [consultar, repo, simular],
  );

  /** Con el PDF: se lee y no se guarda. */
  const porPdf = useCallback(
    (a: File | string) => {
      setArchivo(typeof a === 'string' ? { nombre: a } : { nombre: a.name, tamano: a.size });
      return consultar(async () => ({ s: await repo.verificarBoletoPdf(a, simular ? { simular } : undefined) }), !ancho);
    },
    [consultar, repo, simular, ancho],
  );

  // Llegó por el QR o el enlace (?codigo=, ?huella=) o se revisa un PDF (?pdf=): comprueba sin pulsar nada.
  const inicial = useRef({ codigoInicial, huellaInicial, pdfInicial });
  useEffect(() => {
    const { codigoInicial: c, huellaInicial: h, pdfInicial: p } = inicial.current;
    if (demo === 'cargando' || demo === 'error') return;
    if (p) {
      void porPdf(p);
      return;
    }
    if (c && sinPrefijo(formatearCodigo(c)).length >= MINIMO) void porQr(formatearCodigo(c), h ?? undefined, true);
  }, [porQr, porPdf, demo]);

  const enviar = () => {
    if (sinPrefijo(codigo).length < MINIMO) {
      setErrorFormato(true);
      entrada.current?.focus();
      return;
    }
    void porCodigo(codigo);
  };

  const otro = () => {
    setCodigo('');
    setArchivo(null);
    setResultado({ tipo: 'nada' });
    setErrorFormato(false);
    setForma('codigo');
    window.setTimeout(() => {
      entrada.current?.focus();
      entrada.current?.scrollIntoView?.({ block: 'center' });
    }, 0);
  };

  const cargando = resultado.tipo === 'cargando';
  const conResultado = resultado.tipo === 'listo' || resultado.tipo === 'error' || resultado.tipo === 'muchas';
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const noCoincide = resultado.tipo === 'listo' && resultado.s?.encontrado === true && resultado.s.resultado === 'no_coincide';

  const panel = (f: Forma) =>
    ancho
      ? { role: 'tabpanel' as const, id: `${id}-panel-${f}`, 'aria-labelledby': `${id}-tab-${f}`, hidden: forma !== f }
      : { role: 'group' as const, 'aria-labelledby': `${id}-rotulo-${f}` };

  const moverTab = (e: React.KeyboardEvent, i: number) => {
    const destino = e.key === 'ArrowRight' ? (i + 1) % FORMAS.length : e.key === 'ArrowLeft' ? (i + FORMAS.length - 1) % FORMAS.length : e.key === 'Home' ? 0 : e.key === 'End' ? FORMAS.length - 1 : -1;
    if (destino < 0) return;
    e.preventDefault();
    const f = FORMAS[destino];
    if (!f) return;
    setForma(f.id);
    document.getElementById(`${id}-tab-${f.id}`)?.focus();
  };

  const estadoArchivo =
    resultado.tipo === 'cargando'
      ? 'comprobando…'
      : resultado.tipo === 'listo' && resultado.s
        ? resultado.s.encontrado
          ? resultado.s.resultado === 'no_coincide'
            ? 'no coincide'
            : 'comprobado'
          : 'no se pudo comprobar'
        : '';
  const tamanoArchivo = archivo?.tamano ?? (resultado.tipo === 'listo' && resultado.s?.encontrado ? resultado.s.archivo?.tamanoBytes : undefined);

  return (
    <div className={`cw-s-verificador${conResultado ? ' is-con-resultado' : ''}`}>
      <div className="cw-s-verificador__formas">
        <div className="cw-s-verificador__titulo">
          <h1 className="cl-h1">Comprueba un boleto</h1>
          <p className="cl-cuerpo cl-texto-2 cw-s-angosto">Mira si un boleto es real, a nombre de quién está y si su sello público coincide. No necesitas cuenta.</p>
          <p className="cl-cuerpo cl-texto-2 cw-s-ancho">Con el código, el QR o el PDF. Sin cuenta.</p>
        </div>

        {ancho && (
          <div className="cl-segmentado cw-s-segmentado" role="tablist" aria-label="Forma de comprobar">
            {FORMAS.map((f, i) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                id={`${id}-tab-${f.id}`}
                aria-selected={forma === f.id}
                aria-controls={`${id}-panel-${f.id}`}
                tabIndex={forma === f.id ? 0 : -1}
                onClick={() => setForma(f.id)}
                onKeyDown={(e) => moverTab(e, i)}
              >
                {f.texto}
              </button>
            ))}
          </div>
        )}

        <form
          className="cl-pila cl-pila--4 cw-s-forma"
          noValidate
          {...panel('codigo')}
          onSubmit={(e) => {
            e.preventDefault();
            enviar();
          }}
        >
          {!ancho && (
            <span className="cl-rotulo" id={`${id}-rotulo-codigo`}>
              1 · Escribe el código
            </span>
          )}
          <div className={`cl-campo${errorFormato ? ' is-error' : ''}`}>
            <label className="cl-campo__etiqueta" htmlFor={id}>
              Código del boleto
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
            {errorFormato && (
              <p className="cl-campo__error" id={idError}>
                Escribe el código completo: CLV-0000-XXXX.
              </p>
            )}
            <p className="cl-campo__ayuda" id={idAyuda}>
              Está en el talón, debajo del QR.
            </p>
          </div>
          <button
            className={`cl-btn cl-btn--bloque${cargando ? ' cw-f2-btn-cargando' : ''}`}
            type="submit"
            disabled={cargando || sinPrefijo(codigo).length < MINIMO}
            aria-busy={cargando || undefined}
          >
            {cargando && forma === 'codigo' ? (
              <>
                <span className="cw-f2-indicador" aria-hidden="true" />
                Comprobando…
              </>
            ) : (
              'Comprobar'
            )}
          </button>
        </form>

        <div className="cl-pila cl-pila--4 cw-s-forma" {...panel('qr')}>
          {!ancho && (
            <span className="cl-rotulo" id={`${id}-rotulo-qr`}>
              2 · Escanea el QR
            </span>
          )}
          <button className="cl-btn cl-btn--secundario cl-btn--bloque" type="button" onClick={() => setEscaner(true)}>
            <Icono nombre="escanear" />
            Abrir la cámara
          </button>
        </div>

        <div className="cl-pila cl-pila--4 cw-s-forma" {...panel('pdf')}>
          {!ancho && (
            <span className="cl-rotulo" id={`${id}-rotulo-pdf`}>
              3 · Sube el boleto en PDF
            </span>
          )}
          <ZonaPdf alElegir={(a) => void porPdf(a)} deshabilitada={cargando} />
          {archivo && <FilaArchivo nombre={archivo.nombre} tamano={tamanoArchivo} estado={estadoArchivo} />}
        </div>

        <p className="cl-pie cl-texto-2 cw-s-angosto">Las tres formas muestran lo mismo: los datos del boleto, su huella y dónde quedó sellado.</p>
      </div>

      <div ref={zona} className="cw-s-verificador__resultado">
        {resultado.tipo === 'nada' && ancho && (
          <div className="s-caja s-caja--gris cw-s-vacio">
            <Icono nombre="verificado" tam={32} />
            <p className="cl-cuerpo">Las tres formas muestran lo mismo: los datos del boleto, su huella y dónde quedó sellado.</p>
          </div>
        )}
        <ZonaResultado resultado={resultado} repo={repo} alOtro={otro} alAviso={mostrar} alReintentar={() => {
            const u = ultimo.current;
            if (u) void consultar(u.leer, u.bajar);
          }} />
        {resultado.tipo !== 'nada' && resultado.tipo !== 'cargando' && !noCoincide && (
          <div className="cw-f2-otro">
            <button className="cl-btn cl-btn--texto" type="button" onClick={otro}>
              Comprobar otro boleto
            </button>
          </div>
        )}
      </div>
      <p className="cw-f2-ayuda cw-f2-solo-clover cw-s-verificador__pie">Los boletos de Clover solo se venden en Clover y siempre llevan este código.</p>

      <VisorCamara
        abierto={escaner}
        modo="qr"
        alCerrar={() => setEscaner(false)}
        textoSalida="Escribir el código"
        alSalida={() => {
          setEscaner(false);
          setForma('codigo');
          window.setTimeout(() => entrada.current?.focus(), 0);
        }}
        alLeerQr={(texto) => {
          const qr = leerQrBoleto(texto);
          const c = qr?.codigo ?? codigoDeQr(texto);
          if (!c) return 'Este QR no es de un boleto de Clover.';
          setEscaner(false);
          setCodigo(c);
          void porQr(c, qr?.huella, true);
          return null;
        }}
      />
      {aviso}
    </div>
  );
}

function ZonaResultado({
  resultado,
  repo,
  alOtro,
  alAviso,
  alReintentar,
}: {
  resultado: Resultado;
  repo: RepositorioCompradores;
  alOtro: () => void;
  alAviso: (texto: string) => void;
  alReintentar: () => void;
}) {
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
  const { v, s, consultado } = resultado;
  // TC2: con el sello (por QR, PDF, en revisión o porque el verificador lo trae).
  const sello = s?.encontrado ? s : v?.valido && v.boleto.estado !== 'anulado' && v.sello ? { encontrado: true as const, ...v.sello } : null;
  if (sello) {
    return <ResultadoSello c={sello} repo={repo} alOtro={alOtro} alAviso={alAviso} historial={v?.valido ? <Historial v={v} /> : undefined} />;
  }
  if (s && !s.encontrado) return <SinSello mensaje={s.mensaje} motivo={s.motivo} />;
  if (!v) return null;
  return <ResultadoC15 v={v} consultado={consultado} />;
}

/** El QR, el código o el PDF no llevaron a un boleto con sello (TC2: `encontrado: false`). */
function SinSello({ mensaje, motivo }: { mensaje: string; motivo: string }) {
  return (
    <section className="cw-f2-resultado" aria-live="polite" aria-label="Resultado de la verificación">
      <div className="cw-f2-resultado__cabeza">
        <span className="cl-icono-caja">
          <Icono nombre="alerta" />
        </span>
        <h2 className="cl-h3" tabIndex={-1}>
          {motivo === 'no_es_boleto' || motivo === 'muy_grande' ? 'No pudimos leer este archivo' : 'No encontramos ese boleto'}
        </h2>
      </div>
      <p className="cl-cuerpo">{mensaje}</p>
      <Aviso>
        <p>Si alguien te vendió un boleto por fuera de la app de Clover, no es válido.</p>
      </Aviso>
    </section>
  );
}

/** Resultado de C15 sin sello (la API todavía no lo publica): válido, anulado o no encontrado. */
function ResultadoC15({ v, consultado }: { v: VerificacionBoleto; consultado: Date }) {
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

  const { boleto, rifador } = v;
  const rifa = v.rifa;
  const estadoRifa = rifa.estado;
  const anulado = boleto.estado === 'anulado';
  // Estado del número con el vocabulario de la norma (A-10), si la fuente lo trae.
  const estadoNumero = estadoDeNorma(boleto.estadoColjuegos);

  const historialVista = <Historial v={v} />;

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
          {estadoNumero && (
            <div>
              <dt>Estado del número</dt>
              <dd>{TEXTO_ESTADO_NUMERO[estadoNumero]}</dd>
            </div>
          )}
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
        <HuellaBoleto hash={v.hash} coincide={v.hashCoincide} />
        <div>
          <SelloCompacto garantias={v.rifa.garantias} />
        </div>
      </section>
      {historialVista}
    </>
  );
}

/** «Historial de la rifa» de C15 (también bajo el resultado con sello). */
function Historial({ v }: { v: Extract<VerificacionBoleto, { valido: true }> }) {
  const { historial } = v;
  const rifa = v.rifa;
  const sorteada = rifa.estado === 'sorteada';
  const total = rifa.cantidadBoletos;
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
  return historialVista;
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
