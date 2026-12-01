'use client';

/**
 * R21 · Mis videos (diseno/rweb/f7.md §R21): métricas del mes, chips por estado, tabla y
 * panel de detalle. Los cuatro estados se distinguen sin color (ícono, palabra y tratamiento).
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState, type CSSProperties } from 'react';
import { formatearCantidad, formatearFecha, type Video } from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { AvisoBreve, DialogoConfirmar, EtiquetaVideo, SobreimpresionLegal, type DatosAviso } from './comun';
import { FILTROS, cifraOGuion, contarPorEstado, lineaVideo, metricasDelMes, type FiltroVideo } from './logica';
import { ConCifras } from './texto';

/** Ruta de R20 para empezar un video nuevo (sin nada cargado). */
export const RUTA_NUEVO_VIDEO = '/videos/nuevo?estado=eligiendo';

interface RifaCorta {
  id: string;
  titulo: string;
  estado: string;
  autorizacion?: string | undefined;
}

export function PantallaVideos() {
  const variante = useVariante();
  const repo = useRepositorio();
  const router = useRouter();
  const [vuelta, setVuelta] = useState(0);
  const carga = useDatos(
    async (r) => {
      const [videos, rifas, pasadas, sesion] = await Promise.all([r.listarVideos(), r.listarRifas(), r.listarHistorial(), r.obtenerSesion()]);
      const lista: RifaCorta[] = [
        ...rifas.map((x) => ({ id: x.id, titulo: x.titulo, estado: x.estado, autorizacion: x.autorizacion })),
        ...pasadas.map((x) => ({ id: x.id, titulo: x.titulo, estado: x.estado })),
      ];
      return { videos, rifas: lista, hoy: sesion?.hoy ?? videos[0]?.enviado ?? '' };
    },
    [vuelta],
  );
  const [filtro, setFiltro] = useState<FiltroVideo>('todos');
  const [rifaFiltro, setRifaFiltro] = useState('todas');
  const [elegido, setElegido] = useState<string | null>(null);
  const [retirar, setRetirar] = useState<Video | null>(null);
  const [retirados, setRetirados] = useState<string[]>([]);
  const [aviso, setAviso] = useState<DatosAviso | null>(null);
  const cerrarAviso = useCallback(() => setAviso(null), []);

  const datos = carga.estado === 'listo' ? carga.datos : null;
  const videos = useMemo(() => (variante === 'vacio' ? [] : (datos?.videos ?? [])), [datos, variante]);
  const visibles = videos.filter((v) => (filtro === 'todos' || v.estado === filtro) && (rifaFiltro === 'todas' || v.rifaId === rifaFiltro));
  const porDefecto = useMemo(() => {
    const quiere = variante === 'rechazado' ? 'Rechazado' : 'Publicado';
    return videos.find((v) => v.estado === quiere) ?? videos[0] ?? null;
  }, [videos, variante]);
  const actual = videos.find((v) => v.id === elegido) ?? porDefecto;
  const dialogoRetirar = retirar ?? (variante === 'retirar' && actual?.estado === 'Publicado' && elegido === null ? actual : null);

  const subir = (
    <button className="cl-btn" type="button" onClick={() => router.push(RUTA_NUEVO_VIDEO)}>
      <Icono nombre="subir" tamano={20} />
      Subir video
    </button>
  );

  if (variante === 'cargando' || carga.estado === 'cargando') {
    return (
      <MarcoEscritorio activo="videos" migas="Videos" titulo="Mis videos" acciones={subir}>
        <Cargando texto="Cargando tus videos…" filas={4} />
      </MarcoEscritorio>
    );
  }
  if (variante === 'error' || carga.estado === 'error' || !datos) {
    return (
      <MarcoEscritorio activo="videos" migas="Videos" titulo="Mis videos" acciones={subir}>
        <ErrorCarga titulo="No pudimos cargar tus videos." reintentar={carga.recargar} />
      </MarcoEscritorio>
    );
  }

  const rifaDe = (id: string) => datos.rifas.find((r) => r.id === id);
  const hayRifaEnVenta = datos.rifas.some((r) => r.estado === 'En venta');

  if (videos.length === 0) {
    return (
      <MarcoEscritorio activo="videos" migas="Videos" titulo="Mis videos" acciones={subir} claseContenido="w7-contenido w7-vacio-centro">
        <div className="cl-estado w7-estado-ancho">
          <span className="cl-icono-caja cl-icono-caja--l">
            <Icono nombre="video" tamano={48} />
          </span>
          {hayRifaEnVenta ? (
            <>
              <h2 className="cl-estado__titulo">Aún no tienes videos</h2>
              <p className="cl-estado__texto">Los videos cortos ayudan a que los compradores conozcan el premio. Cada video va ligado a una rifa en venta.</p>
              <div className="cl-grupo-botones">{subir}</div>
            </>
          ) : (
            <>
              <h2 className="cl-estado__titulo">Aún no tienes videos</h2>
              <p className="cl-estado__texto">Para subir un video necesitas una rifa en venta.</p>
              <div className="cl-grupo-botones">
                <Link className="cl-btn" href="/rifas">
                  Ir a Mis rifas
                </Link>
              </div>
            </>
          )}
        </div>
      </MarcoEscritorio>
    );
  }

  const conteo = contarPorEstado(videos);
  const m = metricasDelMes(videos, datos.hoy);

  const confirmarRetiro = async (v: Video) => {
    setRetirar(null);
    await repo.retirarVideo(v.id);
    setRetirados((r) => [...r, v.id]);
    setElegido(v.id);
    setAviso({ texto: 'Retiramos el video.' });
    setVuelta((n) => n + 1);
  };

  const compartir = async (v: Video) => {
    const rifa = rifaDe(v.rifaId);
    const texto = `${v.titulo} · ${rifa?.titulo ?? ''}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: v.titulo, text: texto });
        return;
      }
      await navigator.clipboard?.writeText(texto);
      setAviso({ texto: 'Copiamos el enlace del video.' });
    } catch {
      /* el usuario canceló */
    }
  };

  return (
    <MarcoEscritorio
      activo="videos"
      migas="Videos"
      titulo="Mis videos"
      acciones={subir}
      claseContenido="w7-contenido w7-r21"
      capas={
        dialogoRetirar ? (
          <DialogoConfirmar
            titulo="¿Retirar este video?"
            confirmar="Retirar video"
            alCerrar={() => {
              setRetirar(null);
              if (actual) setElegido(actual.id);
            }}
            alConfirmar={() => void confirmarRetiro(dialogoRetirar)}
          >
            <div className="w7-dialogo-objeto">
              <span className="w7-mini w7-mini--36">
                <Icono nombre="reproducir" tamano={16} />
              </span>
              <div className="w7-pila-1">
                <span className="w7-fuerte">{dialogoRetirar.titulo}</span>
                <span className="w7-mono-pie">{lineaVideo(dialogoRetirar)}</span>
              </div>
            </div>
            <p>Deja de verse en Descubrir y en tu perfil. Sus cifras se guardan. No se puede volver a publicar: tendrías que subirlo otra vez.</p>
          </DialogoConfirmar>
        ) : null
      }
    >
      <div className="w7-col w7-pila-4">
        <section className="w7-metricas" aria-label="Resumen del mes">
          <div className="w7-separa">
            <span className="w7-pie">{m.titulo}</span>
            <label className="w7-fila w7-pie r7-select-pie">
              <span className="cl-oculto">Filtrar por rifa</span>
              <select value={rifaFiltro} onChange={(e) => setRifaFiltro(e.target.value)}>
                <option value="todas">Todas las rifas</option>
                {datos.rifas
                  .filter((r) => videos.some((v) => v.rifaId === r.id))
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.titulo}
                    </option>
                  ))}
              </select>
              <Icono nombre="abajo" tamano={16} />
            </label>
          </div>
          <div className="w7-metricas__cifras" aria-live="polite">
            <div>
              <span className="w7-cifra">{formatearCantidad(m.vistas)}</span>
              <span>vistas</span>
            </div>
            <div>
              <span className="w7-cifra">{formatearCantidad(m.guardados)}</span>
              <span>guardados</span>
            </div>
            <div>
              <span className="w7-cifra">{formatearCantidad(m.ventas)}</span>
              <span>boletos vendidos</span>
            </div>
          </div>
        </section>
        <div className="cl-chips w7-chips-12" role="group" aria-label="Filtrar por estado">
          {FILTROS.map((f) => (
            <button key={f.id} className="cl-chip" type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
              {f.texto} <span className="cl-chip__cuenta">{conteo[f.id]}</span>
            </button>
          ))}
        </div>
        {visibles.length === 0 ? (
          <p className="w7-ayuda" role="status">
            {FILTROS.find((f) => f.id === filtro)?.vacio || 'No tienes videos de esta rifa.'}
          </p>
        ) : (
          <div className="w7-tabla-tarjeta">
            <table className="cl-tabla">
              <colgroup>
                <col style={{ width: 280 }} />
                <col style={{ width: 116 }} />
                <col style={{ width: 72 }} />
                <col style={{ width: 90 }} />
                <col style={{ width: 82 }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Video</th>
                  <th>Estado</th>
                  <th className="cl-tabla__num">Vistas</th>
                  <th className="cl-tabla__num">Guardados</th>
                  <th className="cl-tabla__num w7-envuelve">Boletos vendidos</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((v) => (
                  <tr key={v.id} aria-selected={actual?.id === v.id} onClick={() => setElegido(v.id)}>
                    <td>
                      <div className="w7-celda-video">
                        <span className={`w7-mini w7-mini--40${v.estado === 'Retirado' ? ' is-retirado' : ''}`}>
                          <Icono nombre="reproducir" tamano={16} />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <button className="cl-tabla__principal r7-fila-boton" type="button" onClick={() => setElegido(v.id)} aria-pressed={actual?.id === v.id}>
                            {v.titulo}
                          </button>
                          <span className="cl-tabla__sub">{rifaDe(v.rifaId)?.titulo ?? v.rifaId}</span>
                          <span className="cl-tabla__sub cl-mono">{lineaVideo(v)}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <EtiquetaVideo estado={v.estado} />
                    </td>
                    <td className="cl-tabla__dato cl-tabla__num">{cifraOGuion(v, v.vistas)}</td>
                    <td className="cl-tabla__dato cl-tabla__num">{cifraOGuion(v, v.guardados)}</td>
                    <td className="cl-tabla__dato cl-tabla__num">{cifraOGuion(v, v.ventas)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="w7-fila w7-pie" style={{ alignItems: 'flex-start' }}>
          <Icono nombre="info" tamano={16} />
          <span>Boletos vendidos: compras hechas en las 24 horas siguientes a ver el video, por la misma persona. Es una estimación.</span>
        </p>
      </div>
      {actual ? (
        <Detalle
          video={actual}
          rifa={rifaDe(actual.rifaId)}
          hoy={datos.hoy}
          retiradoPorTi={retirados.includes(actual.id)}
          alRetirar={() => setRetirar(actual)}
          alCompartir={() => void compartir(actual)}
        />
      ) : null}
      <AvisoBreve aviso={aviso} alCerrar={cerrarAviso} />
    </MarcoEscritorio>
  );
}

function Detalle({
  video: v,
  rifa,
  hoy,
  retiradoPorTi,
  alRetirar,
  alCompartir,
}: {
  video: Video;
  rifa: RifaCorta | undefined;
  hoy: string;
  retiradoPorTi: boolean;
  alRetirar: () => void;
  alCompartir: () => void;
}) {
  const [verbo, resto] = lineaVideo(v).split(/ el /);
  const marco = (estilo?: CSSProperties) => (
    <div className="w7-video w7-video--216" style={estilo}>
      <span className="w7-video__play">
        <Icono nombre="reproducir" />
      </span>
      <div className="w7-video__velo">
        <SobreimpresionLegal autorizacion={rifa?.autorizacion} partida />
      </div>
    </div>
  );
  return (
    <aside className="w7-detalle" aria-label="Detalle del video" aria-live="polite" style={v.estado === 'Rechazado' ? { gap: 16 } : undefined}>
      <div className="w7-pila-2">
        <div className="w7-separa">
          <EtiquetaVideo estado={v.estado} />
          <span className="w7-mono-pie">Código {v.id}</span>
        </div>
        <h2 className="cl-h3">{v.titulo}</h2>
        <p className="w7-pie">
          {rifa?.titulo ?? v.rifaId} · {verbo} el <span className="w7-mono">{resto}</span>
        </p>
      </div>
      {v.estado === 'Rechazado' ? (
        <>
          <div className="w7-motivo">
            <span className="cl-campo__etiqueta w7-fuerte">Motivo</span>
            <p>
              <ConCifras texto={v.motivo ?? ''} />
            </p>
            <Link className="w7-enlace" href="/historial?seccion=soporte">
              ¿Crees que es un error? Escríbenos
            </Link>
          </div>
          <Link className="cl-btn cl-btn--bloque" href={`/videos/nuevo?estado=eligiendo&rifa=${encodeURIComponent(v.rifaId)}`}>
            Subir versión corregida
          </Link>
          {marco({ width: 196, height: 348 })}
        </>
      ) : (
        <div className="w7-detalle__video">
          {marco()}
          <div className="w7-pila-4">
            {v.estado === 'En revisión' ? (
              <p className="w7-pie">Lo revisa una persona del equipo de Clover. Las cifras aparecen cuando se publique.</p>
            ) : (
              <>
                <div>
                  <span className="w7-cifra" style={{ display: 'block' }}>
                    {formatearCantidad(v.vistas)}
                  </span>
                  <span className="w7-gris">vistas</span>
                </div>
                <div>
                  <span className="w7-cifra" style={{ display: 'block' }}>
                    {formatearCantidad(v.guardados)}
                  </span>
                  <span className="w7-gris">guardados</span>
                </div>
                <div>
                  <span className="w7-cifra" style={{ display: 'block' }}>
                    {formatearCantidad(v.ventas)}
                  </span>
                  <span className="w7-gris">boletos vendidos</span>
                </div>
                <p className="w7-pie">
                  Datos al <span className="w7-mono">{formatearFecha(hoy)}</span>
                </p>
              </>
            )}
          </div>
        </div>
      )}
      {v.estado === 'Retirado' ? (
        <p className="w7-pie">
          {retiradoPorTi ? (
            <>
              Lo retiraste el <span className="w7-mono">{formatearFecha(hoy)}</span>.
            </>
          ) : (
            'Se retiró solo cuando cerraron las ventas de la rifa. Los videos se muestran mientras su rifa está en venta.'
          )}
        </p>
      ) : null}
      {v.estado === 'Publicado' ? (
        <div className="cl-grupo-botones" style={{ flexWrap: 'nowrap' }}>
          <button className="cl-btn" type="button" style={{ flex: 1 }} onClick={alCompartir}>
            <Icono nombre="compartir" tamano={20} />
            Compartir
          </button>
          <button className="cl-btn cl-btn--secundario" type="button" style={{ flex: 1 }} onClick={alRetirar}>
            Retirar video
          </button>
        </div>
      ) : null}
      {v.estado === 'En revisión' ? (
        <button className="cl-btn cl-btn--secundario" type="button" disabled title="La API todavía no permite cancelar un envío.">
          Cancelar envío
        </button>
      ) : null}
    </aside>
  );
}
