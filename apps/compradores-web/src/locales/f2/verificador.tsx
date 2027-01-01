'use client';

/**
 * C15 · Verificador público, sin cuenta, de boletos y de respaldos de entrega (RC-…): a la izquierda se consulta (código, QR o PDF) y a la derecha aparece la
 * respuesta (`locales/sorteo/comprobacion`). Estilos en `src/estilos/verificador.css`.
 * Recibe el repositorio por props para poder probarlo sin el proveedor.
 */
import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Campo, Entrada, Etiqueta, InsigniaVerificado, Segmentado } from '@clover/ui-web';
import { ErrorDatos, leerQrBoleto, type RepositorioCompradores, type RespaldoPublico, type Rifa, type VerificacionBoleto, type VerificacionSello } from '@clover/datos-compradores';
import { BoletoAnulado, BoletoReal, NoCoincide, Respuesta, tamanoArchivo, type VerificacionValida } from '@/locales/sorteo/comprobacion';
import { RespaldoReal, esCodigoRespaldo, respaldoDeQr } from '@/locales/compra2026/respaldo';
import { Encabezado, Esqueleto, Tarjeta } from '@/locales/kit';
import { VisorCamara } from './camara';
import { ZonaCarga } from './carga';
import { Cuadro, useAviso } from './comunes';
import { useMedia } from './piezas';

const MINIMO = 13;
const LIMITE_CONSULTAS = 10;

/** Prefijo de los boletos de prueba emitidos antes del 25/12/2026. Ya no se pone; se acepta si alguien lo escribe. */
const PREFIJO_ENSAYO = 'ENSAYO-';

/** El código sin el prefijo de ensayo, para medir si está completo. */
function sinPrefijo(codigo: string): string {
  return codigo.startsWith(PREFIJO_ENSAYO) ? codigo.slice(PREFIJO_ENSAYO.length) : codigo;
}

/**
 * Mayúsculas, sin espacios y con guiones automáticos (CLV-0427-7KQ2) mientras no se escriban a mano.
 * Si alguien escribe el prefijo viejo «ENSAYO-», lo conserva y formatea lo que sigue.
 */
export function formatearCodigo(valor: string): string {
  const v = valor.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (v.startsWith('ENSAYO')) {
    const resto = v.slice('ENSAYO'.length).replace(/^-+/, '');
    return resto ? `${PREFIJO_ENSAYO}${formatearCodigo(resto)}` : v.slice(0, PREFIJO_ENSAYO.length);
  }
  // Un respaldo de entrega: RC-00142.
  if (/^RC\d/.test(v)) return `RC-${v.slice(2, 10)}`;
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

/** Un respaldo que se consultó: `r` es null si ese código no es de Clover. */
type ConsultaRespaldo = { codigo: string; r: RespaldoPublico | null; rifa?: Rifa | undefined };
type Consulta = { v?: VerificacionBoleto | undefined; s?: VerificacionSello | undefined; rc?: ConsultaRespaldo | undefined };
type Resultado =
  | { tipo: 'nada' }
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | { tipo: 'muchas' }
  | ({ tipo: 'listo'; consultado: Date } & Consulta);

/** ¿Ya se puede consultar? Un respaldo se puede escribir corto: RC-142. */
const completo = (codigo: string) => esCodigoRespaldo(codigo) || sinPrefijo(codigo).length >= MINIMO;

async function leerRespaldo(repo: RepositorioCompradores, valor: string): Promise<ConsultaRespaldo> {
  try {
    const r = await repo.respaldo(valor);
    // La rifa es solo para la foto: sin ella la respuesta sirve igual.
    return { codigo: r.codigo, r, rifa: await repo.rifa(r.rifa.id).then((f) => f.rifa, () => undefined) };
  } catch (e) {
    if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return { codigo: valor, r: null };
    throw e;
  }
}

type Forma = 'codigo' | 'qr' | 'pdf';
const FORMAS: { clave: Forma; etiqueta: string }[] = [
  { clave: 'codigo', etiqueta: 'Código' },
  { clave: 'qr', etiqueta: 'QR' },
  { clave: 'pdf', etiqueta: 'PDF' },
];

/** Para revisar pantallas (`?estado=`): la respuesta que se fuerza en el repositorio de ejemplo. */
const ESTADOS_COMPROBACION = ['coincide', 'no_coincide', 'sellando'] as const;
type EstadoComprobacion = (typeof ESTADOS_COMPROBACION)[number];

export interface PropsVerificador {
  repo: RepositorioCompradores;
  /** Desde el QR o el enlace: el campo llega lleno y se verifica solo. */
  codigoInicial?: string | null;
  /** Desde «Comprobar el sello» o el QR: la huella que trae (`?huella=`). */
  huellaInicial?: string | null;
  /** Para revisar: comprueba un PDF de ejemplo por su nombre (`?pdf=boleto-0427.pdf`). */
  pdfInicial?: string | null;
  /** Para revisar: `?estado=coincide|no_coincide|sellando`. */
  estado?: string | null;
  /** Para revisar: `?demo=cargando|error|limite`. */
  demo?: string | null;
}

/** Lo que maneja el verificador: lo comparten el escritorio y la pantalla de celular (`verificador-celular`). */
export type ControlVerificador = ReturnType<typeof useVerificador>;

export function useVerificador({ repo, codigoInicial, huellaInicial, pdfInicial, estado, demo }: PropsVerificador) {
  const entrada = useRef<HTMLInputElement>(null);
  const zona = useRef<HTMLDivElement>(null);
  const consultas = useRef<number[]>([]);
  const ultima = useRef<{ leer: () => Promise<Consulta>; bajar: boolean } | null>(null);
  const espera = useRef<number | undefined>(undefined);
  const enPagina = useMedia('(min-width: 768px)');
  const simular = (ESTADOS_COMPROBACION as readonly string[]).includes(estado ?? '') ? (estado as EstadoComprobacion) : undefined;
  const [codigo, setCodigo] = useState(() => (codigoInicial ? formatearCodigo(codigoInicial) : ''));
  const [forma, setForma] = useState<Forma>(pdfInicial ? 'pdf' : 'codigo');
  const [errorFormato, setErrorFormato] = useState(false);
  const [resultado, setResultado] = useState<Resultado>(() =>
    demo === 'cargando' ? { tipo: 'cargando' } : demo === 'error' ? { tipo: 'error' } : demo === 'limite' ? { tipo: 'muchas' } : { tipo: 'nada' },
  );
  const [archivo, setArchivo] = useState<{ nombre: string; tamano?: number } | null>(null);
  const { mostrar, aviso } = useAviso();

  useEffect(() => () => window.clearTimeout(espera.current), []);

  /** Hace la consulta con el límite de 10 por minuto y lleva el foco a la respuesta. */
  const consultar = useCallback(async (leer: () => Promise<Consulta>, bajar = false) => {
    const ahora = Date.now();
    consultas.current = consultas.current.filter((t) => ahora - t < 60_000);
    window.clearTimeout(espera.current);
    const primera = consultas.current[0];
    if (primera !== undefined && consultas.current.length >= LIMITE_CONSULTAS) {
      setResultado({ tipo: 'muchas' });
      espera.current = window.setTimeout(() => setResultado((r) => (r.tipo === 'muchas' ? { tipo: 'nada' } : r)), primera + 60_000 - ahora);
      return;
    }
    consultas.current.push(ahora);
    ultima.current = { leer, bajar };
    setErrorFormato(false);
    setResultado({ tipo: 'cargando' });
    let nuevo: Resultado;
    try {
      nuevo = { tipo: 'listo', ...(await leer()), consultado: new Date() };
    } catch {
      nuevo = { tipo: 'error' };
    }
    setResultado(nuevo);
    window.setTimeout(() => {
      if (bajar) zona.current?.scrollIntoView?.({ block: 'start' });
      zona.current?.querySelector<HTMLElement>('h2')?.focus?.({ preventScroll: true });
    }, 0);
  }, []);

  const porCodigo = useCallback(
    (valor: string, bajar = false) =>
      consultar(async () => {
        if (esCodigoRespaldo(valor)) return { rc: await leerRespaldo(repo, valor) };
        const v = await repo.verificarBoleto(valor);
        if (simular && v.valido && v.boleto.estado !== 'anulado') return { v, s: await repo.comprobarSello(valor, { simular }) };
        return { v };
      }, bajar),
    [consultar, repo, simular],
  );

  /** Con el código y la huella que trae el QR. Si no hay sello, queda la verificación del código. */
  const porQr = useCallback(
    (valor: string, huella: string | undefined, bajar = false) =>
      consultar(async () => {
        if (!huella) return { v: await repo.verificarBoleto(valor) };
        const [s, v] = await Promise.all([repo.comprobarSello(valor, { huella, ...(simular ? { simular } : {}) }), repo.verificarBoleto(valor).catch(() => undefined)]);
        return !s.encontrado && v ? { v } : { s, v };
      }, bajar),
    [consultar, repo, simular],
  );

  /** El PDF se lee y no se guarda. */
  const porPdf = useCallback(
    (a: File | string) => {
      setArchivo(typeof a === 'string' ? { nombre: a } : { nombre: a.name, tamano: a.size });
      return consultar(async () => {
        const s = await repo.verificarBoletoPdf(a, simular ? { simular } : undefined);
        // Los datos de la rifa (nivel de garantías y estado) salen del código del boleto.
        return { s, v: s.encontrado ? await repo.verificarBoleto(s.codigo).catch(() => undefined) : undefined };
      }, true);
    },
    [consultar, repo, simular],
  );

  // Llegó por el QR o un enlace: verifica sin pulsar nada.
  const inicial = useRef({ codigoInicial, huellaInicial, pdfInicial });
  useEffect(() => {
    const { codigoInicial: c, huellaInicial: h, pdfInicial: p } = inicial.current;
    if (demo) return;
    if (p) void porPdf(p);
    else if (c && completo(formatearCodigo(c))) void (h ? porQr(formatearCodigo(c), h) : porCodigo(formatearCodigo(c)));
  }, [porCodigo, porQr, porPdf, demo]);

  const incompleto = !completo(codigo);
  const deRespaldo = esCodigoRespaldo(codigo) || /^RC-?$/.test(codigo);
  const cargando = resultado.tipo === 'cargando';
  const s = resultado.tipo === 'listo' ? resultado.s : undefined;
  const v = resultado.tipo === 'listo' ? resultado.v : undefined;
  const rc = resultado.tipo === 'listo' ? resultado.rc : undefined;
  const hayBoleto = (s?.encontrado ?? false) || (v?.valido ?? false) || Boolean(rc?.r);

  const cambiarForma = (f: Forma) => {
    if (f === forma) return;
    setForma(f);
    setArchivo(null);
    setErrorFormato(false);
    setResultado({ tipo: 'nada' });
  };
  const escribir = () => {
    cambiarForma('codigo');
    window.setTimeout(() => entrada.current?.focus(), 0);
  };
  const otro = () => {
    setCodigo('');
    setArchivo(null);
    setErrorFormato(false);
    setResultado({ tipo: 'nada' });
    setForma('codigo');
    window.setTimeout(() => {
      entrada.current?.focus({ preventScroll: true });
      window.scrollTo?.({ top: 0 });
    }, 0);
  };
  const cambiarCodigo = (t: string) => {
    setCodigo(formatearCodigo(t));
    setErrorFormato(false);
    if (resultado.tipo === 'listo' || resultado.tipo === 'error') setResultado({ tipo: 'nada' });
  };
  const reintentar = () => {
    const u = ultima.current;
    if (u) void consultar(u.leer, u.bajar);
    else enviar();
  };
  const quitarArchivo = () => {
    setArchivo(null);
    setResultado({ tipo: 'nada' });
  };
  /** El boleto de verdad, cuando el PDF o el QR decían otra cosa. */
  const verReal = (c: string) => {
    setForma('codigo');
    setArchivo(null);
    setCodigo(c);
    void porCodigo(c, true);
  };
  /** Lo que leyó la cámara. Devuelve falso si ese QR no es de Clover. */
  const leerQr = (texto: string): boolean => {
    const qr = leerQrBoleto(texto);
    const c = qr?.codigo ?? codigoDeQr(texto) ?? respaldoDeQr(texto);
    if (!c) return false;
    setForma('codigo');
    setCodigo(c);
    void (esCodigoRespaldo(c) ? porCodigo(c, true) : porQr(c, qr?.huella, true));
    return true;
  };
  const enviar = () => {
    if (hayBoleto) return otro();
    if (incompleto) {
      setErrorFormato(true);
      entrada.current?.focus();
      return;
    }
    void porCodigo(codigo, !enPagina);
  };

  return { repo, entrada, zona, codigo, cambiarCodigo, forma, cambiarForma, errorFormato, setErrorFormato, resultado, archivo, quitarArchivo, mostrar, aviso, incompleto, deRespaldo, cargando, s, v, rc, hayBoleto, escribir, otro, enviar, reintentar, porPdf, verReal, leerQr, enPagina };
}

export function Verificador(props: PropsVerificador) {
  return <VistaVerificador control={useVerificador(props)} />;
}

/** El verificador en computador y tableta. */
export function VistaVerificador({ control: c }: { control: ControlVerificador }) {
  const { repo, entrada, zona, codigo, forma, cambiarForma, errorFormato, setErrorFormato, resultado, archivo, mostrar, aviso, incompleto, deRespaldo, cargando, s, v, rc, hayBoleto, escribir, otro, enviar, porPdf, enPagina } = c;
  const id = useId();
  const idPanel = `${id}-panel`;
  const etiquetaArchivo = s ? (!s.encontrado ? 'No se pudo leer' : s.resultado === 'no_coincide' ? 'No coincide' : 'Coincide') : null;
  const peso = archivo?.tamano ?? (s?.encontrado ? s.archivo?.tamanoBytes : undefined);

  return (
    <div className={`cw-verificador${hayBoleto ? ' is-con-boleto' : ''}`}>
      {deRespaldo ? (
        <Encabezado titulo="¿Es real este respaldo?" apoyo="Mira qué rifa cubre, hasta cuánto y si sigue activo. No necesitas cuenta." />
      ) : (
        <Encabezado titulo="¿Es real este boleto?" apoyo="Mira a nombre de quién está y si su sello público coincide. No necesitas cuenta." />
      )}

      <div className="cw-verificador__consulta">
        <Tarjeta>
          <Segmentado opciones={FORMAS} activa={forma} alCambiar={cambiarForma} etiqueta="Forma de comprobarlo" idPanel={() => idPanel} />
          <div id={idPanel} role="tabpanel" aria-label={FORMAS.find((f) => f.clave === forma)?.etiqueta}>
            {forma === 'codigo' && (
              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  enviar();
                }}
              >
                <Campo etiqueta="Código de verificación" ayuda={deRespaldo ? 'Está en el documento, al lado del QR.' : 'Está en el talón, debajo del QR.'} {...(errorFormato ? { error: `Escribe el código completo: ${deRespaldo ? 'RC-00000' : 'CLV-0000-XXXX'}.` } : {})}>
                  <Entrada
                    ref={entrada}
                    placeholder="CLV-0000-XXXX"
                    autoComplete="off"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    valor={codigo}
                    alCambiar={c.cambiarCodigo}
                    onBlur={() => setErrorFormato(codigo.length > 0 && incompleto)}
                  />
                </Campo>
                <button className="cl-btn cl-btn--bloque" type="submit" disabled={cargando || codigo.length === 0 || resultado.tipo === 'muchas'} aria-busy={cargando || undefined}>
                  {cargando ? 'Verificando…' : hayBoleto ? 'Verificar otro' : 'Verificar'}
                </button>
              </form>
            )}
            {forma === 'qr' && (
              <>
                <p>Pon el QR del boleto frente a la cámara. Lo lee solo.</p>
                <button className="cl-btn cl-btn--secundario cl-btn--bloque" type="button" onClick={escribir}>
                  Escribir el código
                </button>
              </>
            )}
            {forma === 'pdf' &&
              (archivo ? (
                <>
                  <div className="cw-verificador__archivo">
                    <Cuadro icono="documento" />
                    <div>
                      <b>{archivo.nombre}</b>
                      <span>{[tamanoArchivo(peso), cargando ? 'Revisando…' : ''].filter(Boolean).join(' · ')}</span>
                    </div>
                    {etiquetaArchivo && <Etiqueta tono={etiquetaArchivo === 'Coincide' ? 'exito' : 'activa'}>{etiquetaArchivo}</Etiqueta>}
                  </div>
                  <button className="cl-btn cl-btn--secundario cl-btn--bloque" type="button" disabled={cargando} onClick={c.quitarArchivo}>
                    Elegir otro PDF
                  </button>
                </>
              ) : (
                <ZonaCarga
                  icono="documento"
                  titulo="Arrastra aquí el PDF del boleto"
                  ayuda="Lo revisamos y no lo guardamos."
                  boton="Elegir el PDF"
                  acepta="application/pdf,.pdf"
                  alElegir={(a) => a[0] && void porPdf(a[0])}
                />
              ))}
          </div>
        </Tarjeta>
        <p>{forma === 'pdf' && archivo ? 'Lo revisamos y no lo guardamos.' : 'Los boletos de Clover solo se venden en Clover y siempre tienen código.'}</p>
      </div>

      <div ref={zona} className="cw-verificador__respuesta" aria-live="polite">
        {forma === 'qr' ? (
          <VisorCamara
            abierto
            modo="qr"
            integrada={enPagina}
            alCerrar={() => cambiarForma('codigo')}
            textoSalida="Escribir el código"
            alSalida={escribir}
            alLeerQr={(texto) => (c.leerQr(texto) ? null : 'Este QR no es de un boleto de Clover')}
          />
        ) : resultado.tipo === 'nada' ? (
          <div className="cw-verificador__inicio cl-bloque--pino">
            <InsigniaVerificado tamano={40} decorativo />
            <h2>Tres formas de comprobarlo</h2>
            <p>Con el código, el QR o el PDF ves lo mismo: los datos del boleto, su huella y dónde quedó sellado.</p>
          </div>
        ) : resultado.tipo === 'cargando' ? (
          <Tarjeta className="cw-verificador__cargando">
            <p className="cl-oculto" role="status">
              Verificando…
            </p>
            <Esqueleto ancho="40%" alto={32} />
            <Esqueleto ancho="60%" alto={16} />
            {Array.from({ length: 7 }, (_, i) => (
              <Esqueleto key={i} alto={18} />
            ))}
          </Tarjeta>
        ) : resultado.tipo === 'muchas' ? (
          <Respuesta tono="ambar" icono="reloj" titulo="Espera 1 minuto" texto="Hiciste muchas consultas seguidas">
            <p>Puedes hacer hasta 10 consultas por minuto. En un momento vuelves a verificar.</p>
          </Respuesta>
        ) : resultado.tipo === 'error' ? (
          <Respuesta tono="ambar" icono="alerta" titulo="No pudimos verificarlo" texto="Puede ser la conexión">
            <p>Revisa tu internet e intenta de nuevo. No quiere decir que {deRespaldo ? 'el respaldo' : 'el boleto'} sea falso.</p>
            <div className="cw-respuesta__acciones">
              <button type="button" className="cl-btn" onClick={c.reintentar}>
                Intentar de nuevo
              </button>
            </div>
          </Respuesta>
        ) : rc?.r ? (
          <RespaldoReal r={rc.r} rifa={rc.rifa} consultado={resultado.consultado} />
        ) : rc ? (
          <Respuesta tono="ambar" icono="alerta" titulo="Ese respaldo no existe" texto={`${rc.codigo} no es de Clover`}>
            <p>Si alguien te lo mostró para venderte un boleto, no le pagues. Los boletos se compran solo en Clover.</p>
            <div className="cw-respuesta__acciones">
              <Link className="cl-btn" href="/perfil/cuenta/reclamo?tipo=venta">
                Reportarlo
              </Link>
              <button type="button" className="cl-btn cl-btn--secundario" onClick={otro}>
                Escribirlo de nuevo
              </button>
            </div>
          </Respuesta>
        ) : (
          <Contenido v={v} s={s} consultado={resultado.consultado} codigo={codigo} repo={repo} alAviso={mostrar} alEscribir={escribir} alVerReal={c.verReal} />
        )}
        {hayBoleto && (
          <button className="cl-btn cl-btn--bloque cw-verificador__otro" type="button" onClick={otro}>
            Verificar otro
          </button>
        )}
      </div>
      {aviso}
    </div>
  );
}

function Contenido({
  v,
  s,
  consultado,
  codigo,
  repo,
  alAviso,
  alEscribir,
  alVerReal,
}: Consulta & {
  consultado: Date;
  codigo: string;
  repo: RepositorioCompradores;
  alAviso: ReturnType<typeof useAviso>['mostrar'];
  alEscribir: () => void;
  alVerReal: (codigo: string) => void;
}) {
  const valida: VerificacionValida | undefined = v?.valido ? v : undefined;
  if (valida?.boleto.estado === 'anulado') return <BoletoAnulado v={valida} />;
  if (s?.encontrado && s.resultado === 'no_coincide') return <NoCoincide c={s} repo={repo} alVerReal={() => alVerReal(s.codigo)} />;
  if (s?.encontrado || valida)
    return <BoletoReal codigo={s?.encontrado ? s.codigo : (valida?.boleto.codigo ?? codigo)} v={valida} c={s?.encontrado ? s : valida?.sello} consultado={consultado} alAviso={alAviso} />;

  if (s && !s.encontrado) {
    if (s.motivo === 'anulado') return <Respuesta tono="negro" icono="cerrar" titulo="Está anulado" texto={s.mensaje} />;
    if (s.motivo === 'no_es_boleto' || s.motivo === 'muy_grande')
      return (
        <Respuesta
          tono="ambar"
          icono="documento"
          titulo={s.motivo === 'muy_grande' ? 'Ese archivo pesa demasiado' : 'No pudimos leer este archivo'}
          texto={s.motivo === 'muy_grande' ? s.mensaje : 'Puede estar dañado o no ser un boleto'}
        >
          <p>Usa el PDF original que te enviamos al correo, sin fotos ni recortes. También puedes escribir el código del talón.</p>
          <div className="cw-respuesta__acciones">
            <button type="button" className="cl-btn" onClick={alEscribir}>
              Escribir el código
            </button>
          </div>
        </Respuesta>
      );
  }
  return (
    <Respuesta tono="ambar" icono="alerta" titulo="No encontramos ese código" texto="Compáralo con el talón del boleto">
      <p>Son CLV, cuatro cifras y cuatro letras o números.</p>
      <p>
        <b>Si alguien te vendió un boleto por fuera de Clover, no es válido.</b>
      </p>
      <div className="cw-respuesta__acciones">
        <Link className="cl-btn" href="/perfil/cuenta/reclamo?tipo=venta">
          Reportar una venta sospechosa
        </Link>
      </div>
    </Respuesta>
  );
}
