'use client';

/** C20 · Preguntas de la rifa (`/rifas/[rifa]/preguntas`). */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import {
  fecha,
  miles,
  pareceEnlace,
  pareceTelefono,
  pesos,
  type FiltroPreguntas,
  type Pregunta,
  type Rifa,
  type Rifador,
} from '@clover/datos-compradores';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Cargando, Esqueleto, ErrorCarga, Icono, Marco, Migas, Pagina } from '@/locales';
import { Avisos, avisar, Foto, iniciales, Insignia, MenuMas } from '@/locales/f3/comunes';
import { hrefGrupo } from '@/locales/f1/comun';
import { DialogoReportar, useReportar } from '@/locales/f3/reportar';

type Filtro = NonNullable<FiltroPreguntas['filtro']>;
const FILTROS: { id: Filtro; texto: string }[] = [
  { id: 'recientes', texto: 'Recientes' },
  { id: 'respondidas', texto: 'Respondidas' },
  { id: 'sin_responder', texto: 'Sin responder' },
];
const BORRADOR = 'clover-pregunta-borrador';
const MAXIMO = 280;
const MINIMO = 10;

export default function PreguntasRifa() {
  const { rifa: id } = useParams<{ rifa: string }>();
  const ficha = useConsulta((repo) => repo.rifa(id), [id]);
  const datos = ficha.datos;

  return (
    <Marco activa="rifas" pie celular={{ titulo: 'Preguntas', atras: `/rifas/${id}` }}>
      <Pagina className="cw-f3 cw-f3-pagina-migas">
        {datos ? (
          <Migas
            pasos={[
              { texto: 'Rifas', href: '/rifas' },
              { texto: datos.rifa.categoria, href: hrefGrupo(datos.rifa) },
              { texto: datos.rifa.nombre, href: `/rifas/${id}` },
              { texto: 'Preguntas' },
            ]}
          />
        ) : (
          <div className="cw-migas" aria-hidden="true">
            <Esqueleto ancho={320} />
          </div>
        )}
        <div className="cw-reticula cw-f3-preguntas-reticula">
          <Lista rifaId={id} rifa={datos?.rifa} rifador={datos?.rifador} />
          <aside className="cw-c5 cw-f3-lateral cw-fija">
            {datos ? <Lateral rifa={datos.rifa} /> : ficha.estado === 'error' ? null : <Esqueleto alto={96} />}
          </aside>
        </div>
      </Pagina>
      <DialogoReportar rifaId={id} />
      <Avisos />
    </Marco>
  );
}

function Lista({ rifaId, rifa, rifador }: { rifaId: string; rifa?: Rifa; rifador?: Rifador }) {
  const demo = useDemo();
  const reportar = useReportar();
  const [filtro, setFiltro] = useState<Filtro>('recientes');
  const [sinMas, setSinMas] = useState(false);
  const c = useConsulta((repo) => repo.preguntas(rifaId, { filtro }), [rifaId, filtro]);
  const lista = demo === 'vacio' ? [] : (c.datos ?? []);
  const total = demo === 'vacio' ? 0 : (rifa?.preguntas ?? 0);

  // Las preguntas publicadas aquí llegan por un evento para no recargar toda la lista.
  useEffect(() => {
    const nueva = (e: Event) => {
      const p = (e as CustomEvent<Pregunta>).detail;
      if (c.datos && filtro !== 'respondidas') c.poner([p, ...c.datos]);
    };
    window.addEventListener('clover:pregunta', nueva);
    return () => window.removeEventListener('clover:pregunta', nueva);
  }, [c, filtro]);

  return (
    <div className="cw-c7 cw-f3-pila cw-f3-pila--5">
      <div className="cw-f3-titulo-dato">
        <h1 className="cl-h1">Preguntas</h1>
        {total > 0 && <span className="cl-dato cl-texto-2">{miles(total)} preguntas</span>}
      </div>
      <div className="cl-chips" role="group" aria-label="Filtrar preguntas">
        {FILTROS.map((f) => (
          <button key={f.id} type="button" className="cl-chip" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
            {f.texto}
          </button>
        ))}
      </div>
      <div style={{ marginTop: 8 }}>
        {c.estado === 'cargando' && <EsqueletoPreguntas />}
        {c.estado === 'error' && <ErrorCarga titulo="No pudimos cargar las preguntas." alReintentar={c.recargar} />}
        {c.estado === 'listo' && lista.length === 0 && (
          <div className="cl-estado" style={{ padding: '64px 24px' }}>
            <span className="cl-icono-caja cl-icono-caja--l">
              <Icono nombre="preguntar" />
            </span>
            {filtro === 'sin_responder' && demo !== 'vacio' ? (
              <h2 className="cl-estado__titulo">Todas las preguntas tienen respuesta.</h2>
            ) : (
              <>
                <h2 className="cl-estado__titulo">Todavía no hay preguntas</h2>
                <p className="cl-estado__texto" style={{ maxWidth: 420 }}>
                  Pregunta lo que necesites saber del premio, la entrega o el sorteo. El rifador responde aquí, a la vista de todos.
                </p>
              </>
            )}
          </div>
        )}
        {c.estado === 'listo' && lista.length > 0 && (
          <>
            <div className="cw-f3-preguntas" role="feed" aria-label="Preguntas" aria-busy={false}>
              {lista.map((p, i) =>
                p.oculta ? (
                  <div key={p.id} className="cw-f3-oculta" role="article" aria-posinset={i + 1} aria-setsize={total}>
                    <Icono nombre="ojo-tachado" />
                    <span className="cl-cuerpo">Ocultamos esta pregunta porque incumplía las reglas.</span>
                  </div>
                ) : (
                  <article key={p.id} className="cw-f3-pregunta" aria-posinset={i + 1} aria-setsize={total} aria-label={`Pregunta de ${p.alias}`}>
                    <div className="cw-f3-pregunta__cabeza">
                      <span className="cl-avatar cl-avatar--s" aria-hidden="true">
                        {iniciales(p.alias)}
                      </span>
                      <Link href={`/compradores/${encodeURIComponent(p.alias)}`}>{p.alias}</Link>
                      <time className="cw-f3-hora" dateTime={p.fecha}>
                        {fecha(p.fecha)}
                      </time>
                      <MenuMas opciones={[{ texto: 'Reportar pregunta', alElegir: () => reportar('pregunta', p.id) }]} />
                    </div>
                    <p className="cl-cuerpo">{p.texto}</p>
                    {p.respuesta ? (
                      <div
                        className="cw-f3-respuesta"
                        role="group"
                        aria-label={p.respuesta.automatica ? 'Respuesta automática' : `Respuesta de ${rifador?.nombre ?? 'el rifador'}, Rifador`}
                      >
                        <div className="cw-f3-respuesta__cabeza">
                          <span className="cl-avatar cl-avatar--rifador cw-f3-avatar-24" aria-hidden="true">
                            {iniciales(rifador?.nombre ?? '')}
                          </span>
                          {rifador && <Link href={`/rifadores/${rifador.id}`}>{rifador.nombre}</Link>}
                          {rifador?.verificado && <Insignia />}
                          {p.respuesta.automatica ? (
                            <span className="cl-etiqueta">Respuesta automática</span>
                          ) : (
                            <span className="cl-etiqueta cw-f3-etiqueta--contorno">Rifador</span>
                          )}
                          <time className="cw-f3-hora" dateTime={p.respuesta.fecha}>
                            {fecha(p.respuesta.fecha)}
                          </time>
                        </div>
                        <p className="cl-cuerpo">{p.respuesta.texto}</p>
                        {p.respuesta.automatica && <p className="cl-pie cl-texto-2">La escribió el sistema con los datos de la rifa.</p>}
                      </div>
                    ) : (
                      <p className="cl-pie cl-texto-2" style={{ paddingLeft: 44 }}>
                        Sin respuesta todavía
                      </p>
                    )}
                  </article>
                ),
              )}
            </div>
            {filtro === 'recientes' && !sinMas && lista.length < total && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 32 }}>
                <button
                  type="button"
                  className="cl-btn cl-btn--secundario"
                  onClick={() => {
                    c.recargar();
                    setSinMas(true);
                  }}
                >
                  Cargar más preguntas
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Lateral({ rifa }: { rifa: Rifa }) {
  return (
    <>
      <Link className="cw-f3-compacta cw-f3-compacta--72" href={`/rifas/${rifa.id}`}>
        <Foto />
        <div className="cw-f3-pila" style={{ gap: 4 }}>
          <p className="cl-cuerpo-fuerte">{rifa.nombre}</p>
          <p className="cl-dato">
            {pesos(rifa.precioBoleto)} · {miles(rifa.cantidadBoletos)} boletos · Sorteo {fecha(rifa.fechaSorteo)}
          </p>
          <span className="cl-btn cl-btn--texto cw-f3-plano" style={{ alignSelf: 'flex-start' }}>
            Ver la rifa
          </span>
        </div>
        <span />
      </Link>
      <div className="cw-f3-caja-gris">
        <p className="cw-f3-fila">
          <Icono nombre="preguntar" />
          <b className="cl-cuerpo-fuerte">Antes de preguntar</b>
        </p>
        <ul className="cl-cuerpo">
          <li>Pregunta sobre el premio, la entrega o el sorteo.</li>
          <li>Tu pregunta y la respuesta las ve todo el mundo.</li>
          <li>No escribas teléfonos, correos ni enlaces de pago: los ocultamos.</li>
          <li>Nada de insultos ni ventas. Las preguntas que incumplan se ocultan.</li>
        </ul>
      </div>
      {rifa.estado === 'en_venta' ? (
        <Redactor rifa={rifa} />
      ) : (
        <p className="cw-f3-redactor cl-cuerpo cl-texto-2">Las preguntas se cerraron con las ventas.</p>
      )}
    </>
  );
}

function Redactor({ rifa }: { rifa: Rifa }) {
  const repo = useRepositorio();
  const router = useRouter();
  const { comprador } = useSesion();
  const id = useId();
  // El texto se conserva al ir a ingresar y volver.
  const [texto, setTexto] = useState(() => {
    try {
      return window.sessionStorage.getItem(`${BORRADOR}-${rifa.id}`) ?? '';
    } catch {
      return '';
    }
  });
  const [publicando, setPublicando] = useState(false);
  const [errorPublicar, setErrorPublicar] = useState(false);


  const conDatos = pareceTelefono(texto) || pareceEnlace(texto) || /\S+@\S+\.\S+/.test(texto);
  const listo = texto.trim().length >= MINIMO && !conDatos && !publicando;

  const pedirIngreso = () => {
    try {
      window.sessionStorage.setItem(`${BORRADOR}-${rifa.id}`, texto);
    } catch {
      /* sin almacenamiento */
    }
    router.push(`/ingresar?volver=${encodeURIComponent(`/rifas/${rifa.id}/preguntas`)}`);
  };

  const publicar = async () => {
    if (!comprador) return pedirIngreso();
    if (!listo) return;
    setPublicando(true);
    setErrorPublicar(false);
    try {
      const p = await repo.preguntar(rifa.id, texto);
      window.dispatchEvent(new CustomEvent('clover:pregunta', { detail: p }));
      setTexto('');
      try {
        window.sessionStorage.removeItem(`${BORRADOR}-${rifa.id}`);
      } catch {
        /* sin almacenamiento */
      }
      avisar('Publicamos tu pregunta. Te avisamos cuando el rifador responda.');
    } catch {
      setErrorPublicar(true);
    } finally {
      setPublicando(false);
    }
  };

  return (
    <form
      className="cw-f3-redactor"
      aria-label="Tu pregunta"
      onSubmit={(e) => {
        e.preventDefault();
        void publicar();
      }}
    >
      <h2 className="cl-h3">Tu pregunta</h2>
      {errorPublicar && (
        <div className="cl-aviso cl-aviso--alerta" role="alert">
          <Icono nombre="alerta" />
          <p className="cl-cuerpo">No pudimos publicar tu pregunta. Intenta de nuevo.</p>
        </div>
      )}
      <div className={`cl-campo${conDatos ? ' is-error' : ''}`}>
        <label className="cl-campo__etiqueta" htmlFor={id}>
          Pregunta
        </label>
        <div className="cl-entrada">
          <textarea
            id={id}
            rows={4}
            maxLength={MAXIMO}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onFocus={() => {
              if (!comprador) pedirIngreso();
            }}
            placeholder="Escribe tu pregunta sobre el premio, la entrega o el sorteo"
            aria-describedby={`${id}-ayuda${conDatos ? ` ${id}-error` : ''}`}
            aria-invalid={conDatos || undefined}
          />
        </div>
        {conDatos && (
          <p className="cl-campo__error" id={`${id}-error`}>
            <Icono nombre="alerta" tam={16} />
            Quita el teléfono, correo o enlace para publicar. Aquí no se comparten datos de contacto ni de pago.
          </p>
        )}
        <div className="cw-f3-fila cw-f3-fila--entre">
          <span className="cl-campo__ayuda" id={`${id}-ayuda`}>
            Se publica con tu alias, {comprador?.alias ?? 'tu alias'}.
          </span>
          <span className="cl-pie cl-mono cl-texto-2">
            {texto.length}/{MAXIMO}
          </span>
        </div>
      </div>
      <button className="cl-btn" type="submit" disabled={!listo && Boolean(comprador)}>
        {publicando ? 'Publicando…' : 'Preguntar'}
      </button>
    </form>
  );
}

function EsqueletoPreguntas() {
  return (
    <Cargando etiqueta="Cargando preguntas">
      <div className="cw-f3-preguntas">
        {[0, 1, 2].map((i) => (
          <div key={i} className="cw-f3-pregunta">
            <div className="cw-f3-pregunta__cabeza">
              <span className="cl-esqueleto" style={{ width: 32, height: 32, borderRadius: '50%' }} />
              <Esqueleto ancho={96} />
            </div>
            <Esqueleto ancho="90%" />
            <div className="cw-f3-respuesta">
              <Esqueleto ancho={180} />
              <Esqueleto ancho="80%" />
            </div>
          </div>
        ))}
      </div>
    </Cargando>
  );
}
