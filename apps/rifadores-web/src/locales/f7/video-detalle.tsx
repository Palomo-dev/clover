'use client';

/**
 * R21 · El detalle de un video. Tableros: VideoPublicado, VideoRevision, VideoAuto, VideoPersona, VideoCancelar, VideoRechazado,
 * VideoRetirar, VideoRetirado; y VideosComo («Cómo se muestran»).
 * `?estado=`: auto, persona, retirar, cancelar, no-existe, cargando, error.
 */
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { formatearCantidad, formatearFecha, type Rifa, type RifaPasada, type Video } from '@clover/datos-rifadores';
import { Bloque, Boton, BotonIcono, Icono } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Acciones, compartirOCopiar } from '@/locales/f6/piezas-sorteo';
import { AvisoFlotante, Cargando, Dialogo, Encabezado, EstadoCentrado, FilaMenu, horaAhora, MenuEmergente, Migas, MiniaturaPremio, rutasDeRifa } from '@/locales/kit';
import { useFoto } from '@/locales/f7m/comun';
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
function ReproductorSubido({ video, premio, rifa, apagado, alFallar }: { video: Video; premio: PremioConFoto; rifa: Rifa | undefined; apagado: boolean; alFallar: (texto: string) => void }) {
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
      <Marco activo="videos" celular={{ titulo: 'Video', atras: '/videos' }}>
        <EstadoCentrado icono="sin-red" titulo="No pudimos cargar tu video" texto="Si está publicado, sigue al aire." acciones={<Boton onClick={carga.recargar}>Reintentar</Boton>} />
      </Marco>
    );
  }
  if (variante === 'cargando' || carga.estado === 'cargando') {
    return (
      <Marco activo="videos" celular={{ titulo: 'Video', atras: '/videos' }}>
        <Cargando etiqueta="Cargando el video">
          <div className="rw-video-detalle">
            <span className="cl-esqueleto rw-reproductor" />
            <span className="cl-esqueleto rw-esq-bloque" />
          </div>
        </Cargando>
      </Marco>
    );
  }
  const { rifas, pasadas, hoy, hora } = carga.datos;
  const v = variante === 'no-existe' ? null : carga.datos.video;
  if (!v) {
    return (
      <Marco activo="videos" celular={{ titulo: 'Video', atras: '/videos' }}>
        <EstadoCentrado
          icono="video"
          titulo="No encontramos ese video"
          texto="Puede que el enlace esté incompleto."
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

function FilaRifa({ titulo, premio, detalle, href }: { titulo: string; premio: PremioConFoto; detalle: string; href?: string }) {
  const dentro = (
    <>
      <MiniaturaPremio premio={premio} tono="pino" />
      <span className="rw-renglon__texto">
        <b>{titulo}</b>
        <small>{detalle}</small>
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

export function PantallaComoSeMuestran() {
  return (
    <Marco activo="videos" celular={{ titulo: 'Cómo se muestran', atras: '/videos' }}>
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Mis videos', href: '/videos' }, { texto: 'Cómo se muestran' }]} />
      </div>
      <Encabezado titulo="Así decidimos a quién mostrarle tu video" apoyo="Es igual para todos. Nadie puede pagar por salir primero." />
      <div className="rw-dos rw-dos--420">
        <ul className="rw-filas rw-criterios">
          {CRITERIOS.map((c) => (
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
              <li>Responde las preguntas: también cuentan.</li>
            </ol>
          </Bloque>
          <section className="rw-hoja-video">
            <h2>Lo que nunca hacemos</h2>
            <p className="rw-nota">No insistimos a quien pidió una pausa o puso límites. No usamos mensajes de «última oportunidad».</p>
          </section>
        </div>
      </div>
    </Marco>
  );
}
