'use client';

/** C20 · Preguntas de la rifa (`/rifas/[rifa]/preguntas`). */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AreaTexto, Campo, Chip } from '@clover/ui-web';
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
import { Cargando, Icono, Marco, Migas, Pagina } from '@/locales';
import { useMedia } from '@/locales/f1/comun';
import { PreguntarCelular, PreguntasCelular } from '@/locales/f1/preguntas-celular';
import { EstadoCentrado, EstadoErrorCarga, FotoRifa } from '@/locales/kit';
import { Av, Avisos, avisar, Insignia, MenuMas, Modal, Sello } from '@/locales/f3/comunes';
import { NotaPerfil } from '@/locales/f3/perfil-publico';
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
  const celular = useMedia('(max-width:767px)');

  return (
    <Marco activa="rifas" pie={!celular} sinPestanas={celular} celular={{ titulo: 'Preguntas', atras: `/rifas/${id}` }}>
      {celular ? (
        <Lista celular rifaId={id} rifa={datos?.rifa} rifador={datos?.rifador} />
      ) : (
      <Pagina>
        <Migas pasos={[{ texto: 'Rifas', href: '/rifas' }, { texto: datos?.rifa.nombre ?? 'La rifa', href: `/rifas/${id}` }, { texto: 'Preguntas' }]} />
        <div className="cw-p-preguntas">
          <Lista rifaId={id} rifa={datos?.rifa} rifador={datos?.rifador} />
          <aside aria-label="La rifa">
            {datos ? <Lateral rifa={datos.rifa} rifador={datos.rifador} /> : ficha.estado === 'error' ? null : <span className="cl-esqueleto cw-p-esq-alto" />}
          </aside>
        </div>
      </Pagina>
      )}
      <DialogoReportar rifaId={id} />
      <Avisos />
    </Marco>
  );
}

function Lista({ rifaId, rifa, rifador, celular }: { celular?: boolean; rifaId: string; rifa?: Rifa; rifador?: Rifador }) {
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

  if (celular)
    return (
      <>
        <PreguntasCelular
          rifa={rifa}
          rifador={rifador}
          total={total}
          filtros={FILTROS}
          filtro={filtro}
          alFiltrar={setFiltro}
          lista={lista}
          cargando={c.estado === 'cargando'}
          error={c.estado === 'error'}
          alReintentar={c.recargar}
          alReportar={(p) => reportar('pregunta', p)}
        />
        {rifa && <Preguntar celular rifa={rifa} />}
      </>
    );

  return (
    <div>
      <div className="cw-encabezado">
        <div className="cw-encabezado__texto">
          <h1>{total > 0 ? `${miles(total)} ${total === 1 ? 'pregunta' : 'preguntas'}` : 'Preguntas'}</h1>
          <p>Las ve todo el mundo y las responde el rifador.</p>
        </div>
        {rifa && <Preguntar rifa={rifa} />}
      </div>
      <div className="cl-chips cw-p-chips" role="group" aria-label="Filtrar preguntas">
        {FILTROS.map((f) => (
          <Chip key={f.id} seleccionado={filtro === f.id} alPresionar={() => setFiltro(f.id)}>
            {f.texto}
          </Chip>
        ))}
      </div>
      {c.estado === 'cargando' && (
        <Cargando etiqueta="Cargando preguntas">
          <div className="cw-p-feed">
            {[0, 1, 2].map((i) => (
              <span key={i} className="cl-esqueleto cw-p-esq-bloque" />
            ))}
          </div>
        </Cargando>
      )}
      {c.estado === 'error' && <EstadoErrorCarga nivel={2} titulo="No cargaron las preguntas" alReintentar={c.recargar} />}
      {c.estado === 'listo' &&
        lista.length === 0 &&
        (filtro === 'sin_responder' && demo !== 'vacio' ? (
          <EstadoCentrado nivel={2} tono="exito" icono="check" titulo="Todo está respondido" texto="Si te queda una duda, pregunta." />
        ) : filtro === 'respondidas' && demo !== 'vacio' ? (
          <EstadoCentrado nivel={2} icono="preguntar" titulo="Todavía no hay respuestas" texto="Aquí verás lo que conteste el rifador." />
        ) : (
          <EstadoCentrado
            nivel={2}
            icono="preguntar"
            titulo="Todavía no hay preguntas"
            texto="Pregunta lo que necesites saber del premio, la entrega o el sorteo. El rifador responde aquí, a la vista de todos."
          />
        ))}
      {c.estado === 'listo' && lista.length > 0 && (
        <>
          <div className="cw-p-feed" role="feed" aria-label="Preguntas" aria-busy={false}>
            {lista.map((p, i) =>
              p.oculta ? (
                <p key={p.id} className="cw-p-oculta" role="article" aria-posinset={i + 1} aria-setsize={total}>
                  Ocultamos esta pregunta porque incumplía las reglas.
                </p>
              ) : (
                <article key={p.id} className="cw-p-pregunta" aria-posinset={i + 1} aria-setsize={total} aria-label={`Pregunta de ${p.alias}`}>
                  <div className="cw-p-pregunta__cabeza">
                    <Av nombre={p.alias} tam={36} imagen={p.foto ?? null} />
                    <p>
                      <Link href={`/compradores/${encodeURIComponent(p.alias)}`}>{p.alias}</Link> · <time dateTime={p.fecha}>{fecha(p.fecha)}</time>
                    </p>
                    <MenuMas opciones={[{ texto: 'Reportar pregunta', icono: 'reportar', alElegir: () => reportar('pregunta', p.id) }]} />
                  </div>
                  <h2>{p.texto}</h2>
                  {p.respuesta ? (
                    <div
                      className={`cw-p-respuesta${p.respuesta.automatica ? '' : ' is-rifador'}`}
                      role="group"
                      aria-label={p.respuesta.automatica ? 'Respuesta automática' : `Respuesta de ${rifador?.nombre ?? 'el rifador'}, Rifador`}
                    >
                      <div className="cw-p-respuesta__cabeza">
                        {rifador?.verificado && <Insignia />}
                        {rifador && <Link href={`/rifadores/${rifador.id}`}>{rifador.nombre}</Link>}
                        <time dateTime={p.respuesta.fecha}>{fecha(p.respuesta.fecha)}</time>
                        {p.respuesta.automatica && <span className="cw-p-etiqueta">Automática</span>}
                      </div>
                      <p>{p.respuesta.texto}</p>
                      {p.respuesta.automatica && <small>La escribió el sistema con los datos de la rifa.</small>}
                    </div>
                  ) : (
                    <span className="cw-p-etiqueta">
                      <Icono nombre="reloj" tam={16} />
                      Sin respuesta todavía
                    </span>
                  )}
                </article>
              ),
            )}
          </div>
          {filtro === 'recientes' && !sinMas && lista.length < total && (
            <button
              type="button"
              className="cl-btn cl-btn--secundario cw-p-mas"
              onClick={() => {
                c.recargar();
                setSinMas(true);
              }}
            >
              <Icono nombre="abajo" tam={20} />
              Ver más preguntas
            </button>
          )}
        </>
      )}
    </div>
  );
}

function Lateral({ rifa, rifador }: { rifa: Rifa; rifador: Rifador }) {
  const enVenta = rifa.estado === 'en_venta';
  return (
    <>
      <div className="cw-p-rifa">
        <Link href={`/rifas/${rifa.id}`} className="cw-p-rifa__foto" tabIndex={-1} aria-hidden="true">
          <FotoRifa rifa={rifa} />
        </Link>
        <Sello rifa={rifa} />
        <h2>
          <Link href={`/rifas/${rifa.id}`}>{rifa.nombre}</Link>
        </h2>
        <p>{rifador.nombre}</p>
        <dl>
          <div>
            <dt>Boleto</dt>
            <dd>{pesos(rifa.precioBoleto, rifa.moneda)}</dd>
          </div>
          <div>
            <dt>{enVenta ? 'Sortea el' : 'Sorteo'}</dt>
            <dd>{fecha(rifa.fechaSorteo)}</dd>
          </div>
        </dl>
        {enVenta ? (
          <Link className="cl-btn cl-btn--compra cl-btn--bloque" href={`/rifas/${rifa.id}/numeros`}>
            Elegir números
          </Link>
        ) : (
          <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={`/rifas/${rifa.id}`}>
            Ver la rifa
          </Link>
        )}
      </div>
      <NotaPerfil icono="info">No escribas teléfonos, correos ni enlaces de pago: los ocultamos.</NotaPerfil>
    </>
  );
}

/** «Hacer una pregunta»: abre el diálogo para escribirla. Sin sesión, guarda lo escrito y pide ingresar. */
function Preguntar({ rifa, celular }: { rifa: Rifa; celular?: boolean }) {
  const repo = useRepositorio();
  const router = useRouter();
  const { comprador } = useSesion();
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
  // Si dejó una pregunta a medias para ingresar, el diálogo se abre solo al volver.
  const [abierto, setAbierto] = useState(() => texto !== '');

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
      setAbierto(false);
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

  if (celular)
    return (
      <PreguntarCelular
        cerrada={rifa.estado !== 'en_venta'}
        abierto={abierto}
        alAbrir={() => (comprador ? setAbierto(true) : pedirIngreso())}
        alCerrar={() => setAbierto(false)}
        texto={texto}
        alEscribir={(v) => {
          setTexto(v);
          setErrorPublicar(false);
        }}
        maximo={MAXIMO}
        alias={comprador?.alias ?? 'tu alias'}
        conDatos={conDatos}
        listo={listo}
        publicando={publicando}
        error={errorPublicar}
        alPublicar={() => void publicar()}
      />
    );

  if (rifa.estado !== 'en_venta') return <p className="cw-p-cerradas">Las preguntas se cerraron con las ventas.</p>;

  return (
    <>
      <button type="button" className="cl-btn" onClick={() => (comprador ? setAbierto(true) : pedirIngreso())}>
        Hacer una pregunta
      </button>
      <Modal
        abierto={abierto}
        alCerrar={() => setAbierto(false)}
        titulo="Haz tu pregunta"
        ancho={540}
        pie={
          <button className="cl-btn cl-btn--bloque" type="button" disabled={!listo && Boolean(comprador)} onClick={() => void publicar()}>
            {publicando ? 'Publicando…' : 'Preguntar'}
          </button>
        }
      >
        {errorPublicar && (
          <p className="cl-campo__error cw-p-abajo" role="alert">
            <Icono nombre="alerta" tam={16} />
            No pudimos publicar tu pregunta. Intenta de nuevo.
          </p>
        )}
        <Campo
          etiqueta="Pregunta"
          ayuda={`Se publica con tu alias, ${comprador?.alias ?? 'tu alias'}.`}
          {...(conDatos ? { error: 'Quita el teléfono, correo o enlace para publicar. Aquí no se comparten datos de contacto ni de pago.' } : {})}
        >
          <AreaTexto filas={4} maxLength={MAXIMO} valor={texto} alCambiar={setTexto} placeholder="Sobre el premio, la entrega o el sorteo" />
        </Campo>
        <p className="cw-m-letra cw-p-contador">
          {texto.length}/{MAXIMO}
        </p>
        <ul className="cw-p-reglas">
          <li>Tu pregunta y la respuesta las ve todo el mundo.</li>
          <li>No escribas teléfonos, correos ni enlaces de pago: los ocultamos.</li>
          <li>Nada de insultos ni ventas. Las preguntas que incumplan se ocultan.</li>
        </ul>
      </Modal>
    </>
  );
}
