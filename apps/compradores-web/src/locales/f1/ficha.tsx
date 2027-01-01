'use client';

/**
 * Piezas de la ficha de la rifa (C2; tableros Ficha*): galería con visor, «Así sale el ganador», garantías que se
 * cumplen, preguntas frecuentes de las reglas y tarjeta del rifador.
 */
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { fecha, hora, miles, nivelDe, nombreLoteria, numeroBoleto, type ParametrosCompra, type Rifa, type Rifador, type VideoFicha } from '@clover/datos-compradores';
import { fotoEnAncho } from '@clover/tokens/fotos';
import { Avatar, BotonIcono, FRASE_SIN_AUTORIZACION, Icono, InsigniaVerificado, useIdioma } from '@clover/ui-web';
import { FotoRifa } from '@/locales/kit';
import { esCombo } from '../compra2026/combo';
import { Modal } from './capas';
import { garantiasDe } from './garantias';
import { useVideoReal, useVideoSimulado } from './reproduccion';

/** «0:32» */
export function duracionVideo(segundos: number): string {
  const s = Math.floor(segundos);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/* ---------- Galería ---------- */

type Medio = { tipo: 'video' } | { tipo: 'foto'; imagen?: string } | { tipo: 'factura' };

/** Video, fotos del rifador y factura. Sin fotos, el dibujo de la categoría: nunca una foto de archivo. */
/** Siempre hay al menos uno: sin video ni fotos va el dibujo de la categoría. */
type ListaMedios = [Medio, ...Medio[]];

function mediosDe(rifa: Rifa, video: VideoFicha | null, conFactura = true): ListaMedios {
  const fotos = rifa.fotos?.length ? rifa.fotos : rifa.portada ? [rifa.portada] : [];
  const [primero = { tipo: 'foto' }, ...resto]: Medio[] = [
    ...(video ? [{ tipo: 'video' } as const] : []),
    ...(esCombo(rifa) && fotos.length > 1 ? [{ tipo: 'foto' } as const] : []),
    ...(fotos.length ? fotos.map((imagen) => ({ tipo: 'foto', imagen }) as const) : video ? [] : [{ tipo: 'foto' } as const]),
    ...(conFactura && rifa.garantias.premioVerificado ? [{ tipo: 'factura' } as const] : []),
  ];
  return [primero, ...resto];
}

function nombreMedio(m: Medio, medios: Medio[], video: VideoFicha | null, rifa: Rifa): string {
  if (m.tipo === 'video') return `Video del premio, ${duracionVideo(video?.duracion ?? 0)}`;
  if (m.tipo === 'factura') return esCombo(rifa) ? 'Papeles de los premios' : 'Factura del premio';
  if (esCombo(rifa) && !m.imagen) return 'Todos los premios';
  return `Foto ${medios.filter((x) => x.tipo === 'foto' && x.imagen).indexOf(m) + 1 || 1}`;
}

/** Una foto se ve sola; el mosaico de los premios de un combo es el medio que no trae foto propia. */
function Imagen({ medio, rifa, video, uso = 'grande' }: { medio: Medio; rifa: Rifa; video: VideoFicha | null; uso?: 'grande' | 'mini' }) {
  const propia = medio.tipo === 'video' ? video?.portada : medio.tipo === 'foto' ? medio.imagen : undefined;
  const como = { chica: uso === 'mini', prioritaria: uso === 'grande' };
  return <FotoRifa rifa={propia ? { nombre: rifa.nombre, categoria: rifa.categoria, portada: propia } : rifa} {...como} />;
}

export function Galeria({ rifa, video }: { rifa: Rifa; video: VideoFicha | null }) {
  const { t } = useIdioma();
  const medios = mediosDe(rifa, video);
  const [elegido, setElegido] = useState(0);
  const [grande, setGrande] = useState(false);
  const i = Math.min(elegido, medios.length - 1);
  const medio = medios[i] ?? medios[0];
  const factura = `/rifas/${rifa.id}/garantias?ver=premio`;
  return (
    <div className="cw-galeria" role="region" aria-roledescription="carrusel" aria-label={t(`Fotos y video de ${rifa.nombre}`)}>
      <div className="cw-galeria__principal">
        {medio.tipo === 'factura' ? (
          <div className="cw-galeria__factura">
            <Icono nombre="factura" tamano={48} />
            <Link className="cl-btn cl-btn--secundario" href={factura}>
              {t(esCombo(rifa) ? 'Ver los papeles' : 'Ver la factura')}
            </Link>
          </div>
        ) : (
          <button
            type="button"
            className="cw-galeria__abrir"
            aria-label={t(medio.tipo === 'video' ? `Ver video del premio, ${duracionVideo(video?.duracion ?? 0)}` : `Ver en grande: ${nombreMedio(medio, medios, video, rifa)}`)}
            onClick={() => setGrande(true)}
          >
            <Imagen medio={medio} rifa={rifa} video={video} />
          </button>
        )}
        {medio.tipo === 'video' && video && (
          <span className="cw-galeria__video cl-vidrio cl-vidrio--oscuro" aria-hidden="true">
            <Icono nombre="reproducir" tamano={16} />
            {t(`Ver video · ${duracionVideo(video.duracion)}`)}
          </span>
        )}
        {medios.length > 1 && (
          <span className="cw-galeria__cuenta cl-vidrio cl-vidrio--oscuro" aria-live="polite">
            <span className="cl-oculto">{t(nombreMedio(medio, medios, video, rifa))}, </span>
            {i + 1} / {medios.length}
          </span>
        )}
      </div>
      {medios.length > 1 && (
        <div className="cw-galeria__minis">
          {medios.map((m, k) => (
            <button key={k} type="button" className={m.tipo === 'factura' ? 'is-factura' : undefined} aria-current={k === i ? 'true' : undefined} aria-label={t(nombreMedio(m, medios, video, rifa))} onClick={() => setElegido(k)}>
              {m.tipo === 'factura' ? (
                <>
                  <Icono nombre="documento" tamano={24} />
                  {t(esCombo(rifa) ? 'Papeles' : 'Factura')}
                </>
              ) : (
                <Imagen medio={m} rifa={rifa} video={video} uso="mini" />
              )}
              {m.tipo === 'video' && <Icono nombre="reproducir" tamano={24} className="cw-galeria__play" />}
            </button>
          ))}
        </div>
      )}
      <Medios abierto={grande} alCerrar={() => setGrande(false)} rifa={rifa} video={video} medios={mediosDe(rifa, video, false)} inicial={i} />
    </div>
  );
}

/**
 * La galería de la app: fotos a sangre que se pasan con el dedo, «Ver video» y, si hay varias, cuál se ve.
 * En un combo, primero el mosaico y luego las fotos de cada premio.
 */
export function GaleriaCelular({ rifa, video }: { rifa: Rifa; video: VideoFicha | null }) {
  const { t } = useIdioma();
  const combo = esCombo(rifa);
  const propias = rifa.fotos?.length ? rifa.fotos : rifa.portada ? [rifa.portada] : [];
  const deLosPremios = (rifa.premios ?? []).flatMap((p) => (p.fotos?.length ? p.fotos : p.portada ? [p.portada] : []));
  const [primera = { tipo: 'foto' }, ...resto]: Medio[] = combo ? [{ tipo: 'foto' }, ...deLosPremios.map((imagen) => ({ tipo: 'foto', imagen }) as const)] : propias.map((imagen) => ({ tipo: 'foto', imagen }) as const);
  const fotos: ListaMedios = [primera, ...resto];
  const medios: ListaMedios = video ? [{ tipo: 'video' }, ...fotos] : fotos;
  const [pagina, setPagina] = useState(0);
  const [abierto, setAbierto] = useState<number | null>(null);
  return (
    <div className="ca-galeria" role="region" aria-roledescription="carrusel" aria-label={t(`Fotos y video de ${rifa.nombre}`)}>
      <div className="ca-galeria__fotos" onScroll={(e) => setPagina(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
        {fotos.map((m, k) => (
          <button key={k} type="button" aria-label={t(`Ver en grande: ${nombreMedio(m, fotos, video, rifa)}`)} onClick={() => setAbierto(medios.length - fotos.length + k)}>
            <Imagen medio={m} rifa={rifa} video={video} />
          </button>
        ))}
      </div>
      <div className="ca-galeria__sobre">
        {video && (
          <button type="button" className="cl-vidrio cl-vidrio--oscuro" aria-label={t(`Ver video del premio, ${duracionVideo(video.duracion)}`)} onClick={() => setAbierto(0)}>
            <Icono nombre="reproducir" tamano={16} />
            {t('Ver video')}
          </button>
        )}
        {fotos.length > 1 && (
          <span className="cl-vidrio cl-vidrio--oscuro" aria-live="polite">
            <span className="cl-oculto">{t(nombreMedio(fotos[pagina] ?? primera, fotos, video, rifa))}, </span>
            {pagina + 1} / {fotos.length}
          </span>
        )}
      </div>
      <Medios abierto={abierto !== null} alCerrar={() => setAbierto(null)} rifa={rifa} video={video} medios={medios} inicial={abierto ?? 0} />
    </div>
  );
}

/** Video y fotos en grande (FichaVideo). */
function Medios({ abierto, alCerrar, rifa, video, medios, inicial }: { abierto: boolean; alCerrar: () => void; rifa: Rifa; video: VideoFicha | null; medios: ListaMedios; inicial: number }) {
  const { t } = useIdioma();
  return (
    <Modal abierto={abierto} alEscape={alCerrar} etiqueta={t(`Video y fotos de ${rifa.nombre}`)} className="cw-medios cl-negativo">
      <ContenidoMedios alCerrar={alCerrar} rifa={rifa} video={video} medios={medios} inicial={Math.min(inicial, medios.length - 1)} />
    </Modal>
  );
}

function ContenidoMedios({ alCerrar, rifa, video, medios, inicial }: { alCerrar: () => void; rifa: Rifa; video: VideoFicha | null; medios: ListaMedios; inicial: number }) {
  const { t } = useIdioma();
  const [i, setI] = useState(inicial);
  const [pausado, setPausado] = useState(false);
  const [sonido, setSonido] = useState(false);
  const medio = medios[i] ?? medios[0];
  const esVideo = medio.tipo === 'video' && video !== null;
  const duracion = video?.duracion ?? 0;
  const refVideo = useRef<HTMLVideoElement>(null);
  const clave = esVideo ? (video.fuente ?? 'ejemplo') : null;
  const real = useVideoReal({
    ref: refVideo,
    clave,
    fuente: video?.fuente,
    reproduciendo: esVideo && !pausado,
    velocidad: 1,
    alAvanzar: () => {},
    alTerminar: () => real.reiniciar(),
    alBloquear: () => setPausado(true),
  });
  const simulado = useVideoSimulado({
    clave,
    duracion,
    reproduciendo: esVideo && !pausado && !video.fuente,
    velocidad: 1,
    alTerminar: () => simulado.reiniciar(),
  });
  const avance = video?.fuente ? real.avance : simulado.avance;
  const noCargo = esVideo && Boolean(video.fuente) && !real.fuente;
  const mover = useCallback((paso: number) => setI((n) => Math.min(medios.length - 1, Math.max(0, n + paso))), [medios.length]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') mover(1);
      if (e.key === 'ArrowLeft') mover(-1);
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [mover]);
  return (
    <>
      <div className="cw-medios__cabeza">
        <p>{t(rifa.nombre)}</p>
        <span aria-live="polite">
          {i + 1} / {medios.length}
        </span>
        <BotonIcono icono="cerrar" variante="sobre-video" etiqueta={t('Cerrar')} onClick={alCerrar} data-foco-inicial />
      </div>
      <div className={`cw-medios__medio${esVideo ? ' is-video' : ''}`}>
        <Imagen medio={medio} rifa={rifa} video={video} />
        {esVideo && real.fuente && (
          <video ref={refVideo} className="cw-medios__video" src={real.fuente} poster={video.portada && fotoEnAncho(video.portada, 800)} muted={!sonido} playsInline preload="auto" tabIndex={-1} aria-label={t('Video del premio')} {...real.eventos} />
        )}
        {noCargo && (
          <p className="cw-medios__aviso cl-vidrio cl-vidrio--oscuro" role="status">
            {t('No pudimos cargar el video. Revisa tu conexión e inténtalo de nuevo.')}
          </p>
        )}
        {esVideo && !noCargo && (
          <div className="cw-medios__mandos cl-vidrio cl-vidrio--oscuro">
            <button type="button" className="cl-btn-icono" aria-label={t(pausado ? 'Reproducir' : 'Pausar')} onClick={() => setPausado(!pausado)}>
              <Icono nombre={pausado ? 'reproducir' : 'pausa'} tamano={20} />
            </button>
            <span className="cw-medios__avance" aria-hidden="true">
              <i style={{ width: `${avance * 100}%` }} />
            </span>
            <span className="cw-medios__tiempo">
              {t(duracionVideo(avance * duracion))} / {t(duracionVideo(duracion))}
            </span>
            <button type="button" className="cl-btn-icono" aria-label={t(sonido ? 'Quitar el sonido' : 'Activar el sonido')} aria-pressed={sonido} onClick={() => setSonido(!sonido)}>
              <Icono nombre={sonido ? 'volumen' : 'silencio'} tamano={20} />
            </button>
          </div>
        )}
      </div>
      {medios.length > 1 && (
        <>
          <BotonIcono className="cw-medios__flecha cw-medios__flecha--izq" icono="atras" variante="sobre-video" etiqueta={t('Anterior')} deshabilitado={i === 0} onClick={() => mover(-1)} />
          <BotonIcono className="cw-medios__flecha cw-medios__flecha--der" icono="adelante" variante="sobre-video" etiqueta={t('Siguiente')} deshabilitado={i === medios.length - 1} onClick={() => mover(1)} />
        </>
      )}
    </>
  );
}

/* ---------- Así sale el ganador ---------- */

/** Las cifras que se muestran, cuántas cuentan y la frase, con un número de esa rifa. */
export function ejemploSorteo(rifa: Rifa): { cifras: string[]; cuentan: number; frase: string } {
  const cuentan = rifa.reglaSorteo.cifrasQueCuentan;
  const r = rifa.resultado;
  // Con serie, la primera cifra sale de la serie y las otras cuatro del premio mayor.
  if (!r && rifa.reglaSorteo.usaSerie && cuentan === 5) return { cifras: [...'35427'], cuentan, frase: 'En este ejemplo gana el 35427.' };
  // Con resultado, el de verdad; sin él, un ejemplo. Lo que no cuenta se pinta apagado.
  const premio = r ? `${rifa.reglaSorteo.usaSerie ? (r.serie ?? '') : ''}${r.premioMayor}` : cuentan < 4 ? `${'4'.repeat(4 - cuentan)}${'0427'.slice(-cuentan)}` : '00427'.padStart(cuentan, '0').slice(-cuentan);
  const termina = premio.slice(-cuentan);
  return { cifras: [...premio.slice(-Math.max(4, cuentan))], cuentan, frase: r ? `Terminó en ${termina}: ganó el ${r.numeroGanador}.` : `Si termina en ${termina}, gana el ${numeroBoleto(termina, rifa.cifras)}.` };
}

export function AsiSaleElGanador({ rifa, cierre, celular }: { rifa: Rifa; cierre?: boolean; /** Con las cifras antes de la frase, como en la app. */ celular?: boolean }) {
  const { t } = useIdioma();
  const ejemplo = ejemploSorteo(rifa);
  // Con las cuatro cifras, la app lo dice con el número entero.
  const entero = celular && !rifa.resultado && ejemplo.cuentan === 4;
  const { cifras, cuentan, frase } = entero ? { cifras: [...'4427'], cuentan: 4, frase: `Si sale 4427, gana el ${numeroBoleto('4427', rifa.cifras)}.` } : ejemplo;
  const loteria = nombreLoteria(rifa.loteria);
  const conSerie = rifa.reglaSorteo.usaSerie && cifras.length === 5 && cuentan === 5;
  return (
    <section className={`cw-ganador cl-bloque cl-bloque--pino${celular ? ' ca-ganador' : ''}`} aria-labelledby="sec-ganador">
      <div>
        <h2 id="sec-ganador">{t(rifa.resultado ? 'Así salió el ganador' : 'Así sale el ganador')}</h2>
        <p className="cw-ganador__regla">
          {t(!rifa.loteria ? (cuentan === 1 ? 'Cuenta la última cifra del número al azar.' : `Cuentan las ${cuentan} últimas cifras del número al azar.`) : conSerie ? `Cuentan la última cifra de la serie y las 4 del premio mayor de la ${loteria}.` : rifa.reglaSorteo.usaSerie ? `Con la serie y el premio mayor de la ${loteria}. ${rifa.reglaSorteo.descripcion}` : `Cuentan las ${cuentan} últimas cifras del premio mayor de la ${loteria}.`)}
        </p>
        <p className="cw-ganador__frase">{t(frase)}</p>
        {cierre && (
          <p className="cw-ganador__cierre">
            {t(`Las ventas cierran el ${fecha(rifa.cierreVentas)} a las ${hora(rifa.cierreVentas)}.`)}
          </p>
        )}
      </div>
      <p className="cw-ganador__cifras" role="img" aria-label={t(`${rifa.resultado ? 'Resultado' : 'Ejemplo'}: ${cifras.join(' ')}. Cuentan las ${cuentan} últimas.`)}>
        {cifras.map((c, i) => (
          <span key={i} className={[i >= cifras.length - cuentan ? 'is-cuenta' : '', conSerie && i === 0 ? 'is-serie' : ''].filter(Boolean).join(' ') || undefined}>
            {c}
            {conSerie && i < 2 && <small>{t(i === 0 ? 'Serie' : 'Premio mayor')}</small>}
          </span>
        ))}
      </p>
    </section>
  );
}

/* ---------- Garantías, reglas y rifador ---------- */

export function TituloSeccion({ titulo, accion, id }: { titulo: ReactNode; accion?: ReactNode; id: string }) {
  return (
    <div className="cw-larifa__titulo">
      <h2 id={id}>{titulo}</h2>
      {accion}
    </div>
  );
}

/** Solo las que esa rifa cumple, y la frase si todavía no tiene autorización. */
export function GarantiasFicha({ rifa, rifador, parametros }: { rifa: Rifa; rifador: Rifador; parametros: ParametrosCompra | null }) {
  const { t } = useIdioma();
  const cinco = nivelDe(rifa) === 'cinco';
  const respaldo = rifa.garantias.respaldo;
  return (
    <section className="cw-larifa__garantias" aria-labelledby="sec-garantias">
      <TituloSeccion
        id="sec-garantias"
        titulo={t(cinco ? '5 garantías' : 'Garantías')}
        accion={
          <Link className="cl-enlace" href={`/rifas/${rifa.id}/garantias`}>
            {t('Ver comprobantes')}
          </Link>
        }
      />
      <ul className="cw-garantias">
        {garantiasDe(rifa, rifador, parametros)
          .filter((g) => g.cumplida && !(g.tipo === 'poliza' && respaldo))
          .map((g) => (
            <li key={g.tipo}>
              <span className="cl-icono-caja">{g.tipo === 'rifador' ? <InsigniaVerificado tamano={24} tono="pino" decorativo /> : <Icono nombre={g.icono} />}</span>
              <span>
                <b>{t(g.titulo)}</b>
                <small>{t(g.corto)}</small>
              </span>
              <Icono nombre="check" tamano={20} className="cw-garantias__ok" />
            </li>
          ))}
      </ul>
      {respaldo && (
        <Link className="cw-respaldo-fila" href={`/respaldos/${encodeURIComponent(respaldo)}`}>
          <span className="cl-icono-caja">
            <Icono nombre="poliza" />
          </span>
          <span>
            <b>{t('Entrega respaldada por Clover')}</b>
            <small>{t(esCombo(rifa) ? 'Si falta alguno en 30 días, respondemos nosotros' : 'Si el rifador no te entrega en 30 días, respondemos nosotros')}</small>
          </span>
          <Icono nombre="adelante" tamano={20} />
        </Link>
      )}
      {!cinco && (
        <p className="cw-nota">
          <Icono nombre="info" tamano={20} />
          {t(FRASE_SIN_AUTORIZACION)}
        </p>
      )}
    </section>
  );
}

export function Plegable({ titulo, abierto, children }: { titulo: string; abierto?: boolean; children: ReactNode }) {
  const { t } = useIdioma();
  return (
    <details className="cw-plegable" {...(abierto ? { open: true } : {})}>
      <summary>
        {t(titulo)}
        <Icono nombre="abajo" tamano={20} />
      </summary>
      <p>{children}</p>
    </details>
  );
}

export function TarjetaRifador({ rifador, siguiendo, alSeguir }: { rifador: Rifador; siguiendo: boolean; alSeguir: () => void }) {
  const { t } = useIdioma();
  return (
    <section className="cw-rifador cw-tarjeta" aria-label={t('Quién rifa')}>
      <Link className="cw-rifador__quien" href={`/rifadores/${rifador.id}`}>
        <span className="cw-rifador__avatar">
          <Avatar nombre={rifador.nombre} iniciales={rifador.iniciales} {...(rifador.foto ? { imagen: rifador.foto } : {})} rifador decorativo />
          {rifador.verificado && <InsigniaVerificado tamano={20} />}
        </span>
        <span>
          <b>{t(rifador.nombre)}</b>
          <small>
            {t(`${miles(rifador.rifasRealizadas)} ${rifador.rifasRealizadas === 1 ? 'rifa realizada' : 'rifas realizadas'} · ${miles(rifador.premiosEntregados)} ${rifador.premiosEntregados === 1 ? 'premio entregado' : 'premios entregados'}`)}
          </small>
          <small>
            {t(`${rifador.ciudad} · En Clover desde ${rifador.enCloverDesde} · ${miles(rifador.seguidores)} ${rifador.seguidores === 1 ? 'seguidor' : 'seguidores'}`)}
          </small>
        </span>
      </Link>
      <div className="cw-rifador__botones">
        <button className="cl-btn cl-btn--secundario cl-btn--compacto" type="button" aria-pressed={siguiendo} onClick={alSeguir}>
          <Icono nombre={siguiendo ? 'siguiendo' : 'seguir'} tamano={20} />
          {t(siguiendo ? 'Siguiendo' : 'Seguir')}
        </button>
        <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href={`/mensajes/nueva?rifador=${encodeURIComponent(rifador.id)}`}>
          <Icono nombre="mensajes" tamano={20} />
          {t('Escribirle')}
        </Link>
      </div>
    </section>
  );
}
