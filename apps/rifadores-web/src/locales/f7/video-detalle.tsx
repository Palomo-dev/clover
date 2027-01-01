'use client';

/**
 * R21 · El detalle de un video. Tableros: VideoPublicado, VideoRevision, VideoAuto, VideoPersona, VideoCancelar, VideoRechazado,
 * VideoRetirar, VideoRetirado; y VideosComo («Cómo se muestran»).
 * `?estado=`: auto, persona, retirar, cancelar, no-existe, cargando, error.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState, type ReactNode } from 'react';
import { formatearCantidad, formatearFecha, type EstadoVideo, type Rifa, type RifaPasada, type Video } from '@clover/datos-rifadores';
import { Bloque, Boton, BotonIcono, Icono, SelloGarantias } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Acciones, compartirOCopiar } from '@/locales/f6/piezas-sorteo';
import { AvisoFlotante, BarraAccion, Cargando, Dialogo, Encabezado, EstadoCentrado, FilaMenu, horaAhora, MenuEmergente, Migas, MiniaturaPremio, rutasDeRifa, useCelular } from '@/locales/kit';
import { Confirmar, ErrorPagina, useFoto } from '@/locales/f7m/comun';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { completoDe, extraDe } from './video-ejemplo';
import { EtiquetaVideo, Reproductor, selloVideo } from './video-piezas';
import type { PremioConFoto } from '@/datos/fotos';

const COMPROBACIONES = [
  { titulo: 'Es el premio de la rifa', detalle: 'Comparamos con tus fotos' },
  { titulo: 'Lo que dices', detalle: 'Fecha, precio y sin promesas' },
  { titulo: 'Personas adultas', detalle: 'Nadie menor en la imagen' },
  { titulo: 'Sin contactos', detalle: 'Ni teléfonos ni enlaces' },
];

/** El video como quedó subido. El archivo puede pesar mucho: se trae al reproducir, no al entrar. */
function ReproductorSubido({ video, premio, rifa, apagado, silencio, alFallar }: { video: Video; premio: PremioConFoto; rifa: Pick<Rifa, 'autorizacion'> | undefined; apagado: boolean; silencio?: boolean; alFallar: (texto: string) => void }) {
  const repo = useRepositorio();
  const portada = useFoto(video.conPortada ? video.id : null, (r) => r.leerPortadaVideo(video.id)).url;
  const [pedido, setPedido] = useState(false);
  const archivo = useFoto(pedido ? video.id : null, (r) => r.leerArchivoVideo(video.id));
  const trayendo = pedido && !archivo.url && !archivo.fallo;
  return (
    <Reproductor
      titulo={video.titulo}
      premio={premio}
      rifa={rifa}
      duracion={video.duracion}
      apagado={apagado || trayendo}
      {...(silencio ? { silencio } : {})}
      portada={portada}
      url={archivo.url}
      alMontar={(v) => {
        // Llegó porque se tocó «Reproducir»: arranca solo.
        if (v && v.readyState === 0 && !v.autoplay) v.autoplay = true;
      }}
      alSinArchivo={() => {
        if (repo.origen === 'ejemplo') return alFallar('Todavía no se puede reproducir aquí.');
        if (archivo.fallo) return alFallar('No pudimos traer el video. Recarga la página para intentarlo de nuevo.');
        setPedido(true);
      }}
    />
  );
}

export function DetalleVideo({ id, abrir }: { id: string; abrir?: 'retirar' }) {
  const esCelular = useCelular();
  const variante = useVariante();
  const repo = useRepositorio();
  const carga = useDatos(
    async (r) => {
      const [videos, rifas, pasadas, sesion] = await Promise.all([r.listarVideos(), r.listarRifas(), r.listarHistorial().catch(() => [] as RifaPasada[]), r.obtenerSesion()]);
      const v = videos.find((x) => x.id === id);
      return { video: v ? { ...v } : null, rifas, pasadas, hoy: sesion?.hoy ?? '', hora: horaAhora() };
    },
    [id],
  );
  const [dialogo, setDialogo] = useState(abrir === 'retirar' || variante === 'retirar' || variante === 'cancelar');
  const [hecho, setHecho] = useState<'retirado' | 'cancelado' | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const cerrar = useCallback(() => setDialogo(false), []);

  if (variante === 'error' || carga.estado === 'error') {
    return (
      <Marco activo="videos" sinBarra="celular" claseContenido="rw-cta" celular={{ atras: '/videos' }}>
        {esCelular ? (
          <ErrorPagina alReintentar={carga.recargar} />
        ) : (
          <EstadoCentrado icono="sin-red" titulo="No pudimos cargar tu video" texto="Si está publicado, sigue al aire." acciones={<Boton onClick={carga.recargar}>Reintentar</Boton>} />
        )}
      </Marco>
    );
  }
  if (variante === 'cargando' || carga.estado === 'cargando') {
    return (
      <Marco activo="videos" sinBarra="celular" claseContenido="rw-cta" celular={{ atras: '/videos' }}>
        <Cargando etiqueta="Cargando el video">
          {esCelular ? (
            <div className="rw-esq-video">
              <span className="cl-esqueleto" />
              {[0, 1].map((i) => (
                <div key={i}>
                  <span className="cl-esqueleto" />
                  <span>
                    <span className="cl-esqueleto" />
                    <span className="cl-esqueleto" />
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rw-video-detalle">
              <span className="cl-esqueleto rw-reproductor" />
              <span className="cl-esqueleto rw-esq-bloque" />
            </div>
          )}
        </Cargando>
      </Marco>
    );
  }
  const { rifas, pasadas, hoy, hora } = carga.datos;
  const v = variante === 'no-existe' ? null : carga.datos.video;
  if (!v) {
    return (
      <Marco activo="videos" sinBarra="celular" claseContenido="rw-cta" celular={{ atras: '/videos' }}>
        <EstadoCentrado
          icono="video"
          titulo="No encontramos ese video"
          {...(esCelular ? {} : { texto: 'Puede que el enlace esté incompleto.' })}
          acciones={
            <Boton href="/videos" comoEnlace={Link}>
              Ver mis videos
            </Boton>
          }
        />
      </Marco>
    );
  }

  const auto = variante === 'auto';
  const estado = hecho ? 'Retirado' : auto ? 'Publicado' : v.estado;
  const enRevision = estado === 'En revisión';
  const rifa = rifas.find((r) => r.id === v.rifaId);
  const nombreRifa = rifa?.titulo ?? pasadas.find((r) => r.id === v.rifaId)?.titulo ?? v.rifaId;
  const extra = extraDe(v.id);
  const completo = completoDe(v.id);
  const deHoy = v.enviado === hoy;
  const dia = deHoy ? `hoy${extra.hora ? `, ${extra.hora}` : ''}` : `el ${formatearFecha(v.enviado)}`;
  const linea =
    hecho === 'retirado' ? `Lo retiraste el ${formatearFecha(hoy)}` : hecho === 'cancelado' ? `Cancelaste el envío el ${formatearFecha(hoy)}` : auto ? 'Publicado hoy, 09:43' : estado === 'Publicado' ? formatearFecha(v.enviado) : `Enviado ${dia}`;
  // Uno rechazado nunca salió al aire: con la API no hay nada que retirar.
  const sePuedeRetirar = estado === 'Publicado' || (estado === 'Rechazado' && repo.origen === 'ejemplo');
  const texto = v.texto ?? extra.texto;

  const confirmar = async () => {
    setOcupado(true);
    try {
      await repo.retirarVideo(v.id);
      setHecho(enRevision ? 'cancelado' : 'retirado');
      setAviso(enRevision ? 'Cancelamos el envío.' : 'Retiramos el video.');
    } catch (e) {
      setAviso(e instanceof Error && e.message ? e.message : 'No pudimos hacerlo. Inténtalo de nuevo.');
    } finally {
      setOcupado(false);
      setDialogo(false);
    }
  };
  const compartir = async () => {
    const que = await compartirOCopiar({ title: v.titulo, text: `${v.titulo} · ${nombreRifa}`, url: `https://goclover.app/descubrir?v=${encodeURIComponent(v.id)}` });
    if (que === 'copiado') setAviso('Copiamos el enlace del video.');
  };
  const copiarCodigo = () => {
    navigator.clipboard?.writeText(v.id).then(
      () => setAviso(`Copiamos el código ${v.id}.`),
      () => undefined,
    );
  };

  const cifras = [
    { nombre: 'Vistas', valor: formatearCantidad(v.vistas) },
    { nombre: 'Guardados', valor: formatearCantidad(v.guardados) },
    ...(extra.compartidos === undefined ? [] : [{ nombre: 'Compartidos', valor: formatearCantidad(extra.compartidos) }]),
    { nombre: 'Boletos', valor: formatearCantidad(v.ventas), apoyo: 'estimado' },
  ];
  const comprobaciones = (hechas: number) => (
    <ul className="rw-filas rw-comprobaciones">
      {COMPROBACIONES.map((c, i) => (
        <li key={c.titulo} className="rw-renglon">
          <span className={`cl-icono-caja${i < hechas ? ' is-listo' : ''}`}>
            <Icono nombre={i < hechas ? 'check' : 'reloj'} tamano={20} />
          </span>
          <span className="rw-renglon__texto">
            <b>{c.titulo}</b>
            <small>{c.detalle}</small>
            <span className="cl-solo-lector">{i < hechas ? 'Listo' : 'En revisión'}</span>
          </span>
        </li>
      ))}
    </ul>
  );

  if (esCelular) {
    return (
      <DetalleCelular
        video={v}
        estado={estado}
        linea={auto ? 'Hoy, 09:43' : hecho === 'cancelado' ? 'Cancelaste el envío' : hecho ? 'Lo retiraste' : `Enviado el ${formatearFecha(v.enviado)}`}
        rifa={rifa}
        nombreRifa={nombreRifa}
        texto={texto}
        auto={auto}
        persona={variante === 'persona'}
        cifras={`Datos de hoy a las ${hora}`}
        alCompartir={() => void compartir()}
        alCopiar={copiarCodigo}
        alRetirar={() => setDialogo(true)}
        avisar={setAviso}
        capas={
          <>
            {dialogo && estado !== 'Retirado' ? (
              <Confirmar
                titulo={enRevision ? '¿Cancelar el envío?' : '¿Retirar este video?'}
                texto={enRevision ? 'Clover deja de revisarlo. El video original sigue en tu galería.' : 'Deja de verse en Descubrir y en tu perfil. No se puede volver a publicar: tendrías que subirlo otra vez.'}
                si={enRevision ? 'Cancelar el envío' : 'Retirar video'}
                no={enRevision ? 'Seguir en revisión' : 'Dejarlo publicado'}
                peligro
                ocupado={ocupado}
                alSi={() => void confirmar()}
                alNo={cerrar}
              />
            ) : null}
            {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null}
          </>
        }
      />
    );
  }

  return (
    <Marco
      activo="videos"
      claseContenido="rw-pagina-video"
      celular={{
        titulo: 'Tu video',
        atras: '/videos',
        acciones: (
          <MenuEmergente
            etiqueta="Opciones del video"
            ancho={288}
            boton={(p) => <BotonIcono icono="mas-opciones" etiqueta="Más opciones" variante="relleno" {...p} />}
          >
            {estado === 'Publicado' ? (
              <FilaMenu icono="compartir" alElegir={() => void compartir()}>
                Compartir
              </FilaMenu>
            ) : null}
            <FilaMenu icono="copiar" apoyo={v.id} alElegir={copiarCodigo}>
              Copiar el código
            </FilaMenu>
            {!enRevision && !sePuedeRetirar ? null : (
              <FilaMenu icono="eliminar" alElegir={() => setDialogo(true)}>
                {enRevision ? 'Cancelar el envío' : 'Retirar video'}
              </FilaMenu>
            )}
          </MenuEmergente>
        ),
      }}
      capas={
        <>
          <Dialogo
            abierto={dialogo && estado !== 'Retirado'}
            alCerrar={cerrar}
            titulo={enRevision ? '¿Cancelar el envío?' : '¿Retirar este video?'}
            ancho={520}
            pie={
              <>
                <Boton variante="secundario" onClick={cerrar}>
                  {enRevision ? 'Seguir en revisión' : estado === 'Rechazado' ? 'Dejarlo así' : 'Dejarlo publicado'}
                </Boton>
                <Boton variante="destructivo" cargando={ocupado} onClick={() => void confirmar()}>
                  {enRevision ? 'Cancelar el envío' : 'Retirar video'}
                </Boton>
              </>
            }
          >
            <p>
              {enRevision
                ? 'Clover deja de revisarlo. El video original sigue en tu galería.'
                : estado === 'Rechazado'
                  ? 'No está publicado. Si lo quieres de nuevo, tendrías que subirlo otra vez.'
                  : 'Deja de verse en Descubrir y en tu perfil. Sus cifras se guardan. No se puede volver a publicar: tendrías que subirlo otra vez.'}
            </p>
          </Dialogo>
          {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null}
        </>
      }
    >
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Mis videos', href: '/videos' }, { texto: v.titulo }]} />
      </div>
      <div className="rw-video-detalle">
        <ReproductorSubido video={v} premio={rifa?.premio ?? { categoria: nombreRifa }} rifa={rifa} apagado={estado === 'Retirado'} alFallar={setAviso} />
        <div className="rw-video-detalle__datos">
          <EtiquetaVideo estado={estado} />
          <h1>{v.titulo}</h1>
          <p className="rw-nota">
            {linea} · {v.id}
          </p>

          {auto ? (
            <Bloque tono="menta" className="rw-menta-video">
              <h2>Ya está en Descubrir</h2>
              <p>Lo aprobó el sistema en 3 minutos. Todo salió en orden.</p>
            </Bloque>
          ) : null}
          {variante === 'persona' && enRevision ? (
            <section className="rw-hoja-video">
              <h2>
                <Icono nombre="perfil" tamano={20} />
                Lo está mirando una persona
              </h2>
              <p>En el segundo 12 no entendimos bien lo que dices. Te respondemos hoy, antes de las 15:00. No tienes que hacer nada.</p>
            </section>
          ) : null}
          {enRevision ? (
            <>
              {comprobaciones(variante === 'persona' ? 1 : repo.origen === 'ejemplo' ? 2 : 0)}
              {variante === 'persona' ? null : <p className="rw-aire-16">El sistema lo está revisando. Suele tardar menos de 5 minutos.</p>}
            </>
          ) : auto ? (
            comprobaciones(4)
          ) : null}
          {estado === 'Rechazado' ? (
            <section className="rw-hoja-video">
              <h2>Por qué no lo publicamos</h2>
              <p>{v.motivo ?? 'No cumple las reglas de los videos.'}</p>
              <Link className="cl-enlace" href="/historial?seccion=soporte">
                ¿Crees que es un error? Escríbenos
              </Link>
            </section>
          ) : null}
          {(estado === 'Publicado' && !auto) || (estado === 'Retirado' && v.vistas > 0) ? (
            <>
              <dl className={`rw-cifras-video${cifras.length === 3 ? ' is-tres' : ''}`}>
                {cifras.map((c) => (
                  <div key={c.nombre}>
                    <dt>{c.nombre}</dt>
                    <dd>
                      {c.valor}
                      {'apoyo' in c ? <small>{c.apoyo}</small> : null}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="rw-nota rw-aire-8">{hoy ? `Cifras al ${formatearFecha(hoy)}, ${hora}` : ''}</p>
              {estado === 'Publicado' && extra.curva && completo !== undefined ? <CuantoVen curva={extra.curva} duracion={v.duracion} /> : null}
            </>
          ) : null}
          {estado === 'Retirado' ? (
            <p className="rw-aire-16">
              {!hecho && !rifa ? 'Se retiró solo cuando cerraron las ventas de la rifa. Los videos se muestran mientras su rifa está en venta.' : 'No se puede volver a publicar. Si lo quieres de nuevo, súbelo otra vez.'}
            </p>
          ) : null}

          <FilaRifa titulo={nombreRifa} premio={rifa?.premio ?? { categoria: nombreRifa }} detalle={rifa ? selloVideo(rifa) : 'Rifa terminada'} {...(rifa ? { href: rutasDeRifa(rifa).resumen } : {})} />

          {(estado === 'Publicado' || estado === 'Rechazado') && texto ? (
            <section className="rw-aire-20">
              <h2 className="rw-h2">Texto</h2>
              <p>{texto}</p>
            </section>
          ) : null}
          {sePuedeRetirar ? (
            <button type="button" className="rw-retirar" onClick={() => setDialogo(true)}>
              Retirar video
            </button>
          ) : null}
          <Acciones>
            {estado === 'Publicado' ? (
              <Boton icono="compartir" onClick={() => void compartir()}>
                Compartir
              </Boton>
            ) : enRevision ? (
              <Boton variante="secundario" onClick={() => setDialogo(true)}>
                Cancelar el envío
              </Boton>
            ) : estado === 'Rechazado' ? (
              <Boton variante="compra" href={`/videos/nuevo${rifa ? `?rifa=${encodeURIComponent(rifa.id)}` : ''}`} comoEnlace={Link}>
                Subir versión corregida
              </Boton>
            ) : (
              <Boton href="/videos/nuevo" comoEnlace={Link}>
                Subir otro video
              </Boton>
            )}
          </Acciones>
        </div>
      </div>
    </Marco>
  );
}

/** En el celular, como en la app: el video a todo el ancho con sus dos círculos encima, y abajo lo que toca según el estado. */
function DetalleCelular({ video, estado, linea, rifa, nombreRifa, texto, auto, persona, cifras, alCompartir, alCopiar, alRetirar, avisar, capas }: {
  video: Video;
  estado: EstadoVideo;
  linea: string;
  rifa: Rifa | undefined;
  nombreRifa: string;
  texto: string | undefined;
  auto: boolean;
  persona: boolean;
  cifras: string;
  alCompartir: () => void;
  alCopiar: () => void;
  alRetirar: () => void;
  avisar: (texto: string) => void;
  capas: ReactNode;
}) {
  const router = useRouter();
  const [silencio, setSilencio] = useState(false);
  const enRevision = estado === 'En revisión';
  const conCifras = !auto && (video.estado === 'Publicado' || video.estado === 'Retirado');
  const corregir = `/videos/nuevo${rifa ? `?rifa=${encodeURIComponent(rifa.id)}` : ''}`;
  return (
    <Marco activo="perfil" sinBarra="celular" claseContenido="rw-cta rw-video-app" capas={capas}>
      <div className="rw-video-app__cuadro">
        <ReproductorSubido video={video} premio={rifa?.premio ?? { categoria: nombreRifa }} rifa={rifa ?? {}} apagado={false} silencio={silencio} alFallar={avisar} />
        <BotonIcono className="cl-vidrio cl-vidrio--oscuro" icono="atras" etiqueta="Volver" onClick={() => (window.history.length > 1 ? router.back() : router.push('/videos'))} />
        <BotonIcono className="cl-vidrio cl-vidrio--oscuro" icono={silencio ? 'silencio' : 'volumen'} etiqueta={silencio ? 'Activar el sonido' : 'Quitar el sonido'} onClick={() => setSilencio(!silencio)} />
      </div>
      <div className="rw-video-app__datos">
        <div>
          <EtiquetaVideo estado={estado} {...(persona ? { persona } : {})} />
          <h1>{video.titulo}</h1>
          <p>
            {linea} ·{' '}
            <button type="button" aria-label={`Copiar el código ${video.id}`} onClick={alCopiar}>
              {video.id}
            </button>
          </p>
          {conCifras ? (
            <>
              <dl>
                <div>
                  <dt>Vistas</dt>
                  <dd>{formatearCantidad(video.vistas)}</dd>
                </div>
                <div>
                  <dt>Guardados</dt>
                  <dd>{formatearCantidad(video.guardados)}</dd>
                </div>
                <div>
                  <dt>Boletos</dt>
                  <dd>{formatearCantidad(video.ventas)}</dd>
                </div>
              </dl>
              <p>{cifras}</p>
            </>
          ) : null}
        </div>

        {auto ? (
          <Bloque tono="menta" className="rw-menta-video">
            <h2>Ya está en Descubrir</h2>
            <p>Lo aprobó el sistema en 3 minutos.</p>
          </Bloque>
        ) : null}
        {persona && enRevision ? (
          <section className="rw-hoja-video">
            <h2>Lo está mirando una persona</h2>
            <p>En el segundo 12 no entendimos bien lo que dices. Te respondemos hoy antes de las 15:00.</p>
          </section>
        ) : enRevision ? (
          <p>Casi siempre tarda unos minutos. Si algo no se entiende, lo mira una persona.</p>
        ) : null}
        {estado === 'Rechazado' ? (
          <section className="rw-hoja-video">
            <h2>Por qué no lo publicamos</h2>
            <p>{video.motivo ?? 'No cumple las reglas de los videos.'}</p>
            <Link className="cl-enlace" href="/historial?seccion=soporte">
              ¿Crees que es un error? Escríbenos
            </Link>
          </section>
        ) : null}
        {estado === 'Retirado' ? (
          <div className="rw-video-app__retirado">
            {video.motivo ? <p>{video.motivo}</p> : null}
            <p>No se puede volver a publicar. Si lo quieres de nuevo, súbelo otra vez.</p>
          </div>
        ) : null}

        <FilaRifa
          titulo={nombreRifa}
          premio={rifa?.premio ?? { categoria: nombreRifa }}
          detalle={rifa ? <SelloGarantias nivel={rifa.autorizacion ? 'cinco' : 'verificada'} {...(rifa.autorizacion ? { resolucion: rifa.autorizacion } : {})} /> : null}
          {...(rifa ? { href: rutasDeRifa(rifa).resumen } : {})}
        />

        {estado === 'Publicado' && !auto && texto ? (
          <section>
            <h2 className="rw-h2">Texto</h2>
            <p>{texto}</p>
          </section>
        ) : null}
        {estado === 'Publicado' && !auto ? (
          <button type="button" className="rw-retirar" onClick={alRetirar}>
            Retirar video
          </button>
        ) : null}
      </div>
      <BarraAccion
        etiqueta="Qué puedes hacer"
        accion={
          estado === 'Publicado' ? (
            <Boton bloque icono="compartir" onClick={alCompartir}>
              Compartir
            </Boton>
          ) : enRevision ? (
            <Boton bloque variante="secundario" onClick={alRetirar}>
              Cancelar el envío
            </Boton>
          ) : (
            <Boton bloque variante={estado === 'Rechazado' ? 'compra' : 'principal'} href={estado === 'Rechazado' ? corregir : '/videos/nuevo'} comoEnlace={Link}>
              {estado === 'Rechazado' ? 'Subir versión corregida' : 'Subir otro video'}
            </Boton>
          )
        }
      />
    </Marco>
  );
}

function FilaRifa({ titulo, premio, detalle, href }: { titulo: string; premio: PremioConFoto; detalle: ReactNode; href?: string }) {
  const dentro = (
    <>
      <MiniaturaPremio premio={premio} tono="pino" />
      <span className="rw-renglon__texto">
        <b>{titulo}</b>
        {detalle ? <small>{detalle}</small> : null}
      </span>
      {href ? <Icono nombre="adelante" tamano={20} /> : null}
    </>
  );
  return href ? (
    <Link className="rw-renglon rw-rifa-video" href={href}>
      {dentro}
    </Link>
  ) : (
    <div className="rw-renglon rw-rifa-video">{dentro}</div>
  );
}

/** La curva de cuántas personas siguen viendo, del primer segundo al último. */
function CuantoVen({ curva, duracion }: { curva: readonly number[]; duracion: string }) {
  const total = Number(duracion.slice(0, 2)) * 60 + Number(duracion.slice(3));
  const final = curva.at(-1) ?? 0;
  const punto = (p: number, i: number) => `${((i / (curva.length - 1)) * 600).toFixed(1)},${(130 - p * 1.25).toFixed(1)}`;
  const linea = curva.map(punto).join(' L');
  const seVan = (curva[1] ?? 100) <= 90;
  return (
    <section className="rw-hoja-video rw-curva">
      <div className="rw-curva__cabeza">
        <h2>Cuánto se quedan viendo</h2>
        <Link className="cl-enlace" href="/videos/como-se-muestran">
          Cómo se muestra
        </Link>
      </div>
      <p className="rw-nota">{final} de cada 100 lo vieron completo</p>
      <svg viewBox="0 0 600 132" preserveAspectRatio="none" role="img" aria-label={`De cada 100 personas, ${curva[Math.floor(curva.length / 2)]} siguen a la mitad y ${final} llegan al final.`}>
        <path className="is-area" d={`M${linea} L600,132 L0,132 Z`} />
        <path className="is-linea" d={`M${linea}`} />
      </svg>
      <p className="rw-curva__eje" aria-hidden="true">
        <span>0 s</span>
        <span>{Math.round(total / 2)} s</span>
        <span>{total} s</span>
      </p>
      <p className="rw-curva__pista">{seVan ? 'Varios se van en los primeros 5 segundos. Prueba mostrar el premio desde el inicio.' : 'Casi nadie se va al empezar. Ese comienzo funciona.'}</p>
    </section>
  );
}

// ---------------------------------------------------------------- cómo se muestran

const CRITERIOS: { icono: NombreIcono; titulo: string; texto: string }[] = [
  { icono: 'perfil', titulo: 'A quien le interesa', texto: 'Personas que se quedan viendo, guardan o preguntan por premios como el tuyo.' },
  { icono: 'ubicacion', titulo: 'A quien puede comprar', texto: 'Solo a quienes están donde se vende la rifa. Los demás la ven, pero menos.' },
  { icono: 'reloj', titulo: 'Cuando falta poco', texto: 'Sube en los últimos 7 días antes del cierre, a quienes ya mostraron interés.' },
  { icono: 'automatica', titulo: 'Cuando es nueva', texto: 'En los primeros 3 días le damos vistas de prueba para que alguien la descubra.' },
  { icono: 'video', titulo: 'Si el video engancha', texto: 'Cuenta que lo vean completo, lo guarden y lo compartan. No cuenta cuánto pagues: no se paga.' },
];

/** En el celular, como en la app: cuatro motivos en una línea cada uno. */
const CRITERIOS_CELULAR: typeof CRITERIOS = [
  { icono: 'ojo', titulo: 'A quien le interesan premios así', texto: 'Por lo que ve, guarda y comparte' },
  { icono: 'ubicacion', titulo: 'A quien puede comprar', texto: 'Según dónde se vende tu rifa' },
  { icono: 'reloj', titulo: 'Más, si tu rifa cierra pronto', texto: 'Sin mensajes de presión' },
  { icono: 'notificaciones', titulo: 'También si es nueva', texto: 'Le damos una oportunidad para que la conozcan' },
];

export function PantallaComoSeMuestran() {
  const celular = useCelular();
  return (
    <Marco activo="videos" sinBarra="celular" claseContenido="rw-cta" celular={{ atras: '/videos' }}>
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Mis videos', href: '/videos' }, { texto: 'Cómo se muestran' }]} />
      </div>
      <Encabezado
        titulo={celular ? 'A quién le mostramos tu video' : 'Así decidimos a quién mostrarle tu video'}
        apoyo={celular ? 'Es igual para todos. Nadie paga por salir primero.' : 'Es igual para todos. Nadie puede pagar por salir primero.'}
      />
      <div className="rw-dos rw-dos--420">
        <ul className="rw-filas rw-criterios">
          {(celular ? CRITERIOS_CELULAR : CRITERIOS).map((c) => (
            <li key={c.titulo} className="rw-renglon">
              <span className="cl-icono-caja">
                <Icono nombre={c.icono} tamano={20} />
              </span>
              <span className="rw-renglon__texto">
                <b>{c.titulo}</b>
                <small>{c.texto}</small>
              </span>
            </li>
          ))}
        </ul>
        <div>
          <Bloque tono="pino" className="rw-ayudan">
            <h2>Tres cosas que ayudan</h2>
            <ol>
              <li>Muestra el premio en el primer segundo.</li>
              <li>Di la fecha y el precio.</li>
              <li>{celular ? 'Responde las preguntas.' : 'Responde las preguntas: también cuentan.'}</li>
            </ol>
          </Bloque>
          <section className="rw-hoja-video rw-solo-escritorio">
            <h2>Lo que nunca hacemos</h2>
            <p className="rw-nota">No insistimos a quien pidió una pausa o puso límites. No usamos mensajes de «última oportunidad».</p>
          </section>
        </div>
      </div>
    </Marco>
  );
}
