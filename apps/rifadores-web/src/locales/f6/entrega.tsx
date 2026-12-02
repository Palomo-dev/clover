'use client';

/**
 * R16 · Entrega del premio (rweb/f6.md, plantilla Estado + Formulario con archivos, invertida).
 * Mesas: R16-1440 (en curso, por registrar), `?estado=pendiente` (por coordinar) y `?estado=validada`.
 * Al registrar: diálogo de confirmación y `registrarEntrega` con los archivos locales del acta
 * (nada se sube: los archivos se quedan en el navegador) → «Esperando validación».
 * Coljuegos 2025: el acta y la declaración jurada van solo en PDF y las fotos como imagen (A-13, `validarArchivo` y
 * `textoArchivosPermitidos` con su propósito); el plazo de entrega sale de `reglas.plazoEntregaDias` y el de la
 * declaración jurada de `reglas.plazoDeclaracionDiasHabiles` (A-19). Sin fecha real del acta no hay cuenta regresiva.
 */
import Link from 'next/link';
import { useId, useRef, useState, type ReactNode } from 'react';
import {
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  LIMITES_ARCHIVO,
  sumarDias,
  tamanoDe,
  textoArchivosPermitidos,
  validarArchivo,
  type Conversacion,
  type Entrega,
  type Liquidacion,
  type PropositoArchivo,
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
import { EtiquetaContorno, FranjaLegal, migasRifa, Paso, primerNombre, rutaConversacion, textoPlazoDeclaracion, TituloConEtiqueta, useRifaId, type EstadoPaso } from './comunes';
import { ENTREGA_ESCENA, RESULTADO_ESCENA } from './datos-locales';

interface DatosEntrega {
  rifa: Rifa;
  resultado: ResultadoSorteo | null;
  entrega: Entrega;
  liquidacion: Liquidacion | null;
  rifador: Rifador;
  reglas: ReglasRifa;
  conversaciones: Conversacion[];
}

type Vista = 'pendiente' | 'curso' | 'esperando' | 'validada';

export function EntregaPremio() {
  const id = useRifaId();
  const variante = useVariante();
  const datos = useDatos<DatosEntrega>(async (r) => {
    const [rifa, resultado, entrega, liquidacion, rifador, reglas, conversaciones] = await Promise.all([
      r.obtenerRifa(id),
      r.obtenerResultado(id),
      r.obtenerEntrega(id),
      r.obtenerLiquidacion(id),
      r.obtenerRifador(),
      r.obtenerReglas(),
      r.listarConversaciones(),
    ]);
    return { rifa, resultado, entrega, liquidacion, rifador, reglas, conversaciones };
  }, [id]);

  if (variante === 'error' || datos.estado === 'error') {
    return (
      <MarcoEscritorio activo="rifas" migas="Mis rifas" titulo="Entrega del premio">
        <ErrorCarga titulo="No pudimos cargar la entrega. Revisa tu conexión." texto="" reintentar={datos.recargar} />
      </MarcoEscritorio>
    );
  }
  if (variante === 'cargando' || datos.estado === 'cargando') {
    return (
      <MarcoEscritorio activo="rifas" migas="Mis rifas" titulo="Entrega del premio">
        <Cargando texto="Cargando la entrega…" />
      </MarcoEscritorio>
    );
  }
  const inicial: Vista = variante === 'pendiente' ? 'pendiente' : variante === 'validada' ? 'validada' : variante === 'esperando' ? 'esperando' : 'curso';
  return <Pantalla d={datos.datos} inicial={inicial} />;
}

const ETIQUETAS: Record<Vista, string> = { pendiente: 'Entrega pendiente', curso: 'Entrega en curso', esperando: 'Esperando validación', validada: 'Premio entregado' };
const PASOS = ['Coordinar', 'Entregar', 'Registrar', 'Validación de Clover'];
const ACTUAL: Record<Vista, number> = { pendiente: 0, curso: 1, esperando: 3, validada: 4 };

function Pantalla({ d, inicial }: { d: DatosEntrega; inicial: Vista }) {
  const [vista, setVista] = useState<Vista>(inicial);
  // Declaración jurada en PDF (A-19): se puede subir con el acta o después, dentro del plazo.
  const [declaracionPdf, setDeclaracionPdf] = useState<Archivo | null>(null);
  const { rifa, resultado, entrega } = d;
  const ganador = resultado?.ganador;
  const nombre = ganador ? primerNombre(resultado?.ganadorEntrega?.nombreCompleto || ganador.nombre) : '';
  const etiqueta = vista === 'validada' ? <span className="cl-etiqueta cl-etiqueta--ganador">{ETIQUETAS[vista]}</span> : <EtiquetaContorno>{ETIQUETAS[vista]}</EtiquetaContorno>;
  const actual = ACTUAL[vista];
  const pasos = (
    <section className="w6-tarjeta" aria-label="Pasos de la entrega">
      <ol className="cl-pasos w6-tiempo w6-tiempo--compacta">
        {PASOS.map((p, i) => {
          const estado: EstadoPaso = i < actual ? 'hecho' : i === actual ? 'actual' : 'pendiente';
          return <Paso key={p} estado={estado} n={i + 1} titulo={p} />;
        })}
      </ol>
    </section>
  );
  const tarjeta = <TarjetaGanador d={d} />;
  return (
    <MarcoEscritorio activo="rifas" migas={migasRifa(rifa)} titulo={<TituloConEtiqueta titulo="Entrega del premio" etiqueta={etiqueta} />} sinContenido>
      <FranjaLegal rifa={rifa} />
      <main className="w6-contenido r6-contenido">
        <div className="w-reticula">
          <div className="w-c7 w-pila-5">
            {vista === 'pendiente' ? <Propuesta d={d} nombre={nombre} /> : null}
            {vista === 'curso' ? <ActaEnCurso d={d} nombre={nombre} declaracionPdf={declaracionPdf} alCambiarDeclaracion={setDeclaracionPdf} alRegistrar={() => setVista('esperando')} /> : null}
            {vista === 'esperando' || vista === 'validada' ? <ActaLectura d={d} nombre={nombre} validada={vista === 'validada'} declaracionPdf={declaracionPdf} alCambiarDeclaracion={setDeclaracionPdf} /> : null}
          </div>
          <div className="w-c5 w-pila-5">
            {pasos}
            {vista === 'validada' ? (
              <>
                <Link className="cl-btn cl-btn--bloque" href={`/rifas/${rifa.id}/liquidacion`}>
                  Ver la liquidación
                </Link>
                {tarjeta}
              </>
            ) : (
              <>
                {tarjeta}
                {vista === 'curso' ? (
                  <button className="cl-btn cl-btn--bloque" type="button" form="r6-acta" onClick={() => document.getElementById('r6-registrar')?.click()}>
                    Registrar la entrega
                  </button>
                ) : null}
              </>
            )}
          </div>
        </div>
      </main>
      <span hidden>{entrega.estado}</span>
    </MarcoEscritorio>
  );
}

function TarjetaGanador({ d }: { d: DatosEntrega }) {
  // Cédula y celular del ganador: marcadores de la escena, solo con la fuente de ejemplo y sin datos de la API.
  const escena = useRepositorio().origen === 'ejemplo';
  const g = d.resultado?.ganador;
  if (!g || !d.resultado) return null;
  const ge = d.resultado.ganadorEntrega;
  const conEscena = escena && !ge;
  const nombreCompleto = ge?.nombreCompleto || g.nombre;
  // Si la API no trae la ciudad, no se inventa.
  const ciudad = g.ciudad || ge?.ciudad || 'Ciudad por confirmar';
  const verificada = ge ? ge.verificacionIdentidad === 'verificada' : Boolean(g.verificado);
  const fechaVerificada = ge?.identidadVerificada || g.verificado;
  const tamano = tamanoDe(d.rifa.boletos, d.reglas.tamanos);
  const ruta = rutaConversacion(d.conversaciones, (c) => c.tipo === 'comprador' && c.titulo === g.alias);
  return (
    <section className="w6-tarjeta" aria-label={verificada ? 'Ganador verificado' : 'Ganador'}>
      <div className="w6-fila">
        <span className="cl-icono-caja">
          <Icono nombre="verificado" />
        </span>
        <span className="cl-etiqueta cl-etiqueta--ganador">
          <Icono nombre="ganador" tamano={16} />
          Ganador
        </span>
      </div>
      <p className="w6-h3" style={{ margin: '12px 0 4px' }}>
        {nombreCompleto}
      </p>
      <div className="w6-datos w6-datos--compacta">
        {conEscena ? (
          <div className="w6-datos__fila">
            <span>Documento</span>
            <span>C.C. terminada en {RESULTADO_ESCENA.cedulaTermina}</span>
          </div>
        ) : null}
        <div className="w6-datos__fila">
          <span>Boleto</span>
          <span>{formatearBoleto(d.resultado.boletoGanador, tamano.cifras)}</span>
        </div>
        <div className="w6-datos__fila">
          <span>Ciudad</span>
          <span className="w6-texto">{ciudad}</span>
        </div>
        {conEscena ? (
          <div className="w6-datos__fila">
            <span>Celular</span>
            <span>{RESULTADO_ESCENA.celularGanador}</span>
          </div>
        ) : null}
        {verificada ? (
          <div className="w6-datos__fila">
            <span>Identidad verificada</span>
            <span>{fechaVerificada ? formatearFecha(fechaVerificada) : 'Sí'}</span>
          </div>
        ) : (
          <div className="w6-datos__fila">
            <span>Identidad</span>
            <span className="w6-texto">{ge?.verificacionTexto || 'Verificando identidad'}</span>
          </div>
        )}
      </div>
      <p className="w6-pie" style={{ margin: '8px 0 16px' }}>
        Usa estos datos solo para la entrega del premio.
      </p>
      <Link className="cl-btn cl-btn--secundario" href={ruta}>
        <Icono nombre="mensajes" tamano={20} />
        Escribirle a {primerNombre(nombreCompleto)}
      </Link>
    </section>
  );
}

// ---------------------------------------------------------------- Estado 1 · por coordinar

const RE_FECHA = /^(\d{2})\/(\d{2})\/(\d{4})$/;

function aIso(texto: string): string | null {
  const m = RE_FECHA.exec(texto.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function Campo({ id, etiqueta, valor, alCambiar, error, ayuda, mono, icono, soloLectura }: { id: string; etiqueta: string; valor: string; alCambiar: (v: string) => void; error?: string; ayuda?: ReactNode; mono?: boolean; icono?: string; soloLectura?: boolean }) {
  const describe = [error ? `${id}-error` : '', ayuda ? `${id}-ayuda` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`cl-campo${error ? ' is-error' : ''}${soloLectura ? ' is-deshabilitado' : ''}`}>
      <label className="cl-campo__etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <span className={`cl-entrada${mono ? ' cl-entrada--mono' : ''}`}>
        <input id={id} value={valor} readOnly={soloLectura} onChange={(e) => alCambiar(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={describe} />
        {icono ? <Icono nombre={icono} tamano={20} /> : null}
      </span>
      {error ? (
        <span className="cl-campo__error" id={`${id}-error`}>
          <Icono nombre="alerta" tamano={16} />
          {error}
        </span>
      ) : null}
      {ayuda ? (
        <span className="cl-campo__ayuda" id={`${id}-ayuda`}>
          {ayuda}
        </span>
      ) : null}
    </div>
  );
}

function Propuesta({ d, nombre }: { d: DatosEntrega; nombre: string }) {
  const { rifa, entrega, rifador, resultado, reglas } = d;
  // Con la API, `verificado` llega vacío mientras la identidad esté pendiente.
  const hoy = resultado?.ganador?.verificado || rifa.fechaSorteo;
  // Plazo del rifador para entregar (A-02: no es el del ganador para reclamar), de `reglas.plazoEntregaDias`.
  const diasEntrega = reglas.plazoEntregaDias;
  const limite = diasEntrega !== undefined ? sumarDias(rifa.fechaSorteo, diasEntrega) : undefined;
  const [f, setF] = useState({
    fecha: entrega.fecha ? formatearFecha(entrega.fecha) : '',
    hora: ENTREGA_ESCENA.hora,
    lugar: entrega.lugar ?? '',
    quien: rifador.representante ? `${rifador.representante.nombre} · Representante legal` : '',
    telefono: ENTREGA_ESCENA.telefono,
  });
  const [errores, setErrores] = useState<Partial<Record<keyof typeof f, string>>>({});
  const [enviada, setEnviada] = useState(false);
  const cambiar = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const enviar = () => {
    const e: typeof errores = {};
    const iso = aIso(f.fecha);
    if (!iso || iso < hoy) e.fecha = 'Elige una fecha a partir de hoy.';
    else if (limite && iso >= limite) e.fecha = `La fecha debe ser antes del ${formatearFecha(limite)}.`;
    if (f.lugar.trim().length < 10 || !f.lugar.includes(',')) e.lugar = 'Escribe la dirección completa, con ciudad.';
    if (!f.quien.trim()) e.quien = 'Escribe quién va a entregar el premio.';
    if (f.telefono.replace(/\D/g, '').length !== 10) e.telefono = 'Escribe un teléfono de 10 cifras.';
    setErrores(e);
    if (Object.keys(e).length === 0) setEnviada(true);
  };

  return (
    <>
      <form
        className="w6-tarjeta w6-form"
        aria-label="Datos de la entrega"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          enviar();
        }}
      >
        <h2 className="w6-h3">Datos de la entrega</h2>
        <p className="w6-form__intro">Propón fecha, hora y lugar. {nombre} los confirma desde su app.</p>
        {enviada ? (
          <div className="cl-aviso" role="status">
            <Icono nombre="reloj" />
            <p>
              Enviaste la propuesta el <span className="w6-mono">{formatearFecha(hoy)}</span>. Esperando que {nombre} la confirme.
            </p>
          </div>
        ) : null}
        <div className="w6-form__fila">
          <Campo
            id="r6-fecha"
            etiqueta="Fecha de la entrega"
            valor={f.fecha}
            alCambiar={cambiar('fecha')}
            error={errores.fecha}
            mono
            icono="fecha"
            soloLectura={enviada}
            ayuda={
              limite && diasEntrega !== undefined ? (
                <>
                  Debe ser antes del <span className="w6-mono">{formatearFecha(limite)}</span>, <span className="w6-mono">{formatearCantidad(diasEntrega)}</span> {diasEntrega === 1 ? 'día' : 'días'} después del sorteo.
                </>
              ) : undefined
            }
          />
          <Campo id="r6-hora" etiqueta="Hora" valor={f.hora} alCambiar={cambiar('hora')} mono icono="reloj" soloLectura={enviada} />
        </div>
        <Campo id="r6-lugar" etiqueta="Lugar" valor={f.lugar} alCambiar={cambiar('lugar')} error={errores.lugar} ayuda="Escribe la dirección completa." soloLectura={enviada} />
        <div className="w6-form__fila w6-form__fila--ancha">
          <Campo id="r6-quien" etiqueta="Quién entrega" valor={f.quien} alCambiar={cambiar('quien')} error={errores.quien} soloLectura={enviada} />
          <Campo id="r6-telefono" etiqueta="Teléfono de contacto para la entrega" valor={f.telefono} alCambiar={cambiar('telefono')} error={errores.telefono} mono soloLectura={enviada} />
        </div>
        {enviada ? (
          <button className="cl-btn cl-btn--secundario" type="button" style={{ alignSelf: 'flex-start', marginTop: 8 }} onClick={() => setEnviada(false)}>
            Cambiar la propuesta
          </button>
        ) : (
          <button className="cl-btn" type="submit" style={{ alignSelf: 'flex-start', marginTop: 8 }}>
            Enviar la propuesta a {nombre}
          </button>
        )}
      </form>
      <section className="w6-plegadas" aria-label="Pasos siguientes del acta">
        {['Acta de entrega', 'Declaración jurada'].map((t) => (
          <div className="w6-plegada" aria-disabled="true" key={t}>
            <Icono nombre="documento" tamano={20} />
            <span>
              <b>{t}</b>
              <small>Disponible cuando acuerden la entrega</small>
            </span>
            <Icono nombre="abajo" tamano={20} />
          </div>
        ))}
      </section>
    </>
  );
}

// ---------------------------------------------------------------- Estado 2 · en curso

interface Archivo {
  nombre: string;
  peso?: string;
  hora: string;
  celular?: boolean;
}

function pesoLegible(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function horaAhora(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Tipos de `LIMITES_ARCHIVO` → valor de `accept`. Solo PDF da `application/pdf,.pdf` (A-13). */
const ACEPTA: Record<string, string> = { PDF: 'application/pdf,.pdf', JPG: 'image/jpeg', PNG: 'image/png', WEBP: 'image/webp' };

function aceptaDe(proposito: PropositoArchivo): string {
  return LIMITES_ARCHIVO[proposito].tipos.map((t) => ACEPTA[t] ?? '').filter(Boolean).join(',');
}

function esSoloPdf(proposito: PropositoArchivo): boolean {
  return LIMITES_ARCHIVO[proposito].tipos.every((t) => t === 'PDF');
}

function CasillaArchivo({ id, titulo, icono, proposito, archivo, fecha, error, alCambiar }: { id: string; titulo: string; icono: string; proposito: PropositoArchivo; archivo: Archivo | null; fecha: string; error?: string; alCambiar: (a: Archivo | null) => void }) {
  const entrada = useRef<HTMLInputElement>(null);
  const pdf = esSoloPdf(proposito);
  // Error de la revisión previa (`validarArchivo`, los mismos mensajes de la API): manda sobre el del formulario.
  const [errorArchivo, setErrorArchivo] = useState('');
  const elegir = (f: File | undefined) => {
    if (!f) return;
    const problema = validarArchivo(proposito, { nombre: f.name, tipo: f.type, tamano: f.size });
    if (problema) {
      setErrorArchivo(problema.mensaje);
      if (entrada.current) entrada.current.value = '';
      return;
    }
    setErrorArchivo('');
    alCambiar({ nombre: f.name, peso: pesoLegible(f.size), hora: horaAhora() });
  };
  const mensaje = errorArchivo || error;
  return (
    <div className="w6-foto">
      <p className="w6-foto__titulo" id={`${id}-titulo`}>
        {titulo}
      </p>
      <p className="w6-pie" id={`${id}-ayuda`}>
        {textoArchivosPermitidos(proposito)}
      </p>
      <input ref={entrada} id={id} type="file" accept={aceptaDe(proposito)} hidden aria-label={titulo} aria-describedby={`${id}-ayuda`} onChange={(e) => elegir(e.target.files?.[0])} />
      {archivo ? (
        <>
          {pdf || !archivo.celular ? (
            <div className="w6-foto__mini w6-foto__pdf" role="img" aria-label={`${titulo}: ${archivo.nombre}`}>
              <Icono nombre={pdf ? 'documento' : icono} tamano={32} className="r6-icono-negro" />
              <b>{archivo.nombre}</b>
              {archivo.peso ? <span className="w6-mono">{archivo.peso}</span> : null}
            </div>
          ) : (
            <div className="w6-foto__mini" role="img" aria-label={titulo}>
              <span className="w6-foto__marca">
                <Icono nombre="celular" tamano={16} />
                Tomada con tu celular
              </span>
              <Icono nombre={icono} tamano={32} />
            </div>
          )}
          <p className="w6-foto__hora">
            {fecha} · {archivo.hora}
          </p>
          <div className="w6-foto__botones">
            <button className="cl-btn cl-btn--texto" type="button" onClick={() => entrada.current?.click()}>
              Repetir
            </button>
            <button className="cl-btn cl-btn--texto" type="button" onClick={() => alCambiar(null)}>
              Quitar
            </button>
          </div>
        </>
      ) : (
        <div
          className={`w6-foto__mini r6-carga${mensaje ? ' r6-carga--error' : ''}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            elegir(e.dataTransfer.files[0]);
          }}
        >
          {pdf ? (
            <>
              <Icono nombre="subir" tamano={20} />
              <span>Arrastra el archivo aquí</span>
            </>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/marca/qr-marcador.svg" alt="Código QR para tomar la foto con tu celular (marcador)" width={56} height={56} />
              <span>Continúa en tu celular</span>
            </>
          )}
          <button className="cl-btn cl-btn--texto" type="button" aria-describedby={`${id}-titulo`} onClick={() => entrada.current?.click()}>
            Elegir archivo
          </button>
        </div>
      )}
      {mensaje ? (
        <span className="cl-campo__error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          {mensaje}
        </span>
      ) : null}
    </div>
  );
}

/** «Tienes 5 días hábiles después del acta para subir la declaración jurada en PDF.» (A-19), si el plazo viene. */
function PlazoDeclaracion({ reglas }: { reglas: ReglasRifa }) {
  const plazo = textoPlazoDeclaracion(reglas);
  if (!plazo) return null;
  return (
    <p className="w6-pie">
      Tienes <span className="w6-mono">{plazo}</span> después del acta para subir la declaración jurada en PDF.
    </p>
  );
}

const FIRMA_ENTREGA = 'M4 28c6-14 10-20 12-16s-4 18 0 16 8-16 12-14-2 12 3 12 6-10 10-9 1 8 6 7 8-6 12-6 6 4 11 2 8-5 14-6';
const FIRMA_RECIBE = 'M6 26c4-10 8-16 10-12s-2 12 2 12 6-14 9-12 0 10 4 10 5-8 8-8 2 6 6 6 4-8 8-8 2 8 6 7 6-6 10-6 8 3 13 1';

function Firma({ trazo, titulo, quien, cuando }: { trazo: string; titulo: string; quien: string; cuando: string }) {
  return (
    <div className="w6-firma">
      <span className="w6-firma__mini" aria-hidden="true">
        <svg viewBox="0 0 88 40" fill="none" stroke="#000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={trazo} />
        </svg>
      </span>
      <div>
        <p>{titulo}</p>
        <small>{quien}</small>
      </div>
      <span className="w6-firma__hora">{cuando}</span>
    </div>
  );
}

function DatosActa({ d, compacta }: { d: DatosEntrega; compacta?: boolean }) {
  const fecha = d.entrega.fecha ? formatearFecha(d.entrega.fecha) : '';
  return (
    <div className={`w6-datos2${compacta ? ' w6-datos--compacta' : ''}`} style={{ marginTop: 8 }}>
      <div className="w6-datos__fila">
        <span>Premio</span>
        <span className="w6-texto">{d.rifa.premio.nombre}</span>
      </div>
      <div className="w6-datos__fila">
        <span>Serial</span>
        <span>{ENTREGA_ESCENA.serial}</span>
      </div>
      <div className="w6-datos__fila">
        <span>Rifa</span>
        <span>{d.rifa.autorizacion}</span>
      </div>
      <div className="w6-datos__fila">
        <span>Entrega</span>
        <span>
          {fecha} · {ENTREGA_ESCENA.hora}
        </span>
      </div>
    </div>
  );
}

function declaracionTexto(d: DatosEntrega, fecha: string, escena: boolean): ReactNode {
  const g = d.resultado?.ganador;
  const ge = d.resultado?.ganadorEntrega;
  const rep = d.rifador.representante?.nombre ?? d.rifador.nombre;
  return (
    <>
      Yo, {rep}, representante legal de {d.rifador.nombre}, NIT <span className="w6-dato">{d.rifador.nit}</span>, declaro bajo la gravedad de juramento que el <span className="w6-dato">{fecha}</span> entregué a {ge?.nombreCompleto || g?.nombre}
      {escena && !ge ? (
        <>
          , C.C. terminada en <span className="w6-dato">{RESULTADO_ESCENA.cedulaTermina}</span>
        </>
      ) : null}
      , el premio {d.rifa.premio.nombre} de la rifa autorizada con la <span className="w6-dato">{d.rifa.autorizacion}</span>, nuevo y a su nombre, y que los datos de esta acta son ciertos.
    </>
  );
}

function ActaEnCurso({ d, nombre, declaracionPdf, alCambiarDeclaracion, alRegistrar }: { d: DatosEntrega; nombre: string; declaracionPdf: Archivo | null; alCambiarDeclaracion: (a: Archivo | null) => void; alRegistrar: () => void }) {
  const repo = useRepositorio();
  const uid = useId();
  const { rifa, entrega, rifador } = d;
  const fecha = entrega.fecha ? formatearFecha(entrega.fecha) : '';
  const rep = rifador.representante?.nombre ?? rifador.nombre;
  const [fotos, setFotos] = useState(true);
  const [publicar, setPublicar] = useState(true);
  const [premio, setPremio] = useState<Archivo | null>({ nombre: 'foto-premio.jpg', hora: ENTREGA_ESCENA.fotoPremio, celular: true });
  const [conGanador, setConGanador] = useState<Archivo | null>({ nombre: 'foto-entrega.jpg', hora: ENTREGA_ESCENA.fotoGanador, celular: true });
  const [tarjeta, setTarjeta] = useState<Archivo | null>({ nombre: ENTREGA_ESCENA.tarjeta.nombre, peso: ENTREGA_ESCENA.tarjeta.peso, hora: ENTREGA_ESCENA.tarjeta.hora });
  const [declaro, setDeclaro] = useState(true);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const validar = () => {
    const e: Record<string, string> = {};
    if (!premio) e.premio = 'Agrega la foto del premio entregado.';
    if (!tarjeta) e.tarjeta = 'Agrega la tarjeta de propiedad o el trámite de matrícula.';
    if (!declaro) e.declaro = 'Marca la casilla de la declaración jurada.';
    setErrores(e);
    if (Object.keys(e).length === 0) setConfirmar(true);
  };

  const registrar = async () => {
    setEnviando(true);
    const archivos = [premio, conGanador, tarjeta].filter((a): a is Archivo => Boolean(a)).map((a) => a.nombre);
    const declaracion = declaracionPdf ? `Firmada por ${rep} · ${declaracionPdf.nombre}` : `Firmada por ${rep}`;
    await repo.registrarEntrega(rifa.id, { fecha: entrega.fecha ?? '', lugar: entrega.lugar ?? '', acta: archivos.join(' · '), declaracion });
    setEnviando(false);
    setConfirmar(false);
    alRegistrar();
  };

  const faltan = Object.keys(errores).length;
  return (
    <>
      <section className="w6-tarjeta w6-cita" aria-label="Resumen de la cita">
        <div className="w6-cita__fila">
          <span className="cl-icono-caja">
            <Icono nombre="fecha" tamano={20} />
          </span>
          <span className="w6-dato">
            {fecha} · {ENTREGA_ESCENA.hora}
          </span>
        </div>
        <div className="w6-cita__fila">
          <span className="cl-icono-caja">
            <Icono nombre="ubicacion" tamano={20} />
          </span>
          <span>{entrega.lugar}</span>
        </div>
      </section>

      <section className="w6-tarjeta" aria-label="Acta de entrega">
        <h2 className="w6-h3">Acta de entrega</h2>
        <DatosActa d={d} />
        <div style={{ marginTop: 8 }}>
          <label className="cl-casilla">
            <input type="checkbox" checked={fotos} onChange={(e) => setFotos(e.target.checked)} />
            <span className="cl-casilla__texto">{nombre} autorizó tomar fotos de la entrega para el acta.</span>
          </label>
          <label className="cl-casilla" style={{ paddingTop: 0 }}>
            <input type="checkbox" checked={publicar} onChange={(e) => setPublicar(e.target.checked)} />
            <span className="cl-casilla__texto">
              {nombre} autorizó publicar esas fotos en el perfil de {rifador.nombre}
            </span>
          </label>
          <p className="w6-pie">Pídele permiso antes de tomar las fotos. Si no autoriza, toma solo la foto del premio.</p>
        </div>

        <h3 className="w6-fila" style={{ margin: '24px 0 12px', fontSize: 16, lineHeight: '24px', fontWeight: 600 }}>
          Fotos
        </h3>
        <div className="w6-fotos">
          <CasillaArchivo id={`${uid}-premio`} titulo="Foto del premio entregado" icono="premio" proposito="foto_entrega" archivo={premio} fecha={fecha} error={errores.premio} alCambiar={setPremio} />
          {fotos ? <CasillaArchivo id={`${uid}-ganador`} titulo="Foto de la entrega con el ganador" icono="usuarios" proposito="foto_entrega" archivo={conGanador} fecha={fecha} alCambiar={setConGanador} /> : <div />}
          <CasillaArchivo id={`${uid}-tarjeta`} titulo={`Tarjeta de propiedad o trámite de matrícula a nombre de ${nombre}`} icono="documento" proposito="acta_entrega" archivo={tarjeta} fecha={fecha} error={errores.tarjeta} alCambiar={setTarjeta} />
        </div>

        <h3 style={{ margin: '24px 0 4px', fontSize: 16, lineHeight: '24px', fontWeight: 600 }}>Firmas</h3>
        <div>
          <Firma trazo={FIRMA_ENTREGA} titulo="Firma de quien entrega" quien={`${rep} · ${rifador.nombre}`} cuando={`Firmado ${fecha} · ${ENTREGA_ESCENA.firmaEntrega}`} />
          <Firma trazo={FIRMA_RECIBE} titulo="Firma de quien recibe" quien={d.resultado?.ganadorEntrega?.nombreCompleto || d.resultado?.ganador?.nombre || ''} cuando={`Firmado ${fecha} · ${ENTREGA_ESCENA.firmaRecibe}`} />
        </div>
      </section>

      <section className="w6-tarjeta w-pila-3" aria-label="Declaración jurada">
        <h2 className="w6-h3">Declaración jurada</h2>
        <div className="w6-declaracion" tabIndex={0} role="region" aria-label="Texto de la declaración jurada">
          {declaracionTexto(d, fecha, repo.origen === 'ejemplo')}
        </div>
        <label className={`cl-casilla${errores.declaro ? ' is-error' : ''}`}>
          <input type="checkbox" checked={declaro} onChange={(e) => setDeclaro(e.target.checked)} aria-invalid={errores.declaro ? true : undefined} aria-describedby={errores.declaro ? 'r6-declaro-error' : undefined} />
          <span className="cl-casilla__texto">Leí la declaración y la firmo como representante legal.</span>
        </label>
        {errores.declaro ? (
          <span className="cl-campo__error" id="r6-declaro-error">
            <Icono nombre="alerta" tamano={16} />
            {errores.declaro}
          </span>
        ) : null}
        <div className="w6-fotos">
          <CasillaArchivo id={`${uid}-declaracion`} titulo="Declaración jurada firmada" icono="documento" proposito="declaracion_jurada" archivo={declaracionPdf} fecha={fecha} alCambiar={alCambiarDeclaracion} />
        </div>
        <PlazoDeclaracion reglas={d.reglas} />
        <div className="w6-datos__fila" style={{ borderTop: '1px solid var(--cl-linea)', borderBottom: 0 }}>
          <span>Declaración jurada de {nombre}</span>
          <span>
            Recibida {fecha} · {ENTREGA_ESCENA.declaracionGanador}
          </span>
        </div>
        {faltan ? (
          <p className="cl-campo__error" role="alert">
            Te faltan {faltan} datos para registrar la entrega.
          </p>
        ) : null}
        <button id="r6-registrar" type="button" hidden onClick={validar} />
      </section>

      {confirmar ? (
        <Dialogo etiqueta="¿Registrar la entrega?" alCerrar={() => setConfirmar(false)} ancho={480}>
          <h2 className="w6-h3">¿Registrar la entrega?</h2>
          <p>Después de registrarla no podrás cambiar el acta. Clover la revisa antes de liberar tu desembolso.</p>
          <div className="w-dialogo__botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setConfirmar(false)}>
              Cancelar
            </button>
            <button className="cl-btn" type="button" onClick={registrar} disabled={enviando} data-foco-inicial>
              Registrar
            </button>
          </div>
        </Dialogo>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------- Estados 3 y 4 · en lectura

function ActaLectura({ d, nombre, validada, declaracionPdf, alCambiarDeclaracion }: { d: DatosEntrega; nombre: string; validada: boolean; declaracionPdf: Archivo | null; alCambiarDeclaracion: (a: Archivo | null) => void }) {
  const uid = useId();
  const fecha = d.entrega.fecha ? formatearFecha(d.entrega.fecha) : '';
  // A-19: si la declaración jurada en PDF aún no está, se sube aquí dentro del plazo.
  const faltaDeclaracion = !validada && !declaracionPdf && !d.entrega.declaracion;
  const rep = d.rifador.representante?.nombre ?? d.rifador.nombre;
  const aprobado = d.liquidacion?.linea.find((l) => l.estado === 'Aprobado')?.fecha;
  const [perfil, setPerfil] = useState(true);
  return (
    <>
      {validada ? (
        <div className="cl-aviso cl-aviso--exito">
          <Icono nombre="verificado" tamano={20} />
          <p>
            Clover validó la entrega el <span className="w6-mono">{aprobado ? formatearFecha(aprobado) : ''}</span>. Ya aprobamos tu desembolso.
          </p>
        </div>
      ) : (
        <div className="cl-aviso" role="status">
          <Icono nombre="reloj" tamano={20} />
          <p>
            Registraste la entrega el <span className="w6-mono">{fecha}</span> a las <span className="w6-mono">{ENTREGA_ESCENA.registro}</span>. Clover la revisa en hasta 5 días hábiles. Te avisamos cuando la valide.
          </p>
        </div>
      )}
      <section className="w6-tarjeta" aria-label="Acta de entrega">
        <div className="w6-tarjeta__cabeza">
          <div>
            <h2 className="w6-h3">Acta de entrega</h2>
            <p className="w6-foto__hora" style={{ marginTop: 2 }}>
              Firmada {fecha} · {ENTREGA_ESCENA.actaFirmada}
            </p>
          </div>
          <button className="cl-btn cl-btn--secundario" type="button">
            <Icono nombre="descargar" tamano={20} />
            Descargar el acta (PDF)
          </button>
        </div>
        <DatosActa d={d} compacta />
        <div className="w6-fotos w6-fotos--lectura" style={{ marginTop: 16 }}>
          <div className="w6-foto">
            <p className="w6-foto__titulo">Foto del premio entregado</p>
            <div className="w6-foto__mini" role="img" aria-label="Foto del premio entregado">
              <Icono nombre="premio" tamano={32} />
            </div>
            <p className="w6-foto__hora">
              {fecha} · {ENTREGA_ESCENA.fotoPremio}
            </p>
          </div>
          <div className="w6-foto">
            <p className="w6-foto__titulo">Foto de la entrega con el ganador</p>
            <div className="w6-foto__mini" role="img" aria-label="Foto de la entrega con el ganador">
              <Icono nombre="usuarios" tamano={32} />
            </div>
            <p className="w6-foto__hora">
              {fecha} · {ENTREGA_ESCENA.fotoGanador}
            </p>
          </div>
          <div className="w6-foto">
            <p className="w6-foto__titulo">Tarjeta de propiedad o trámite de matrícula a nombre de {nombre}</p>
            <div className="w6-foto__mini w6-foto__pdf">
              <Icono nombre="documento" tamano={32} className="r6-icono-negro" />
              <b>{ENTREGA_ESCENA.tarjeta.nombre}</b>
            </div>
            <p className="w6-foto__hora">
              {fecha} · {ENTREGA_ESCENA.tarjeta.hora}
            </p>
          </div>
        </div>
        {validada ? (
          <div className="w6-interruptor-fila">
            <div>
              <p>Fotos publicadas en tu perfil</p>
              <label className="w6-pie" htmlFor="r16-perfil">
                Mostrar en mi perfil
              </label>
            </div>
            <input type="checkbox" className="cl-interruptor" id="r16-perfil" role="switch" checked={perfil} onChange={(e) => setPerfil(e.target.checked)} />
          </div>
        ) : null}
        <div className="w6-firmas--lectura">
          <Firma trazo={FIRMA_ENTREGA} titulo="Firma de quien entrega" quien={`${rep} · ${d.rifador.nombre}`} cuando={`Firmado ${fecha} · ${ENTREGA_ESCENA.firmaEntrega}`} />
          <Firma trazo={FIRMA_RECIBE} titulo="Firma de quien recibe" quien={d.resultado?.ganadorEntrega?.nombreCompleto || d.resultado?.ganador?.nombre || ''} cuando={`Firmado ${fecha} · ${ENTREGA_ESCENA.firmaRecibe}`} />
        </div>
        <div className="w6-datos w6-datos--compacta" style={{ borderTop: '1px solid var(--cl-linea)' }}>
          <div className="w6-datos__fila">
            <span>Declaración jurada</span>
            <span>
              Firmada {fecha} · {ENTREGA_ESCENA.actaFirmada}
            </span>
          </div>
          <div className="w6-datos__fila">
            <span>Declaración jurada de {nombre}</span>
            <span>
              Recibida {fecha} · {ENTREGA_ESCENA.declaracionGanador}
            </span>
          </div>
          {declaracionPdf ? (
            <div className="w6-datos__fila">
              <span>Declaración jurada en PDF</span>
              <span className="w6-texto">{declaracionPdf.nombre}</span>
            </div>
          ) : null}
        </div>
      </section>
      {faltaDeclaracion ? (
        <section className="w6-tarjeta w-pila-3" aria-label="Declaración jurada en PDF">
          <h2 className="w6-h3">Declaración jurada en PDF</h2>
          <PlazoDeclaracion reglas={d.reglas} />
          <div className="w6-fotos">
            <CasillaArchivo id={`${uid}-declaracion`} titulo="Declaración jurada firmada" icono="documento" proposito="declaracion_jurada" archivo={declaracionPdf} fecha={fecha} alCambiar={alCambiarDeclaracion} />
          </div>
        </section>
      ) : null}
    </>
  );
}
