'use client';

/** C19 · Perfil del rifador (`/rifadores/[rifador]`). */
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { fecha, miles, nombreLoteria, type Rifa, type RifaPasada, type Rifador, type Video } from '@clover/datos-compradores';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Cargando, Esqueleto, ErrorCarga, Icono, Marco, Pagina, Responsable, Vacio, type Pestana } from '@/locales';
import { Avisos, avisar, compartir, Confirmar, Foto, Insignia, MenuMas, Modal, TarjetaRifa } from '@/locales/f3/comunes';
import { DialogoReportar, useReportar } from '@/locales/f3/reportar';
import { entregaDe } from '@/locales/f3/brechas';

interface DatosPerfil {
  rifador: Rifador;
  activas: Rifa[];
  pasadas: RifaPasada[];
  videos: Video[];
}

function origen(desde: string | null): Pestana {
  return desde === 'descubrir' || desde === 'mensajes' ? desde : 'rifas';
}

export default function PerfilRifador() {
  const { rifador: id } = useParams<{ rifador: string }>();
  const params = useSearchParams();
  const demo = useDemo();
  const activa = origen(params.get('desde'));
  const c = useConsulta<DatosPerfil>(
    async (repo) => {
      const [rifador, rifas, videos] = await Promise.all([repo.rifador(id), repo.rifasDeRifador(id), repo.videosDeRifador(id)]);
      return { rifador, activas: rifas.activas, pasadas: rifas.pasadas, videos };
    },
    [id],
  );

  return (
    <Marco activa={activa} pie celular={{ titulo: c.datos?.rifador.nombre ?? '', atras: () => window.history.back() }}>
      <Pagina className="cw-f3">
        {c.estado === 'cargando' && <EsqueletoPerfil />}
        {c.estado === 'error' && <ErrorCarga titulo="No pudimos cargar este perfil." alReintentar={c.recargar} />}
        {c.estado === 'listo' && <Perfil datos={c.datos} vacio={demo === 'vacio'} />}
      </Pagina>
      <DialogoReportar />
      <Avisos />
    </Marco>
  );
}

function Perfil({ datos, vacio }: { datos: DatosPerfil; vacio: boolean }) {
  const { rifador } = datos;
  const activas = vacio ? [] : datos.activas;
  const pasadas = vacio ? [] : datos.pasadas;
  const videos = vacio ? [] : datos.videos;
  const repo = useRepositorio();
  const router = useRouter();
  const reportar = useReportar();
  const { comprador, refrescar } = useSesion();
  const volver = `/ingresar?volver=${encodeURIComponent(`/rifadores/${rifador.id}`)}`;

  const [siguiendoElegido, setSiguiendo] = useState<boolean | null>(null);
  const [seguidores, setSeguidores] = useState(rifador.seguidores);
  const [verMas, setVerMas] = useState(false);
  const [queRevisamos, setQueRevisamos] = useState(false);
  const [dejar, setDejar] = useState(false);
  const [bloquear, setBloquear] = useState(false);
  const [bloqueadoElegido, setBloqueado] = useState<boolean | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const priv = useConsulta(async (r) => (comprador ? r.privacidad() : null), [comprador?.id]);
  // Lo que dicen los datos, hasta que la persona cambie algo aquí.
  const siguiendo = siguiendoElegido ?? Boolean(comprador?.siguiendo.includes(rifador.id));
  const bloqueado = bloqueadoElegido ?? Boolean(priv.datos?.bloqueados.some((b) => b.id === rifador.id));

  const seguir = async (si: boolean) => {
    if (!comprador) return router.push(volver);
    setOcupado(true);
    try {
      await repo.seguir(rifador.id, si);
      setSiguiendo(si);
      setSeguidores((n) => n + (si ? 1 : -1));
      if (si) avisar(`Ahora sigues a ${rifador.nombre}`);
      void refrescar();
    } catch {
      avisar('No pudimos guardar el cambio. Intenta de nuevo.', 'error');
    } finally {
      setOcupado(false);
      setDejar(false);
    }
  };

  const escribirle = async () => {
    if (!comprador) return router.push(volver);
    const lista = await repo.conversaciones().catch(() => []);
    const conv = lista.find((x) => x.tipo === 'rifador' && x.contraparteId === rifador.id);
    router.push(conv ? `/mensajes/${conv.id}` : `/mensajes/nueva?rifador=${rifador.id}`);
  };

  const desbloquear = async () => {
    await repo.desbloquear(rifador.id);
    setBloqueado(false);
    avisar(`Desbloqueaste a ${rifador.nombre}.`);
  };

  const sinEntregas = pasadas.filter((p) => p.premioEntregado).length === 0;
  const cifra = (n: number) => (sinEntregas && vacio ? '0' : miles(n));

  return (
    <>
      <section className="cw-reticula cw-f3-cabeza">
        <div className="cw-c8 cw-f3-identidad">
          <span className="cl-avatar cl-avatar--rifador cw-f3-avatar-120" aria-hidden="true">
            {rifador.iniciales}
          </span>
          <div className="cw-f3-identidad__texto">
            <h1 className="cl-h2 cw-f3-nombre">
              {rifador.nombre}
              {rifador.verificado && <Insignia tam={24} />}
            </h1>
            <p className="cl-cuerpo cl-texto-2">{rifador.ciudad}</p>
            <p className="cl-cuerpo cw-f3-descripcion">
              <span className={verMas ? undefined : 'cw-f3-recortada'}>{rifador.descripcion}</span>{' '}
              <button type="button" className="cl-btn cl-btn--texto cw-f3-plano" aria-expanded={verMas} onClick={() => setVerMas((v) => !v)}>
                {verMas ? 'Ver menos' : 'Ver más'}
              </button>
            </p>
          </div>
        </div>
        <div className="cw-c4 cw-f3-acciones">
          <div className="cw-f3-acciones__iconos">
            <button
              type="button"
              className="cl-btn-icono"
              aria-label="Compartir perfil"
              data-tip="Compartir perfil"
              onClick={() => void compartir(`/rifadores/${rifador.id}`, rifador.nombre)}
            >
              <Icono nombre="compartir" />
            </button>
            <MenuMas
              opciones={[
                { texto: 'Compartir perfil', alElegir: () => void compartir(`/rifadores/${rifador.id}`, rifador.nombre) },
                { texto: 'Reportar perfil', alElegir: () => (comprador ? reportar('perfil', rifador.id) : router.push(volver)) },
                { texto: 'Bloquear', alElegir: () => (comprador ? setBloquear(true) : router.push(volver)) },
              ]}
            />
          </div>
          {!bloqueado && (
            <div className="cw-f3-acciones__botones">
              {siguiendo ? (
                <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setDejar(true)} disabled={ocupado}>
                  <Icono nombre="siguiendo" />
                  Siguiendo
                </button>
              ) : (
                <button type="button" className="cl-btn" onClick={() => void seguir(true)} disabled={ocupado}>
                  Seguir
                </button>
              )}
              <button type="button" className={siguiendo ? 'cl-btn' : 'cl-btn cl-btn--secundario'} onClick={() => void escribirle()}>
                Escribirle
              </button>
            </div>
          )}
        </div>
      </section>

      {bloqueado ? (
        <div className="cw-f3-bloqueado">
          <p className="cl-cuerpo">Bloqueaste a {rifador.nombre}. No puede escribirte.</p>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={() => void desbloquear()}>
            Desbloquear
          </button>
        </div>
      ) : (
        <>
          <div className="cw-f3-cifras" role="list">
            <div role="listitem">
              <b>{cifra(rifador.rifasRealizadas)}</b>
              <span>Rifas realizadas</span>
            </div>
            <div role="listitem">
              <b>{cifra(rifador.premiosEntregados)}</b>
              <span>Premios entregados</span>
            </div>
            <div role="listitem">
              <b>{miles(seguidores)}</b>
              <span>Seguidores</span>
            </div>
            <div role="listitem">
              <b>{rifador.enCloverDesde}</b>
              <span>En Clover desde</span>
            </div>
          </div>
          {rifador.verificado && (
            <div className="cw-f3-insignia-fila">
              <Insignia tam={24} decorativo />
              <span className="cl-cuerpo">Rifador verificado por Clover</span>
              <button type="button" className="cl-btn cl-btn--texto" onClick={() => setQueRevisamos(true)}>
                Qué revisamos
              </button>
            </div>
          )}
          <Secciones activas={activas} pasadas={pasadas} videos={videos} sinEntregas={sinEntregas} totalRifas={vacio ? 0 : rifador.rifasRealizadas} totalEntregas={vacio ? 0 : rifador.premiosEntregados} />
        </>
      )}

      <Modal
        abierto={queRevisamos}
        alCerrar={() => setQueRevisamos(false)}
        titulo="Rifador verificado"
        pie={
          <button type="button" className="cl-btn" onClick={() => setQueRevisamos(false)}>
            Entendido
          </button>
        }
      >
        <p className="cl-cuerpo">
          Clover revisó la identidad del representante legal, el registro mercantil y la cuenta bancaria de {rifador.nombre}. La insignia la
          pone Clover; el rifador no puede agregarla ni quitarla.
        </p>
      </Modal>
      <Confirmar
        abierto={dejar}
        alCerrar={() => setDejar(false)}
        titulo={`¿Dejar de seguir a ${rifador.nombre}?`}
        texto="Sus videos nuevos dejarán de aparecer primero en Descubrir."
        confirmar={{ texto: 'Dejar de seguir', alElegir: () => void seguir(false) }}
        ocupado={ocupado}
      />
      <Confirmar
        abierto={bloquear}
        alCerrar={() => setBloquear(false)}
        titulo={`¿Bloquear a ${rifador.nombre}?`}
        texto="No podrá escribirte. No le avisamos."
        confirmar={{
          texto: 'Bloquear',
          alElegir: async () => {
            setBloquear(false);
            await repo.bloquear(rifador.id).catch(() => undefined);
            setBloqueado(true);
            avisar(`Bloqueaste a ${rifador.nombre}.`);
          },
        }}
      />
    </>
  );
}

const SECCIONES = [
  { id: 'rifas', texto: 'Rifas' },
  { id: 'videos', texto: 'Videos' },
  { id: 'entregas', texto: 'Entregas' },
] as const;

function Secciones({
  activas,
  pasadas,
  videos,
  sinEntregas,
  totalRifas,
  totalEntregas,
}: {
  activas: Rifa[];
  pasadas: RifaPasada[];
  videos: Video[];
  sinEntregas: boolean;
  totalRifas: number;
  totalEntregas: number;
}) {
  const [visible, setVisible] = useState<string>('rifas');

  // Las pestañas se marcan solas según la sección visible.
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entradas) => {
        const arriba = entradas.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (arriba) setVisible(arriba.target.id);
      },
      { rootMargin: '-130px 0px -55% 0px' },
    );
    SECCIONES.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, []);

  const entregadas = pasadas.filter((p) => p.premioEntregado);

  return (
    <>
      <nav className="cl-pestanas cw-f3-pestanas cw-f3-pestanas--fijas" aria-label="Secciones del perfil">
        {SECCIONES.map((s) => (
          <a key={s.id} href={`#${s.id}`} aria-current={visible === s.id ? 'true' : undefined} onClick={() => setVisible(s.id)}>
            {s.texto}
          </a>
        ))}
      </nav>

      <section className="cw-f3-seccion cw-f3-ancla" id="rifas" style={{ marginTop: 48 }}>
        <h2 className="cl-h2">Rifas</h2>
        <h3 className="cl-h3">
          Activas · <span className="cw-f3-mono">{activas.length}</span>
        </h3>
        {activas.length > 0 ? (
          <>
            <div className="cw-rejilla-3">
              {activas.map((r) => (
                <TarjetaRifa key={r.id} rifa={r} lineas="tres" conSello />
              ))}
            </div>
            <Responsable className="cw-f3-izq" />
          </>
        ) : (
          <div className="cw-f3-vacio-col">
            <Vacio icono="rifas" titulo="No tiene rifas en venta ahora. Síguelo para enterarte cuando publique la próxima." />
          </div>
        )}
        {pasadas.length > 0 && (
          <>
            <div className="cw-f3-seccion__titulo" style={{ marginTop: 32 }}>
              <h3 className="cl-h3">
                Pasadas · <span className="cw-f3-mono">{Math.max(totalRifas, pasadas.length)}</span>
              </h3>
              <Link className="cl-btn cl-btn--texto" href="/rifas">
                Ver las {Math.max(totalRifas, pasadas.length)} rifas
              </Link>
            </div>
            <div className="cw-rejilla-3">
              {pasadas.slice(0, 3).map((p) => (
                <Link key={p.id} className="cw-f3-tarjeta" href={`/rifas/${p.id}`}>
                  <Foto nota="Foto del premio" tam={48} className="cl-foto--4x3" />
                  <div className="cw-f3-tarjeta__cuerpo">
                    <p className="cl-cuerpo-fuerte">{p.nombre}</p>
                    <p className="cl-dato cl-texto-2">
                      Sorteo {fecha(p.fechaSorteo)} · {nombreLoteria(p.loteria)}
                    </p>
                    <p className="cl-cuerpo">
                      Ganó el <span className="cw-f3-mono">{p.numeroGanador}</span>
                    </p>
                    {p.premioEntregado && (
                      <span className="cl-etiqueta cw-f3-etiqueta--contorno" style={{ alignSelf: 'flex-start' }}>
                        Premio entregado
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </section>

      {videos.length > 0 && (
        <section className="cw-f3-seccion cw-f3-ancla" id="videos" style={{ marginTop: 64 }}>
          <h2 className="cl-h2">Videos</h2>
          <p className="cl-cuerpo cl-texto-2">Videos de la rifa en venta</p>
          <ul className="cw-f3-videos" aria-label="Videos de la rifa en venta">
            {videos.map((v) => (
              <li key={v.id}>
                <Link className="cw-f3-video" href={`/descubrir?v=${v.id}`}>
                  <div className="cl-foto">
                    <span className="cw-f3-video__play">
                      <Icono nombre="reproducir" />
                    </span>
                    <span className="cw-f3-video__vistas">{miles(v.vistas)} vistas</span>
                  </div>
                  <span className="cl-cuerpo">{v.titulo}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="cw-f3-seccion cw-f3-ancla" id="entregas" style={{ marginTop: 64 }}>
        <div className="cw-f3-seccion__titulo">
          <h2 className="cl-h2">Entregas</h2>
          {!sinEntregas && (
            <Link className="cl-btn cl-btn--texto" href="#entregas">
              Ver las {Math.max(totalEntregas, entregadas.length)} entregas
            </Link>
          )}
        </div>
        {sinEntregas ? (
          <div className="cw-f3-vacio-col">
            <Vacio icono="entregas" titulo="Todavía no ha entregado premios en Clover. Aquí verás cada entrega con su acta." />
          </div>
        ) : (
          <>
            <div className="cw-rejilla-3">
              {entregadas.slice(0, 3).map((p) => {
                const e = entregaDe(p.id);
                return (
                  <article key={p.id} className="cw-f3-tarjeta cw-f3-entrega">
                    <Foto nota="Foto de la entrega" tam={48} className="cl-foto--16x9" />
                    <div className="cw-f3-tarjeta__cuerpo">
                      <p className="cl-cuerpo-fuerte">{p.nombre}</p>
                      <div className="cw-f3-lineas">
                        <span>Boleto ganador {p.numeroGanador}</span>
                        <span>
                          Sorteo {fecha(p.fechaSorteo)} · {nombreLoteria(p.loteria)}
                        </span>
                        {e && (
                          <span>
                            Entregada el {e.fecha} · {e.ciudad}
                          </span>
                        )}
                      </div>
                      <div className="cl-grupo-botones" style={{ gap: 16, marginTop: 4 }}>
                        <a className="cl-btn cl-btn--texto cw-f3-plano" href={`/actas/${p.id}.pdf`} target="_blank" rel="noopener noreferrer">
                          Ver el acta de entrega
                        </a>
                        <Link className="cl-btn cl-btn--texto cw-f3-plano" href={`/rifas/${p.id}`}>
                          Ver el resultado oficial
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            <p className="cl-pie cl-texto-2">Mostramos el número ganador, no el nombre de quien ganó.</p>
          </>
        )}
      </section>
    </>
  );
}

function EsqueletoPerfil() {
  return (
    <Cargando etiqueta="Cargando perfil">
      <section className="cw-reticula cw-f3-cabeza">
        <div className="cw-c8 cw-f3-identidad">
          <span className="cl-esqueleto cw-f3-esq-circulo" />
          <div className="cw-f3-identidad__texto" style={{ width: 588, maxWidth: '100%', gap: 16, paddingTop: 16 }}>
            <Esqueleto alto={28} ancho="60%" />
            <Esqueleto ancho="20%" />
            <Esqueleto ancho="100%" />
            <Esqueleto ancho="75%" />
          </div>
        </div>
        <div className="cw-c4 cw-f3-acciones" style={{ paddingTop: 72 }}>
          <div className="cw-f3-acciones__botones">
            <span className="cl-esqueleto cw-f3-esq-boton" />
            <span className="cl-esqueleto cw-f3-esq-boton" />
          </div>
        </div>
      </section>
      <div className="cw-f3-cifras">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <Esqueleto alto={28} ancho={72} />
            <Esqueleto ancho={120} />
          </div>
        ))}
      </div>
      <div className="cw-f3-pestanas" style={{ display: 'flex', gap: 24, height: 48, alignItems: 'center', borderBottom: '1px solid var(--cl-linea)' }}>
        <Esqueleto ancho={64} />
        <Esqueleto ancho={64} />
        <Esqueleto ancho={64} />
      </div>
      <div className="cw-rejilla-3" style={{ marginTop: 48 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="cw-f3-tarjeta" aria-hidden="true">
            <span className="cl-esqueleto cw-f3-esq-foto" />
            <div className="cw-f3-tarjeta__cuerpo">
              <span className="cl-esqueleto cl-esqueleto--titulo" />
              <Esqueleto ancho="60%" />
              <Esqueleto ancho="80%" />
            </div>
          </div>
        ))}
      </div>
    </Cargando>
  );
}
