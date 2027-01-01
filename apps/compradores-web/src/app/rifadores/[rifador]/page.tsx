'use client';

/** C19 · Perfil del rifador (`/rifadores/[rifador]`). */
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { ErrorDatos, fecha, miles, type EntregaRifador, type Rifa, type RifaPasada, type Rifador, type Video } from '@clover/datos-compradores';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Pestanas } from '@clover/ui-web';
import { Icono, Marco, Migas, Pagina, type Pestana } from '@/locales';
import { EstadoCentrado, EstadoErrorCarga, FotoRifa, TarjetaDeRifa } from '@/locales/kit';
import { Av, Avisos, avisar, compartir, Confirmar, conPunto, Insignia, MenuMas, Modal } from '@/locales/f3/comunes';
import { CabezaPerfil, EsqueletoPerfil, FilaPerfil, PerfilBloqueado } from '@/locales/f3/perfil-publico';
import { useCelular } from '@/locales/f3/celular';
import { FilasRevision, MarcoPerfil, PerfilCargando, PerfilNoCargo, PerfilNoEsta, RifadorCelular, SeccionesRifador } from '@/locales/f3/perfiles-celular';
import { DialogoReportar, useReportar } from '@/locales/f3/reportar';
import { EnlaceDocumento } from '@/datos/documentos';

interface DatosPerfil {
  rifador: Rifador;
  activas: Rifa[];
  pasadas: RifaPasada[];
  videos: Video[];
  entregas: EntregaRifador[];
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
      const [rifador, rifas, videos, entregas] = await Promise.all([
        repo.rifador(id),
        repo.rifasDeRifador(id),
        repo.videosDeRifador(id),
        repo.entregasDeRifador(id).catch(() => []),
      ]);
      return { rifador, activas: rifas.activas, pasadas: rifas.pasadas, videos, entregas };
    },
    [id],
  );

  if (useCelular()) {
    if (c.estado === 'listo') return <Perfil datos={c.datos} vacio={demo === 'vacio'} enCelular={activa} />;
    const noEsta = c.estado === 'error' && c.error instanceof ErrorDatos && c.error.codigo === 'no_encontrado';
    return (
      <MarcoPerfil activa={activa} respaldo={`/${activa}`}>
        {c.estado === 'cargando' ? <PerfilCargando /> : noEsta ? <PerfilNoEsta texto="El rifador cerró su cuenta en Clover." /> : <PerfilNoCargo alReintentar={c.recargar} />}
      </MarcoPerfil>
    );
  }

  return (
    <Marco activa={activa} pie celular={{ titulo: 'Rifador', atras: () => window.history.back() }}>
      <Pagina className="cw-llena">
        <Migas
          pasos={[
            { texto: activa === 'descubrir' ? 'Descubrir' : activa === 'mensajes' ? 'Mensajes' : 'Rifas', href: `/${activa}` },
            { texto: c.datos?.rifador.nombre ?? 'Rifador' },
          ]}
        />
        {c.estado === 'cargando' && (
          <EsqueletoPerfil>
            <span className="cl-esqueleto cw-p-esq-destacada" />
          </EsqueletoPerfil>
        )}
        {c.estado === 'error' && <EstadoErrorCarga titulo="No cargó este perfil" alReintentar={c.recargar} />}
        {c.estado === 'listo' && <Perfil datos={c.datos} vacio={demo === 'vacio'} />}
      </Pagina>
      <DialogoReportar />
      <Avisos />
    </Marco>
  );
}

function Perfil({ datos, vacio, enCelular }: { datos: DatosPerfil; vacio: boolean; /** Pestaña de la que se llegó: con ella sale la versión de la app. */ enCelular?: Pestana }) {
  const { rifador } = datos;
  const activas = vacio ? [] : datos.activas;
  const pasadas = vacio ? [] : datos.pasadas;
  const videos = vacio ? [] : datos.videos;
  const entregas = vacio ? [] : datos.entregas;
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
  const [preguntaDesbloquear, setPreguntaDesbloquear] = useState(false);
  const [bloqueadoElegido, setBloqueado] = useState<boolean | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const priv = useConsulta(async (r) => (comprador ? r.privacidad() : null), [comprador?.id]);
  // Lo que dicen los datos, hasta que la persona cambie algo aquí.
  const siguiendo = siguiendoElegido ?? rifador.loSigo ?? Boolean(comprador?.siguiendo.includes(rifador.id));
  const bloqueado = bloqueadoElegido ?? Boolean(priv.datos?.bloqueados.some((b) => b.id === rifador.id));

  const seguir = async (si: boolean) => {
    setOcupado(true);
    try {
      await repo.seguir(rifador.id, si);
      setSiguiendo(si);
      setSeguidores((n) => n + (si ? 1 : -1));
      // Sin cuenta, el aviso que sale es el de dónde quedó.
      if (si && comprador) avisar(`Ahora sigues a ${rifador.nombre}`);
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
    avisar(conPunto(`Desbloqueaste a ${rifador.nombre}`));
  };

  const sinEntregas = entregas.length === 0;
  const cifra = (n: number) => (sinEntregas && vacio ? '0' : miles(n));

  const cuenta = (hacer: () => void) => () => (comprador ? hacer() : router.push(volver));

  const capas = (
    <>
      <Modal
        abierto={queRevisamos}
        alCerrar={() => setQueRevisamos(false)}
        titulo="Qué revisamos"
        ancho={520}
        pie={
          <button type="button" className="cl-btn" onClick={() => setQueRevisamos(false)}>
            Entendido
          </button>
        }
      >
        {enCelular ? (
          <FilasRevision filas={QUE_REVISAMOS_APP} />
        ) : (
          <>
            {QUE_REVISAMOS.map((q) => (
              <FilaPerfil key={q.titulo} icono={q.icono} titulo={q.titulo} apoyo={q.apoyo} despues={<Icono nombre="check" tam={20} />} />
            ))}
            <p className="cw-m-letra cw-p-aire">La insignia la pone Clover; el rifador no puede agregarla ni quitarla.</p>
          </>
        )}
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
        texto={enCelular ? 'No podrá escribirte. Tus boletos siguen vigentes y sus rifas se siguen viendo en el catálogo.' : 'No podrá escribirte. No le avisamos.'}
        peligro
        confirmar={{
          texto: 'Bloquear',
          alElegir: async () => {
            setBloquear(false);
            try {
              await repo.bloquear(rifador.id);
              setBloqueado(true);
              if (enCelular) avisar(conPunto(`Bloqueaste a ${rifador.nombre}`));
            } catch {
              avisar('No pudimos bloquear este perfil. Intenta de nuevo.', 'error');
            }
          },
        }}
      />
      <Confirmar
        abierto={preguntaDesbloquear}
        alCerrar={() => setPreguntaDesbloquear(false)}
        titulo={`¿Desbloquear a ${rifador.nombre}?`}
        texto="Podrá volver a escribirte según tu privacidad."
        confirmar={{
          texto: 'Desbloquear',
          alElegir: () => {
            setPreguntaDesbloquear(false);
            void desbloquear();
          },
        }}
      />
    </>
  );

  if (enCelular)
    return (
      <RifadorCelular
        rifador={rifador}
        activa={enCelular}
        seguidores={seguidores}
        siguiendo={siguiendo}
        bloqueado={bloqueado}
        ocupado={ocupado}
        alSeguir={() => void seguir(true)}
        alDejar={() => setDejar(true)}
        alEscribir={() => void escribirle()}
        alCompartir={() => void compartir(`/rifadores/${rifador.id}`, rifador.nombre)}
        alReportar={cuenta(() => reportar('perfil', rifador.id))}
        alBloquear={cuenta(() => setBloquear(true))}
        alDesbloquear={() => setPreguntaDesbloquear(true)}
        alVerRevision={() => setQueRevisamos(true)}
        secciones={<Secciones rifador={rifador} activas={activas} pasadas={pasadas} videos={videos} entregas={entregas} totalRifas={vacio ? 0 : rifador.rifasRealizadas} />}
        capas={capas}
      />
    );

  return (
    <>
      {bloqueado ? (
        <PerfilBloqueado
          avatar={<Av nombre={rifador.nombre} tam={96} rifador siglas={rifador.iniciales} imagen={rifador.foto ?? null} apagado />}
          nombre={rifador.nombre}
          texto={`${conPunto(`Bloqueaste a ${rifador.nombre}`)} No puede escribirte.`}
          alDesbloquear={() => void desbloquear()}
        />
      ) : (
        <>
          <CabezaPerfil
            avatar={<Av nombre={rifador.nombre} tam={120} rifador verificado={rifador.verificado} siglas={rifador.iniciales} imagen={rifador.foto ?? null} />}
            nombre={rifador.nombre}
            lugar={rifador.ciudad}
            descripcion={
              <p className="cw-p-descripcion">
                <span className={verMas ? undefined : 'is-corta'}>{rifador.descripcion}</span>
                {rifador.descripcion.length > 110 && (
                  <button type="button" className="cl-enlace" aria-expanded={verMas} onClick={() => setVerMas((v) => !v)}>
                    {verMas ? 'Ver menos' : 'Ver más'}
                  </button>
                )}
              </p>
            }
            cifras={[
              { valor: cifra(rifador.rifasRealizadas), texto: 'Rifas realizadas' },
              { valor: cifra(rifador.premiosEntregados), texto: 'Premios entregados' },
              ...(rifador.entregasATiempo ? [{ valor: `${miles(rifador.entregasATiempo.cuantos)} de ${miles(rifador.entregasATiempo.total)}`, texto: 'Entregas a tiempo' }] : []),
              ...(rifador.reclamosResueltos ? [{ valor: `${miles(rifador.reclamosResueltos.cuantos)} de ${miles(rifador.reclamosResueltos.total)}`, texto: 'Reclamos resueltos' }] : []),
              { valor: miles(seguidores), texto: 'Seguidores' },
              { valor: rifador.enCloverDesde, texto: 'En Clover desde' },
            ]}
            acciones={
              <>
                <button
                  type="button"
                  className={`cl-btn${siguiendo ? ' cl-btn--secundario' : ''}`}
                  onClick={() => (siguiendo ? setDejar(true) : void seguir(true))}
                  disabled={ocupado}
                >
                  <Icono nombre={siguiendo ? 'siguiendo' : 'seguir'} tam={20} />
                  {siguiendo ? 'Siguiendo' : 'Seguir'}
                </button>
                <button type="button" className="cl-btn cl-btn--secundario" onClick={() => void escribirle()}>
                  <Icono nombre="mensajes" tam={20} />
                  Escribirle
                </button>
                <MenuMas
                  clase="cl-btn cl-btn--secundario"
                  contenido={
                    <>
                      <Icono nombre="mas-opciones" tam={20} />
                      Más opciones
                    </>
                  }
                  opciones={[
                    { texto: 'Compartir perfil', icono: 'compartir', alElegir: () => void compartir(`/rifadores/${rifador.id}`, rifador.nombre) },
                    { texto: 'Reportar perfil', icono: 'reportar', alElegir: cuenta(() => reportar('perfil', rifador.id)) },
                    { texto: 'Bloquear', icono: 'bloquear', alElegir: cuenta(() => setBloquear(true)) },
                  ]}
                />
              </>
            }
          />
          {rifador.verificado && (
            <button type="button" className="cw-p-franja" onClick={() => setQueRevisamos(true)}>
              <Insignia tam={24} decorativo />
              <b>Rifador verificado por Clover</b>
              <span>Mira qué revisamos</span>
              <Icono nombre="adelante" tam={20} />
            </button>
          )}
          <Secciones rifador={rifador} activas={activas} pasadas={pasadas} videos={videos} entregas={entregas} totalRifas={vacio ? 0 : rifador.rifasRealizadas} />
        </>
      )}

      {capas}
    </>
  );
}

const QUE_REVISAMOS: { icono: NombreIcono; titulo: string; apoyo: string }[] = [
  { icono: 'perfil', titulo: 'Identidad del representante legal', apoyo: 'Documento y rostro' },
  { icono: 'documento', titulo: 'Registro mercantil', apoyo: 'Empresa activa' },
  { icono: 'tarjeta', titulo: 'Cuenta bancaria', apoyo: 'A nombre de la empresa' },
];

/** Los íconos de la app, para celular. */
const QUE_REVISAMOS_APP = QUE_REVISAMOS.map((q, i) => ({ ...q, icono: (['cedula', 'documento', 'banco'] as const)[i] ?? q.icono }));

const SECCIONES = [
  { clave: 'rifas', etiqueta: 'Rifas' },
  { clave: 'videos', etiqueta: 'Videos' },
  { clave: 'entregas', etiqueta: 'Entregas' },
] as const;
type Seccion = (typeof SECCIONES)[number]['clave'];

/** La sección abierta vive en la dirección (`#videos`): se puede compartir y volver a ella. */
function useSeccion(): [Seccion, (s: Seccion) => void] {
  const ancla = useSyncExternalStore(
    (o) => {
      window.addEventListener('hashchange', o);
      return () => window.removeEventListener('hashchange', o);
    },
    () => window.location.hash.slice(1),
    () => '',
  );
  const activa = SECCIONES.find((s) => s.clave === ancla)?.clave ?? 'rifas';
  return [
    activa,
    (s) => {
      window.history.replaceState(window.history.state, '', `#${s}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    },
  ];
}

function Secciones({ rifador, activas, pasadas, videos, entregas, totalRifas }: { rifador: Rifador; activas: Rifa[]; pasadas: RifaPasada[]; videos: Video[]; entregas: EntregaRifador[]; totalRifas: number }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const [seccion, setSeccion] = useSeccion();
  const [todas, setTodas] = useState(false);
  const { comprador } = useSesion();
  const suyas = useConsulta((r) => r.rifasGuardadas().catch((): string[] => []), [comprador?.id]);
  const [cambios, setCambios] = useState<Record<string, boolean>>({});
  const guardada = (id: string) => cambios[id] ?? suyas.datos?.includes(id) ?? false;
  const sinEntregas = entregas.length === 0;
  const portada = (v: Video) => activas.find((r) => r.id === v.rifaId);

  const guardar = async (id: string) => {
    const nueva = !guardada(id);
    const poner = (si: boolean) => setCambios((c) => ({ ...c, [id]: si }));
    poner(nueva);
    try {
      await repo.guardarRifa(id, nueva);
    } catch {
      poner(!nueva);
      avisar('No pudimos guardar el cambio. Intenta de nuevo.', 'error');
    }
  };

  if (celular)
    return <SeccionesRifador opciones={SECCIONES} seccion={seccion} alCambiar={setSeccion} rifador={rifador} activas={activas} pasadas={pasadas} videos={videos} entregas={entregas} guardada={guardada} alGuardar={(id) => void guardar(id)} />;

  return (
    <>
      <Pestanas className="cw-p-pestanas" etiqueta="Secciones del perfil" pestanas={SECCIONES} activa={seccion} alCambiar={setSeccion} idPanel={() => 'panel-rifador'} />
      <div id="panel-rifador" role="tabpanel" aria-label={SECCIONES.find((s) => s.clave === seccion)?.etiqueta}>
        {seccion === 'rifas' && (
          <>
            {activas.length > 0 ? (
                <ul className="cw-rejilla">
                  {activas.map((r, i) => (
                    <li key={r.id} className={i === 0 ? 'cw-p-destacada' : undefined}>
                      <TarjetaDeRifa rifa={r} destacada={i === 0} guardada={guardada(r.id)} alGuardar={() => void guardar(r.id)} />
                    </li>
                  ))}
                </ul>
            ) : (
              <EstadoCentrado nivel={2} icono="rifas" titulo="Sin rifas en venta" texto="Síguelo para enterarte cuando publique la próxima." />
            )}
            {pasadas.length > 0 && (
              <section className="cw-p-seccion">
                <div className="cw-p-seccion__titulo">
                  <h2>Pasadas</h2>
                  {pasadas.length > 3 && !todas && (
                    <button type="button" className="cl-enlace" onClick={() => setTodas(true)}>
                      Ver las {miles(pasadas.length)}
                    </button>
                  )}
                </div>
                <ul className="cw-p-pasadas">
                  {pasadas.slice(0, todas ? undefined : 3).map((p) => (
                    <li key={p.id}>
                      <Link href={`/rifas/${p.id}`}>
                        <span className="cw-p-caja cw-p-caja--88">
                          <Icono nombre="premio" tam={40} />
                        </span>
                        <span className="cw-p-fila__texto">
                          <b>{p.nombre}</b>
                          <small>
                            Ganó el {p.numeroGanador} · {fecha(p.fechaSorteo)}
                          </small>
                          {p.premioEntregado && <small>Premio entregado</small>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {totalRifas > pasadas.length && (
                  <p className="cw-m-letra cw-p-aire">
                    Se muestran {miles(pasadas.length)} de {miles(totalRifas)} rifas realizadas.
                  </p>
                )}
              </section>
            )}
          </>
        )}

        {seccion === 'videos' &&
          (videos.length > 0 ? (
            <ul className="cw-p-videos">
              {videos.map((v) => {
                const r = portada(v);
                return (
                  <li key={v.id}>
                    <Link href={`/descubrir?v=${v.id}`} aria-label={`${v.titulo}, ${miles(v.vistas)} vistas`}>
                      <span className="cw-p-video">
                        {r && <FotoRifa rifa={r} />}
                        <span className="cw-p-video__vistas">
                          <Icono nombre="reproducir" tam={16} />
                          {miles(v.vistas)}
                        </span>
                      </span>
                      <b>{v.titulo}</b>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EstadoCentrado nivel={2} icono="video" titulo="Sin videos todavía" texto="Aquí verás los videos de sus rifas en venta." />
          ))}

        {seccion === 'entregas' &&
          (sinEntregas ? (
            <EstadoCentrado nivel={2} icono="entregas" titulo="Todavía no ha entregado premios" texto="Aquí verás cada entrega con su acta." />
          ) : (
            <>
              <ul className="cw-p-entregas">
                {entregas.map((e) => {
                  return (
                    <li key={e.rifaId}>
                      <article>
                        <div className="cw-p-entrega__arriba">
                          <span className="cw-p-caja cw-p-caja--96">
                            <Icono nombre="premio" tam={40} />
                          </span>
                          <span className="cw-p-fila__texto">
                            <b>{e.premio}</b>
                            <small>Boleto ganador {e.numeroGanador}</small>
                          </span>
                        </div>
                        <dl>
                          <div>
                            <dt>Sorteo</dt>
                            <dd>{fecha(e.fechaSorteo)}</dd>
                          </div>
                          <div>
                            <dt>Entregada</dt>
                            <dd>{fecha(e.entregadoEn)}</dd>
                          </div>
                          {e.ciudad && (
                            <div>
                              <dt>Lugar</dt>
                              <dd>{e.ciudad}</dd>
                            </div>
                          )}
                        </dl>
                        <div className="cw-p-entrega__acciones">
                          <EnlaceDocumento className="cl-btn cl-btn--secundario cl-btn--compacto" ejemplo={`/actas/${e.rifaId}.pdf`} api={`/rifas/${e.rifaId}/acta-resultado.pdf`}>
                            <Icono nombre="documento" tam={20} />
                            Ver el acta
                          </EnlaceDocumento>
                          <Link className="cl-btn cl-btn--texto cl-btn--compacto" href={`/rifas/${e.rifaId}`}>
                            Ver el resultado
                          </Link>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>
              <p className="cw-m-letra cw-p-aire">Mostramos el número ganador, no el nombre de quien ganó.</p>
            </>
          ))}
      </div>
    </>
  );
}
