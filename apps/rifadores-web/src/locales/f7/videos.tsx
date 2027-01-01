'use client';

/**
 * R21 · Mis videos: lo que vendieron en el mes, los filtros y la lista. El detalle está en `video-detalle.tsx`.
 * Tableros: MisVideos, VideosMenu, VideosRechazados, VideosRetirados, VideosVacio, VideosVacioSinRifa, VideosCargando y VideosError.
 * `?estado=`: rechazados, retirados, filtro-vacio, vacio, vacio-sin-rifa, cargando, error. `rechazado` y `retirar` abren el detalle.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatearCantidad, formatearFecha, type Rifa, type RifaPasada, type Video } from '@clover/datos-rifadores';
import { Bloque, Boton, BotonIcono, Chip, Chips, CifraMonumental, Selector } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { BarraAccion, Cargando, Encabezado, EstadoCentrado, FilaMenu, horaAhora, MenuEmergente, useCelular } from '@/locales/kit';
import { ErrorPagina, MenuMas } from '@/locales/f7m/comun';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { contarPorEstado, FILTROS, metricasDeVideos, type FiltroVideo } from './logica';
import { completoDe, extraDe } from './video-ejemplo';
import { DetalleVideo } from './video-detalle';
import { CuadroVideo, EtiquetaVideo } from './video-piezas';
import type { PremioConFoto } from '@/datos/fotos';

/** Ruta de R20 para empezar un video nuevo. */
export const RUTA_NUEVO_VIDEO = '/videos/nuevo';

const VACIOS: Record<FiltroVideo, string> = {
  todos: 'No tienes videos de esta rifa',
  'En revisión': 'No tienes videos en revisión',
  Publicado: 'No tienes videos publicados',
  Rechazado: 'No tienes videos rechazados',
  Retirado: 'No has retirado videos',
};

/** En tableta los filtros se desplazan: el que está elegido siempre queda a la vista. En el celular va de primero. */
const alVerElegido = (zona: HTMLDivElement | null) => {
  const fila = zona?.querySelector<HTMLElement>('.cl-chips');
  const chip = fila?.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!fila || !chip) return;
  const caja = fila.getBoundingClientRect();
  const c = chip.getBoundingClientRect();
  if (c.left < caja.left || c.right > caja.right) fila.scrollLeft += c.right - caja.right + 24;
};

/** «Enviado hoy, 09:40», «22/11/2026». */
export function cuandoVideo(v: Video, hoy: string): string {
  const { hora } = extraDe(v.id);
  const dia = v.enviado === hoy ? `hoy${hora ? `, ${hora}` : ''}` : formatearFecha(v.enviado);
  return v.estado === 'En revisión' ? `Enviado ${v.enviado === hoy ? dia : `el ${dia}`}` : v.estado === 'Publicado' ? (v.enviado === hoy ? `Publicado ${dia}` : dia) : v.enviado === hoy ? `Enviado ${dia}` : `Enviado el ${dia}`;
}

const conCifras = (v: Video) => v.estado === 'Publicado' || v.estado === 'Retirado';
const nuevaVersion = (v: Video) => `${RUTA_NUEVO_VIDEO}?rifa=${encodeURIComponent(v.rifaId)}`;

export function PantallaVideos() {
  const esCelular = useCelular();
  const variante = useVariante();
  const router = useRouter();
  const carga = useDatos(async (r) => {
    const [videos, rifas, pasadas, sesion] = await Promise.all([r.listarVideos(), r.listarRifas(), r.listarHistorial().catch(() => [] as RifaPasada[]), r.obtenerSesion()]);
    return { videos: [...videos], rifas, pasadas, hoy: sesion?.hoy ?? videos[0]?.enviado ?? '', hora: horaAhora() };
  }, []);
  const [elegido, setElegido] = useState<FiltroVideo | null>(null);
  const [rifaFiltro, setRifaFiltro] = useState('todas');

  const menu = (
    <MenuEmergente
      etiqueta="Más opciones de tus videos"
      ancho={288}
      boton={(p) => <BotonIcono icono="mas-opciones" etiqueta="Más opciones" variante="relleno" {...p} />}
    >
      <FilaMenu icono="azar" alElegir={carga.recargar} {...(carga.estado === 'listo' ? { apoyo: `Última vez, hoy a las ${carga.datos.hora}` } : {})}>
        Actualizar
      </FilaMenu>
      <FilaMenu icono="info" href="/videos/reglas">
        Reglas de los videos
      </FilaMenu>
      <FilaMenu icono="mensajes" href="/historial?seccion=soporte">
        Escribirle a Soporte
      </FilaMenu>
    </MenuEmergente>
  );
  const celular = {
    atras: '/perfil',
    acciones: (
      <MenuMas
        etiqueta="Más opciones"
        titulo="Mis videos"
        filas={[
          { icono: 'historial', texto: 'Actualizar', alElegir: carga.recargar, ...(carga.estado === 'listo' ? { apoyo: `Última vez, hoy a las ${carga.datos.hora}` } : {}) },
          { icono: 'ojo', texto: 'A quién se los mostramos', href: '/videos/como-se-muestran' },
          { icono: 'info', texto: 'Reglas de los videos', href: '/videos/reglas' },
          { icono: 'mensajes', texto: 'Escribirle a Soporte', href: '/historial?seccion=soporte' },
        ]}
      />
    ),
  };
  const marco = { activo: 'videos', celular, sinBarra: 'celular' } as const;
  const titulo = esCelular ? <Encabezado titulo="Mis videos" /> : null;

  if (variante === 'error' || carga.estado === 'error') {
    return (
      <Marco {...marco} claseContenido="rw-cta">
        {titulo}
        {esCelular ? (
          <ErrorPagina nivel={2} titulo="No pudimos cargar tus videos" texto="Los publicados siguen al aire." alReintentar={carga.recargar} />
        ) : (
          <EstadoCentrado icono="sin-red" titulo="No pudimos cargar tus videos" texto="Los publicados siguen al aire." acciones={<Boton onClick={carga.recargar}>Reintentar</Boton>} />
        )}
      </Marco>
    );
  }
  if (variante === 'cargando' || carga.estado === 'cargando') {
    return (
      <Marco {...marco} claseContenido="rw-cta">
        {titulo}
        <Cargando etiqueta="Cargando tus videos">
          {esCelular ? (
            <div className="rw-esq-videos" aria-hidden="true">
              <span className="cl-esqueleto" />
              <span className="cl-esqueleto" />
              {[0, 1].map((i) => (
                <div key={i}>
                  <span className="cl-esqueleto" />
                  <span>
                    <span className="cl-esqueleto" />
                    <span className="cl-esqueleto" />
                    <span className="cl-esqueleto" />
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <>
              <span className="cl-esqueleto rw-esq-titulo" />
              <span className="cl-esqueleto rw-esq-bloque" />
              <span className="cl-esqueleto rw-esq-tabla" />
            </>
          )}
        </Cargando>
      </Marco>
    );
  }

  const { rifas, pasadas, hoy } = carga.datos;
  if (variante === 'rechazado' || variante === 'retirar') {
    const v = carga.datos.videos.find((x) => x.estado === (variante === 'rechazado' ? 'Rechazado' : 'Publicado'));
    if (v) return <DetalleVideo id={v.id} {...(variante === 'retirar' ? { abrir: 'retirar' } : {})} />;
  }
  const quitar: FiltroVideo | null = variante === 'filtro-vacio' ? 'Rechazado' : null;
  const videos = variante.startsWith('vacio') ? [] : carga.datos.videos.filter((v) => v.estado !== quitar);
  const filtro: FiltroVideo = elegido ?? (variante === 'rechazados' || variante === 'filtro-vacio' ? 'Rechazado' : variante === 'retirados' ? 'Retirado' : 'todos');
  const rifaDe = (id: string): { titulo: string; premio: PremioConFoto } => {
    const r: Rifa | undefined = rifas.find((x) => x.id === id);
    const titulo = r?.titulo ?? pasadas.find((x) => x.id === id)?.titulo ?? id;
    return { titulo, premio: r?.premio ?? { categoria: titulo } };
  };

  if (videos.length === 0) {
    const conRifa = variante !== 'vacio-sin-rifa' && rifas.some((r) => r.estado === 'En venta');
    return (
      <Marco {...marco} claseContenido="rw-cta">
        {titulo ?? <Encabezado titulo="Mis videos" acciones={menu} />}
        {conRifa ? (
          <EstadoCentrado
            nivel={2}
            icono="video"
            titulo="Muestra tu premio en un video"
            texto="Los compradores ven los videos en Descubrir y entran directo a tu rifa."
            acciones={
              <Boton variante="compra" href={RUTA_NUEVO_VIDEO} comoEnlace={Link}>
                Subir mi primer video
              </Boton>
            }
          />
        ) : (
          <EstadoCentrado
            nivel={2}
            icono="video"
            titulo="Primero publica una rifa"
            texto="Cada video va con una rifa en venta."
            acciones={
              <>
                <Boton href="/crear" comoEnlace={Link}>
                  Crear una rifa
                </Boton>
                {esCelular ? null : (
                  <Boton variante="secundario" href="/rifas" comoEnlace={Link}>
                    Ir a Mis rifas
                  </Boton>
                )}
              </>
            }
          />
        )}
      </Marco>
    );
  }

  const conteo = contarPorEstado(videos);
  const total = metricasDeVideos(videos);
  const publicados = videos.filter((v) => v.estado === 'Publicado');
  const compartidos = !esCelular && publicados.every((v) => extraDe(v.id).compartidos !== undefined) ? publicados.reduce((s, v) => s + (extraDe(v.id).compartidos ?? 0), 0) : null;
  const conVideos = [...new Set(videos.map((v) => v.rifaId))];
  // En el celular el elegido va de primero: así se ve cuál es sin desplazar.
  const filtros = esCelular ? [...FILTROS.filter((f) => f.id === filtro), ...FILTROS.filter((f) => f.id !== filtro)] : FILTROS;
  const visibles = videos.filter((v) => (filtro === 'todos' || v.estado === filtro) && (rifaFiltro === 'todas' || v.rifaId === rifaFiltro));

  return (
    <Marco {...marco} claseContenido="rw-videos rw-cta">
      {titulo ?? (
        <Encabezado
          titulo="Mis videos"
          acciones={
            <>
              <Boton variante="secundario" href="/videos/como-se-muestran" comoEnlace={Link}>
                Cómo se muestran
              </Boton>
              <Boton variante="compra" icono="mas" href={RUTA_NUEVO_VIDEO} comoEnlace={Link}>
                Subir video
              </Boton>
              {menu}
            </>
          }
        />
      )}
      {filtro === 'todos' ? (
        <Bloque tono="pino" className="rw-ventas-video" aria-label="Lo que han logrado tus videos">
          <CifraMonumental valor={formatearCantidad(total.ventas)} etiqueta="Boletos vendidos por tus videos" detalle="Compras hechas hasta 24 horas después de ver un video" />
          <dl>
            <div>
              <dt>Vistas</dt>
              <dd>{formatearCantidad(total.vistas)}</dd>
            </div>
            <div>
              <dt>Guardados</dt>
              <dd>{formatearCantidad(total.guardados)}</dd>
            </div>
            <div>
              <dt>{compartidos === null ? 'Publicados' : 'Compartidos'}</dt>
              <dd>{formatearCantidad(compartidos ?? publicados.length)}</dd>
            </div>
          </dl>
        </Bloque>
      ) : null}
      <div className="rw-filtros-video" ref={esCelular ? undefined : alVerElegido}>
        <Chips etiqueta="Filtrar por estado">
          {filtros.map((f) => (
            <Chip key={f.id} seleccionado={filtro === f.id} cuenta={conteo[f.id]} alPresionar={() => setElegido(f.id)}>
              {f.texto}
            </Chip>
          ))}
        </Chips>
        {conVideos.length > 1 && !esCelular ? (
          <Selector
            aria-label="Filtrar por rifa"
            opciones={[{ valor: 'todas', etiqueta: 'Todas las rifas' }, ...conVideos.map((id) => ({ valor: id, etiqueta: rifaDe(id).titulo }))]}
            valor={rifaFiltro}
            alCambiar={setRifaFiltro}
          />
        ) : null}
      </div>

      {visibles.length === 0 ? (
        <div className="rw-filtro-vacio" role="status">
          <h2 className="rw-h2">{VACIOS[filtro]}</h2>
          {filtro === 'Retirado' ? <p className="rw-nota">Los que retires quedan aquí con sus cifras.</p> : null}
          <Boton
            variante="secundario"
            className="rw-aire-16"
            onClick={() => {
              setElegido('todos');
              setRifaFiltro('todas');
            }}
          >
            Ver todos
          </Boton>
        </div>
      ) : (
        <>
          <div className="rw-tabla-videos rw-solo-escritorio">
            <table>
              <thead>
                <tr>
                  <th scope="col">Video</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Vistas</th>
                  <th scope="col" className="rw-desde-1024">
                    Lo vieron todo
                  </th>
                  <th scope="col" className="rw-desde-1024">
                    Guardados
                  </th>
                  <th scope="col">Boletos</th>
                  <th scope="col">
                    <span className="cl-solo-lector">Acción</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((v) => {
                  const rifa = rifaDe(v.rifaId);
                  const completo = completoDe(v.id);
                  const cifras = conCifras(v);
                  return (
                    <tr key={v.id} onClick={() => router.push(`/videos/${v.id}`)}>
                      <td>
                        <div className="rw-celda-video">
                          <CuadroVideo video={v} premio={rifa.premio} duracion={v.duracion} apagado={v.estado === 'Retirado'} />
                          <div>
                            <b>{v.titulo}</b>
                            <span>{rifa.titulo}</span>
                            <span>{cuandoVideo(v, hoy)}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <EtiquetaVideo estado={v.estado} />
                      </td>
                      <td>{cifras ? formatearCantidad(v.vistas) : '—'}</td>
                      <td className="rw-desde-1024">{cifras && completo !== undefined ? `${completo} %` : '—'}</td>
                      <td className="rw-desde-1024">{cifras ? formatearCantidad(v.guardados) : '—'}</td>
                      <td className="is-fuerte">{cifras ? formatearCantidad(v.ventas) : '—'}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <Boton compacto variante={v.estado === 'Rechazado' ? 'principal' : 'secundario'} href={`/videos/${v.id}`} comoEnlace={Link} aria-label={`${v.estado === 'Rechazado' ? 'Corregir' : 'Ver'} «${v.titulo}»`}>
                          {v.estado === 'Rechazado' ? 'Corregir' : 'Ver'}
                        </Boton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="rw-tarjetas-video rw-solo-celular">
            {visibles.map((v) => {
              const rifa = rifaDe(v.rifaId);
              return (
                <li key={v.id}>
                  <Link href={`/videos/${v.id}`} aria-label={`${v.titulo}, ${v.estado}. Ver el video`}>
                    <CuadroVideo video={v} premio={rifa.premio} duracion={v.duracion} apagado={v.estado === 'Retirado'} className="is-grande" />
                    <span>
                      <EtiquetaVideo estado={v.estado} />
                      <b>{v.titulo}</b>
                      <small>{rifa.titulo}</small>
                      <small>Enviado el {formatearFecha(v.enviado)}</small>
                    </span>
                  </Link>
                  {v.estado === 'Rechazado' ? (
                    <>
                      {v.motivo ? <p>{v.motivo}</p> : null}
                      <Boton compacto variante="secundario" href={nuevaVersion(v)} comoEnlace={Link}>
                        Subir versión corregida
                      </Boton>
                    </>
                  ) : null}
                  {conCifras(v) ? (
                    <dl className="rw-cuentas is-arriba">
                      <div>
                        <dt>Vistas</dt>
                        <dd>{formatearCantidad(v.vistas)}</dd>
                      </div>
                      <div>
                        <dt>Guardados</dt>
                        <dd>{formatearCantidad(v.guardados)}</dd>
                      </div>
                      <div>
                        <dt>Boletos</dt>
                        <dd>{formatearCantidad(v.ventas)}</dd>
                      </div>
                    </dl>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {filtro === 'Rechazado' ? (
            <p className="rw-nota rw-aire-12 rw-videos__error">
              ¿Crees que es un error?{' '}
              <Link className="cl-enlace" href="/historial?seccion=soporte">
                Escríbenos
              </Link>
            </p>
          ) : (
            <p className="rw-nota rw-aire-12">Los boletos vendidos por video son una estimación.</p>
          )}
        </>
      )}
      {esCelular ? (
        <BarraAccion
          etiqueta="Subir video"
          accion={
            <Boton bloque variante="compra" icono="mas" href={RUTA_NUEVO_VIDEO} comoEnlace={Link}>
              Subir video
            </Boton>
          }
        />
      ) : null}
    </Marco>
  );
}
