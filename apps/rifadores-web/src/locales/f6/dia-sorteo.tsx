'use client';

/**
 * TR2 · Día del sorteo con número aleatorio (amplía R15). Diseño aprobado `diseno/sorteo/` (mesas TR2a, TR2c, TR2d y
 * TR2e; rige la variante A: Clover conduce y transmite; TR2b no se hace) y `docs/coljuegos/PLAN-transparencia.md`
 * (§2.2, §2.4, §3.2).
 * - `preparacion` (TR2a): hora del sorteo, cuánto falta, la lista «Todo listo para el sorteo» y el enlace para compartir.
 * - `en_vivo` (TR2c): cuadro «En vivo» con la audiencia, quién lo está viendo por canal y el paso a paso.
 * - `con_ganador` (TR2d): boleto ganador vendido, la prueba y lo que sigue hasta la entrega.
 * - `sin_vender` (TR2e): número sorteado sin vender, «próximo a reprogramar» y la solicitud de una nueva fecha.
 * El número lo pide el sistema: aquí nunca hay un botón para pedir otro número.
 * «Faltan …» se cuenta desde la hora de la escena con la fuente de ejemplo (`ESCENA_DIA_SORTEO`) y desde el reloj real
 * con la API, igual que el cierre de ventas de R14.
 */
import Link from 'next/link';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { formatearCantidad, formatearFecha, formatearHora, type DiaSorteo, type PasoLinea, type Rifa } from '@clover/datos-rifadores';
import { useRepositorio } from '@/datos/proveedor';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { AvisoBreve, copiarTexto, EtiquetaContorno, FranjaLegal, migasRifa, TituloConEtiqueta, useAvisoBreve } from './comunes';
import { ESCENA_DIA_SORTEO } from './datos-locales';

// ---------------------------------------------------------------- utilidades

/** Fecha `AAAA-MM-DD` del reloj del navegador. */
function hoyNavegador(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** «3 h 12 min», «2 días 4 h», «45 min». Vacío si ya no falta nada. */
export function textoFalta(segundos: number): ReactNode {
  if (segundos <= 0) return null;
  const dias = Math.floor(segundos / 86_400);
  const horas = Math.floor((segundos % 86_400) / 3600);
  const min = Math.floor((segundos % 3600) / 60);
  if (dias > 0) {
    return (
      <>
        <b>{formatearCantidad(dias)}</b> {dias === 1 ? 'día' : 'días'} <b>{horas}</b> h
      </>
    );
  }
  if (horas > 0) {
    return (
      <>
        <b>{horas}</b> h <b>{min}</b> min
      </>
    );
  }
  return (
    <>
      <b>{Math.max(1, min)}</b> min
    </>
  );
}

/** Reloj de la pantalla en milisegundos: el de la escena con la fuente de ejemplo, el real con la API. Avanza solo. */
function useAhora(escena: boolean): number {
  const [ahora, setAhora] = useState(() => (escena ? Date.parse(ESCENA_DIA_SORTEO) : Date.now()));
  useEffect(() => {
    const t = setInterval(() => setAhora((v) => (escena ? v + 30_000 : Date.now())), 30_000);
    return () => clearInterval(t);
  }, [escena]);
  return ahora;
}

/** `05/02/2027 · 20:04:41` (con segundos si el instante los trae). */
function fechaHoraSegundos(instante: string): string {
  const s = /T\d{2}:\d{2}:(\d{2})/.exec(instante)?.[1];
  return `${formatearFecha(instante)} · ${formatearHora(instante)}${s ? `:${s}` : ''}`;
}

/** `20:03:12` (hora con segundos de un instante). */
function horaSegundos(instante: string): string {
  const s = /T\d{2}:\d{2}:(\d{2})/.exec(instante)?.[1];
  return `${formatearHora(instante)}${s ? `:${s}` : ''}`;
}

const ESTADO_PASO: Record<PasoLinea['estado'], string> = { hecho: 'Hecho.', actual: 'En curso.', pendiente: 'Pendiente.' };

/** Un paso de una lista ordenada con su estado legible (no solo el color de la marca). */
function PasoLegible({ n, estado, titulo, linea, texto }: { n: number; estado: PasoLinea['estado']; titulo: string; linea?: string; texto?: string }) {
  return (
    <li className={`cl-paso is-${estado}`} {...(estado === 'actual' ? { 'aria-current': 'step' as const } : {})}>
      <span className="cl-paso__marca" aria-hidden="true">
        {estado === 'hecho' ? <Icono nombre="check" tamano={16} /> : n}
      </span>
      <div>
        <p className="cl-paso__titulo">{titulo}</p>
        <span className="cl-oculto">{ESTADO_PASO[estado]}</span>
        {linea ? <p className="cl-paso__fecha">{linea}</p> : null}
        {texto ? <p className="cl-paso__texto">{texto}</p> : null}
      </div>
    </li>
  );
}

/** Ícono «en vivo» del diseño (`diseno/sorteo/s-iconos.svg`, s-i-en-vivo): no está en el sprite de la app. */
function IconoEnVivo() {
  return (
    <svg className="cl-icono cl-icono--20" viewBox="0 0 24 24" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="2" />
        <path d="M8.5 15.5A5 5 0 0 1 8.5 8.5M15.5 8.5A5 5 0 0 1 15.5 15.5M5.6 18.4A9 9 0 0 1 5.6 5.6M18.4 5.6A9 9 0 0 1 18.4 18.4" />
      </g>
    </svg>
  );
}

/** Lista de redes en texto: «YouTube y Facebook», «YouTube, Facebook y TikTok». */
function listaEnTexto(xs: readonly string[]): string {
  if (xs.length <= 1) return xs[0] ?? '';
  return `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;
}

const TITULO: Record<DiaSorteo['estado'], string> = {
  preparacion: 'Día del sorteo',
  en_vivo: 'Sorteo en vivo',
  con_ganador: 'Resultado',
  sin_vender: 'Resultado',
};

const ETIQUETA: Record<DiaSorteo['estado'], string> = {
  preparacion: 'Ventas cerradas',
  en_vivo: 'En vivo',
  con_ganador: 'Sorteada',
  sin_vender: 'Próximo a reprogramar',
};

// ---------------------------------------------------------------- pantalla

/** TR2 completo: marco de la app, franja legal y el estado del día del sorteo. Sin datos del día, un estado vacío honesto. */
export function DiaDelSorteo({ rifa, dia: inicial }: { rifa: Rifa; dia: DiaSorteo | null }) {
  const escena = useRepositorio().origen === 'ejemplo';
  const ahora = useAhora(escena);
  const [dia, setDia] = useState(inicial);
  const [aviso, avisar] = useAvisoBreve();
  // «Hoy» es el día de la escena con la fuente de ejemplo y el del navegador con la API.
  const hoy = escena ? ESCENA_DIA_SORTEO.slice(0, 10) : hoyNavegador();
  const esHoy = dia ? dia.fecha === hoy : false;
  const titulo = dia ? (dia.estado === 'preparacion' && esHoy ? 'Sorteo de hoy' : TITULO[dia.estado]) : 'Día del sorteo';
  return (
    <MarcoEscritorio
      activo="rifas"
      migas={migasRifa(rifa)}
      titulo={<TituloConEtiqueta titulo={titulo} etiqueta={dia ? <EtiquetaContorno>{ETIQUETA[dia.estado]}</EtiquetaContorno> : undefined} />}
      sinContenido
    >
      <FranjaLegal rifa={rifa} />
      <main className="w6-contenido r6-contenido r6-tr-contenido">
        <Link className="w6-m-atras r6-movil r6-tr-atras" href={`/rifas/${encodeURIComponent(rifa.id)}`}>
          <Icono nombre="atras" tamano={20} />
          Volver a la rifa
        </Link>
        {!dia ? (
          <SinDatos rifa={rifa} />
        ) : dia.estado === 'preparacion' ? (
          <Preparacion rifa={rifa} dia={dia} ahora={ahora} hoy={hoy} avisar={avisar} />
        ) : dia.estado === 'en_vivo' ? (
          <EnVivo rifa={rifa} dia={dia} />
        ) : dia.estado === 'con_ganador' ? (
          <ConGanador rifa={rifa} dia={dia} />
        ) : (
          <SinVender dia={dia} alEnviar={setDia} />
        )}
      </main>
      <AvisoBreve texto={aviso} />
    </MarcoEscritorio>
  );
}

function SinDatos({ rifa }: { rifa: Rifa }) {
  return (
    <div className="r6-tr r6-tr--lectura">
      <section className="w6-tarjeta w-pila-2" aria-label="Día del sorteo" role="status">
        <h2 className="w6-h3">Todavía no hay datos del día del sorteo</h2>
        <p>
          El sorteo es el <span className="w6-mono">{formatearFecha(rifa.fechaSorteo)}</span> a las <span className="w6-mono">{rifa.horaSorteo}</span>, con número aleatorio en vivo. Lo conduce y lo transmite el equipo de Clover.
        </p>
        <p className="w6-pie">Cuando Clover empiece a prepararlo, aquí verás cada paso.</p>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- TR2a · antes

function Preparacion({ rifa, dia, ahora, hoy, avisar }: { rifa: Rifa; dia: DiaSorteo; ahora: number; hoy: string; avisar: (t: string) => void }) {
  const falta = textoFalta(Math.floor((Date.parse(dia.instante) - ahora) / 1000));
  const idPasos = useId();
  const idTransmision = useId();
  const cuando = dia.fecha === hoy ? `Hoy a las ${dia.hora}` : `El ${formatearFecha(dia.fecha)} a las ${dia.hora}`;
  const linea = (p: DiaSorteo['preparacion'][number]): string | undefined => {
    const fecha = p.fecha ? (p.fecha.slice(0, 10) === hoy ? `Hoy ${formatearHora(p.fecha)}` : `${formatearFecha(p.fecha)} · ${formatearHora(p.fecha)}`) : '';
    return [fecha, p.estado === 'actual' ? '' : (p.detalle ?? '')].filter(Boolean).join(' · ') || undefined;
  };
  const copiar = async () => {
    if (await copiarTexto(dia.enlace)) avisar('Enlace copiado');
  };
  // «Compartir» abre la hoja de compartir del sistema con el enlace del sorteo; si no la hay, lo copia.
  const compartir = () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      navigator.share({ title: `Sorteo de la rifa ${rifa.titulo}`, text: `Sorteo en vivo de la rifa ${rifa.titulo}, ${formatearFecha(dia.fecha)} a las ${dia.hora}.`, url: `https://${dia.enlace}` }).catch(() => undefined);
    } else {
      void copiar();
    }
  };
  return (
    <div className="r6-tr">
      <div className="r6-tr__principal">
        <div className="w-pila-1">
          <p className="cl-rotulo">{rifa.titulo}</p>
          <h2 className="cl-h2">{cuando}</h2>
          <p className="r6-meta">
            {falta ? <>Faltan {falta}</> : 'Empieza ahora'} · número aleatorio en vivo
          </p>
        </div>
        <section className="r6-seccion" aria-labelledby={idPasos}>
          <h3 className="cl-h3" id={idPasos}>
            Todo listo para el sorteo
          </h3>
          <ol className="cl-pasos" aria-labelledby={idPasos}>
            {dia.preparacion.map((p, i) => (
              <PasoLegible key={p.paso} n={i + 1} estado={p.estado} titulo={p.titulo} linea={linea(p)} {...(p.estado === 'actual' && p.detalle ? { texto: p.detalle } : {})} />
            ))}
          </ol>
        </section>
      </div>
      <div className="r6-tr__lateral">
        <section className="r6-seccion r6-tr__tarjeta" aria-label="Comparte el enlace">
          <h3 className="cl-h3">Comparte el enlace</h3>
          <p className="r6-huella">{dia.enlace}</p>
          <div className="r6-botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void copiar()}>
              <Icono nombre="copiar" tamano={20} />
              Copiar
            </button>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={compartir}>
              <Icono nombre="compartir" tamano={20} />
              Compartir
            </button>
          </div>
          <p className="cl-pie cl-texto-2">
            {dia.redes.length ? `También sale en ${listaEnTexto(dia.redes)} de Clover. ` : ''}Ya avisamos a los {formatearCantidad(dia.avisados)} compradores.
          </p>
        </section>
        {/* Sin reproductor ni página pública todavía: el botón no lleva a ninguna parte inventada. */}
        <div className="r6-tr__accion">
          <button className="cl-btn cl-btn--bloque r6-deshabilitado" type="button" disabled aria-describedby={idTransmision}>
            <IconoEnVivo />
            Ver la transmisión
          </button>
          <p className="w6-pie r6-tr__ayuda" id={idTransmision}>
            Se activa cuando empiece la transmisión, a las <span className="w6-mono">{dia.hora}</span>.
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- TR2c · en vivo

function EnVivo({ rifa, dia }: { rifa: Rifa; dia: DiaSorteo }) {
  const idAudiencia = useId();
  const idPasos = useId();
  const t = dia.transmision;
  const pasos = dia.pasos ?? [];
  const actual = pasos.find((p) => p.estado === 'actual');
  const rotulo = actual?.paso === 'numero_pedido' ? 'Pidiendo el número' : 'Esperando el número';
  return (
    <div className="r6-tr">
      <div className="r6-tr__principal">
        <div className="r6-video" role="group" aria-label="Transmisión del sorteo">
          <div className="r6-video__arriba">
            <span className="r6-vivo">En vivo</span>
            {t ? (
              <span className="r6-conectados">
                <Icono nombre="usuarios" tamano={16} />
                <span className="cl-oculto">Lo están viendo </span>
                {formatearCantidad(t.total)}
                <span className="cl-oculto"> personas</span>
              </span>
            ) : null}
          </div>
          <div className="r6-video__centro" role="status">
            <span className="r6-video__rotulo">{rotulo}</span>
            <span className="r6-numero-medio" aria-hidden="true">
              · · · · ·
            </span>
          </div>
          <div className="r6-video__franja">
            <span>{rifa.autorizacion ?? ''}</span>
            <span>+18 · Juega con responsabilidad</span>
          </div>
        </div>
        {t ? (
          <section className="r6-seccion" aria-labelledby={idAudiencia}>
            <h3 className="cl-h3" id={idAudiencia}>
              Quién lo está viendo
            </h3>
            <dl className="r6-datos">
              {t.audiencia.map((a) => (
                <div key={a.canal}>
                  <dt>{a.canal}</dt>
                  <dd className="cl-dato">{formatearCantidad(a.personas)}</dd>
                </div>
              ))}
            </dl>
            <p className="cl-pie cl-texto-2">Las cifras de cada red las da la red; pueden tardar en actualizarse.</p>
          </section>
        ) : null}
      </div>
      <div className="r6-tr__lateral">
        <section className="r6-seccion r6-tr__tarjeta" aria-labelledby={idPasos} aria-live="polite">
          <h3 className="cl-h3" id={idPasos}>
            Paso a paso
          </h3>
          <ol className="cl-pasos" aria-labelledby={idPasos}>
            {pasos.map((p, i) => (
              <PasoLegible key={p.paso} n={i + 1} estado={p.estado} titulo={p.titulo} {...(p.fecha ? { linea: horaSegundos(p.fecha) } : {})} />
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- TR2d · hay ganador

function NumeroAlAzar({ completo, numero }: { completo: string; numero: string }) {
  const corte = completo.endsWith(numero) ? completo.length - numero.length : completo.length;
  return (
    <>
      {completo.slice(0, corte)}
      <b className="r6-azar">{completo.slice(corte)}</b>
    </>
  );
}

function ConGanador({ rifa, dia }: { rifa: Rifa; dia: DiaSorteo }) {
  const r = dia.resultado;
  const idSigue = useId();
  if (!r) return null;
  return (
    <div className="r6-tr">
      <div className="r6-tr__principal">
        <section className="r6-gris r6-resultado" aria-label="Boleto ganador">
          <span className="cl-rotulo">Boleto ganador</span>
          <span className="r6-numero-grande">{r.numero}</span>
          <span className="cl-etiqueta cl-etiqueta--ganador">
            <Icono nombre="ganador" tamano={16} />
            Vendido
          </span>
        </section>
        <dl className="r6-datos">
          {r.ganador ? (
            <div>
              <dt>Quién ganó</dt>
              <dd>
                {r.ganador.nombre} · {r.ganador.ciudad}
              </dd>
            </div>
          ) : null}
          <div>
            <dt>Número al azar</dt>
            <dd className="cl-dato">
              <NumeroAlAzar completo={r.numeroAlAzar} numero={r.numero} />
            </dd>
          </div>
          <div>
            <dt>Registrado</dt>
            <dd className="cl-dato">{fechaHoraSegundos(r.registrado)}</dd>
          </div>
          <div>
            <dt>Prueba</dt>
            <dd className="cl-dato">{r.prueba}</dd>
          </div>
        </dl>
        <div className="cl-aviso r6-aviso-gris">
          <Icono nombre="info" />
          <div>
            <p className="cl-cuerpo-fuerte">No tienes que registrar nada</p>
            <p className="cl-pie">Con número aleatorio el sistema registra el ganador y el enlace a la prueba solo. Con lotería, tú los escribes.</p>
          </div>
        </div>
      </div>
      <div className="r6-tr__lateral">
        <section className="r6-seccion r6-tr__tarjeta" aria-labelledby={idSigue}>
          <h3 className="cl-h3" id={idSigue}>
            Lo que sigue
          </h3>
          <ol className="cl-pasos" aria-labelledby={idSigue}>
            <PasoLegible n={1} estado="actual" titulo="Clover verifica a quien ganó" texto="Identidad y boleto, antes de la entrega." />
            <PasoLegible n={2} estado="pendiente" titulo="Entregas el premio" texto="Coordina fecha y lugar en Mensajes." />
          </ol>
        </section>
        <div className="r6-tr__accion">
          <Link className="cl-btn cl-btn--bloque" href={`/rifas/${encodeURIComponent(rifa.id)}/entrega`}>
            Ir a la entrega del premio
          </Link>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- TR2e · sin vender

/** `12/02/2027` → `2027-02-12`; `null` si no es una fecha real. */
export function fechaDeTexto(texto: string): string | null {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(texto);
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const f = new Date(Date.UTC(a, mes - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return null;
  return `${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** `8:5` o `08:05` → `08:05`; `null` si no es una hora del día. */
export function horaDeTexto(texto: string): string | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(texto);
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function SinVender({ dia, alEnviar }: { dia: DiaSorteo; alEnviar: (d: DiaSorteo) => void }) {
  const repo = useRepositorio();
  const r = dia.resultado;
  const p = dia.reprogramacion;
  const [fecha, setFecha] = useState(() => (p ? formatearFecha(p.fechaPropuesta) : ''));
  const [hora, setHora] = useState(p?.horaPropuesta ?? '');
  const [errores, setErrores] = useState<{ fecha?: string; hora?: string; envio?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const idFecha = useId();
  const idHora = useId();
  if (!r) return null;

  const enviar = async () => {
    const f = fechaDeTexto(fecha);
    const h = horaDeTexto(hora);
    const e: typeof errores = {};
    if (!f) e.fecha = 'Escribe una fecha que exista, como dd/mm/aaaa.';
    else if (f <= dia.fecha) e.fecha = `La nueva fecha tiene que ser después del ${formatearFecha(dia.fecha)}.`;
    if (!h) e.hora = 'Escribe la hora como hh:mm, de 00:00 a 23:59.';
    setErrores(e);
    if (!f || !h || e.fecha || e.hora) return;
    setEnviando(true);
    try {
      alEnviar(await repo.pedirReprogramacion(dia.rifaId, { fecha: f, hora: h }));
    } catch (err) {
      setErrores({ envio: err instanceof Error && err.message ? err.message : 'No pudimos enviar la solicitud. Inténtalo de nuevo.' });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="r6-tr r6-tr--lectura">
      <section className="r6-gris r6-resultado" aria-label="Número sorteado">
        <span className="cl-rotulo">Número sorteado</span>
        <span className="r6-numero-grande">{r.numero}</span>
        <span className="cl-etiqueta cl-etiqueta--neutra">Sin vender · próximo a reprogramar</span>
      </section>
      {p?.enviada ? (
        <div className="cl-aviso cl-aviso--exito" role="status">
          <Icono nombre="check-circulo" />
          <div>
            <p className="cl-cuerpo-fuerte">Solicitud enviada</p>
            <p className="cl-pie">
              Pediste el <span className="w6-mono">{formatearFecha(p.fechaPropuesta)}</span> a las <span className="w6-mono">{p.horaPropuesta}</span>. La enviamos a la autoridad el{' '}
              <span className="w6-mono">{formatearFecha(p.enviada)}</span> a las <span className="w6-mono">{formatearHora(p.enviada)}</span>. Te avisamos cuando responda; puede pedir otra fecha.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="w-pila-2">
            <h2 className="cl-h3">Pide una nueva fecha</h2>
            <p className="cl-cuerpo">
              El {r.numero} no se vendió, así que no hay ganador en este intento. La norma te pide solicitar a la autoridad la reprogramación del sorteo. Ya llenamos lo que sabemos.
            </p>
          </div>
          <form
            className="r6-seccion"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void enviar();
            }}
            aria-label="Solicitud de reprogramación"
          >
            <div className={`cl-campo${errores.fecha ? ' is-error' : ''}`}>
              <label className="cl-campo__etiqueta" htmlFor={idFecha}>
                Nueva fecha propuesta
              </label>
              <span className="cl-entrada cl-entrada--mono">
                <input
                  id={idFecha}
                  value={fecha}
                  inputMode="numeric"
                  placeholder="dd/mm/aaaa"
                  autoComplete="off"
                  aria-invalid={errores.fecha ? true : undefined}
                  aria-describedby={`${idFecha}-ayuda${errores.fecha ? ` ${idFecha}-error` : ''}`}
                  onChange={(e) => setFecha(e.target.value)}
                />
              </span>
              {errores.fecha ? (
                <span className="cl-campo__error" id={`${idFecha}-error`}>
                  <Icono nombre="alerta" tamano={16} />
                  {errores.fecha}
                </span>
              ) : null}
              <span className="cl-campo__ayuda" id={`${idFecha}-ayuda`}>
                La autoridad puede pedir otra.
              </span>
            </div>
            <div className={`cl-campo${errores.hora ? ' is-error' : ''}`}>
              <label className="cl-campo__etiqueta" htmlFor={idHora}>
                Hora
              </label>
              <span className="cl-entrada cl-entrada--mono">
                <input
                  id={idHora}
                  value={hora}
                  inputMode="numeric"
                  placeholder="hh:mm"
                  autoComplete="off"
                  aria-invalid={errores.hora ? true : undefined}
                  {...(errores.hora ? { 'aria-describedby': `${idHora}-error` } : {})}
                  onChange={(e) => setHora(e.target.value)}
                />
              </span>
              {errores.hora ? (
                <span className="cl-campo__error" id={`${idHora}-error`}>
                  <Icono nombre="alerta" tamano={16} />
                  {errores.hora}
                </span>
              ) : null}
            </div>
            {p ? (
              <dl className="r6-datos">
                <div>
                  <dt>Motivo</dt>
                  <dd>{p.motivo}</dd>
                </div>
                <div>
                  <dt>Soporte</dt>
                  <dd>{p.soporte}</dd>
                </div>
                <div>
                  <dt>Boletos que siguen</dt>
                  <dd className="cl-dato">{formatearCantidad(p.boletosQueSiguen)}</dd>
                </div>
              </dl>
            ) : null}
            <div className="r6-por-confirmar">
              <b>Por confirmar</b>
              <span>Si cada nuevo intento necesita aprobación de la autoridad o se puede pactar de antemano (DUDAS D-22).</span>
            </div>
            {errores.envio ? (
              <p className="cl-campo__error" role="alert">
                <Icono nombre="alerta" tamano={16} />
                {errores.envio}
              </p>
            ) : null}
            <div className="r6-tr__accion">
              <button className="cl-btn cl-btn--bloque" type="submit" disabled={enviando}>
                {enviando ? 'Enviando…' : 'Enviar la solicitud'}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
