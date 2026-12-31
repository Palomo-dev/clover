'use client';

/** Piezas de los videos (R20 y R21): etiqueta de estado, cuadro, reproductor 9:16 con su franja, reglas y la página sin menú. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { EstadoVideo, Rifa, Video } from '@clover/datos-rifadores';
import { Boton, Etiqueta, Icono, Logo } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Encabezado, Migas, MiniaturaPremio } from '@/locales/kit';
import { useFoto } from '@/locales/f7m/comun';
import { EnlaceSalida, Marco } from '@/locales/marcos';
import { Pie } from '@/locales/marco/navegacion';
import { DEBE_TENER, NO_PUEDE_TENER, REGLAS_VIDEO, SIN_AUTORIZACION } from './reglas-video';
import { useFotoPremio, type PremioConFoto } from '@/datos/fotos';

const ESTADOS: Record<EstadoVideo, { icono: NombreIcono; tono: 'activa' | 'exito' | 'alerta' | 'neutra' }> = {
  'En revisión': { icono: 'reloj', tono: 'exito' },
  Publicado: { icono: 'check', tono: 'activa' },
  Rechazado: { icono: 'alerta', tono: 'alerta' },
  Retirado: { icono: 'pausa', tono: 'neutra' },
};

export function EtiquetaVideo({ estado }: { estado: EstadoVideo }) {
  const e = ESTADOS[estado];
  return (
    <Etiqueta tono={e.tono} icono={e.icono} className={`rw-estado-video is-${e.tono}`}>
      {estado}
    </Etiqueta>
  );
}

/** El cuadro del video en las listas, con su duración. */
export function CuadroVideo({ video, premio, duracion, apagado, className = '', children }: {
  /** Con su portada guardada, se ve la portada; mientras el servidor la saca, la foto del premio. */
  video?: Pick<Video, 'id' | 'conPortada'>;
  premio: PremioConFoto;
  duracion?: string;
  apagado?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const { url, fallo } = useFoto(video?.conPortada ? video.id : null, (r) => r.leerPortadaVideo(video?.id ?? ''));
  return (
    <span className={`rw-cuadro${apagado ? ' is-apagado' : ''}${className ? ` ${className}` : ''}`} aria-hidden="true">
      {children ??
        (url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" />
        ) : video?.conPortada && !fallo ? null : (
          <MiniaturaPremio premio={premio} tono="pino" />
        ))}
      {duracion ? <span className="rw-cuadro__tiempo" data-duracion>{duracion}</span> : null}
    </span>
  );
}

/** Los dos niveles, en la franja. Sin rifa conocida solo va la línea responsable. */
export const selloVideo = (rifa?: { autorizacion?: string | undefined }) => (!rifa ? '' : rifa.autorizacion ? `5 garantías · ${rifa.autorizacion}` : 'Verificada por Clover');

/** Video 9:16 con la franja que pone Clover. Sin archivo (`url` nula) es un video de ejemplo: se ve el dibujo del premio. */
export function Reproductor({
  premio,
  rifa,
  url,
  portada,
  titulo,
  duracion,
  apagado,
  encima,
  alMontar,
  alSinArchivo,
  className = '',
}: {
  premio: PremioConFoto;
  rifa?: { autorizacion?: string | undefined } | undefined;
  url?: string | null | undefined;
  /** Lo que se ve antes de reproducir. */
  portada?: string | null | undefined;
  titulo: string;
  duracion?: string;
  /** Oscurecido: mientras sube o si se cortó. */
  apagado?: boolean;
  encima?: ReactNode;
  /** Para mover el video desde afuera («Ver el segundo 21»). */
  alMontar?: (v: HTMLVideoElement | null) => void;
  alSinArchivo?: () => void;
  className?: string;
}) {
  const propio = useRef<HTMLVideoElement | null>(null);
  const [corre, setCorre] = useState(false);
  const sello = selloVideo(rifa);
  const foto = useFotoPremio(portada ? null : premio, 800).url;
  const tapa = portada ?? foto;
  const tocar = () => {
    const v = propio.current;
    if (!v) return alSinArchivo?.();
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  };
  return (
    <div className={`rw-reproductor${apagado ? ' is-apagado' : ''}${className ? ` ${className}` : ''}`} role="group" aria-label={`Video: ${titulo}`}>
      {url ? (
        <video
          ref={(v) => {
            propio.current = v;
            alMontar?.(v);
          }}
          src={url}
          {...(tapa ? { poster: tapa } : {})}
          playsInline
          loop
          preload="metadata"
          aria-label={titulo}
          onPlay={() => setCorre(true)}
          onPause={() => setCorre(false)}
        />
      ) : portada ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={portada} alt="" />
      ) : (
        <MiniaturaPremio premio={premio} ancho={800} tono="pino" />
      )}
      {duracion ? <span className="rw-cuadro__tiempo" data-duracion>{duracion}</span> : null}
      {encima ?? (
        <button type="button" className={`rw-reproductor__boton${corre ? ' is-corre' : ''}`} aria-label={corre ? 'Pausar' : 'Reproducir'} onClick={tocar}>
          <Icono nombre={corre ? 'pausa' : 'reproducir'} />
        </button>
      )}
      <p className="rw-reproductor__franja">
        {sello ? <span>{sello}</span> : null}
        <span>+18 · Juega con responsabilidad</span>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- reglas

export function ReglasCortas({ rifa, alVerTodas }: { rifa?: Pick<Rifa, 'autorizacion'> | undefined; alVerTodas?: () => void }) {
  const no = rifa?.autorizacion ? NO_PUEDE_TENER : [...NO_PUEDE_TENER, SIN_AUTORIZACION];
  return (
    <div className="rw-reglas-video">
      <h2 className="rw-h2">Tu video debe tener</h2>
      <ul>
        {DEBE_TENER.map((t) => (
          <li key={t}>
            <Icono nombre="check" tamano={20} />
            {t}
          </li>
        ))}
      </ul>
      <h2 className="rw-h2">No puede tener</h2>
      <ul className="is-no">
        {no.map((t) => (
          <li key={t}>
            <Icono nombre="cerrar" tamano={20} />
            {t}
          </li>
        ))}
      </ul>
      <p className="rw-nota">Lo ponemos nosotros: el sello de tu rifa y la línea «+18 · Juega con responsabilidad» salen solos en tu video.</p>
      {alVerTodas ? (
        <button type="button" className="cl-enlace" onClick={alVerTodas}>
          Ver todas las reglas
        </button>
      ) : (
        <Link className="cl-enlace" href="/videos/reglas">
          Ver todas las reglas
        </Link>
      )}
    </div>
  );
}

export function ReglasCompletas({ nivel = 2 }: { nivel?: 2 | 3 }) {
  const Titulo = `h${nivel}` as 'h2' | 'h3';
  return (
    <div className="rw-reglas-todas">
      {REGLAS_VIDEO.map((r) => (
        <section key={r.titulo}>
          <Titulo>{r.titulo}</Titulo>
          <p>{r.texto}</p>
        </section>
      ))}
    </div>
  );
}

/** Tablero SubirReglas. */
export function PantallaReglasVideo() {
  const router = useRouter();
  return (
    <Marco activo="videos" celular={{ titulo: 'Reglas de los videos', atras: '/videos' }}>
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Mis videos', href: '/videos' }, { texto: 'Reglas del video' }]} />
      </div>
      <Encabezado titulo="Reglas de los videos" soloEscritorio />
      <ReglasCompletas />
      <Boton className="rw-aire-24 rw-entendido" onClick={() => (window.history.length > 1 ? router.back() : router.push('/videos'))}>
        Entendido
      </Boton>
    </Marco>
  );
}

// ---------------------------------------------------------------- página sin menú

/** La firma y «Cerrar» arriba; en celular, la equis y el título. */
export function MarcoEnfocado({ titulo, alCerrar, capas, className = '', children }: { titulo: string; alCerrar: () => void; capas?: ReactNode; className?: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${titulo} · Clover`;
  }, [titulo]);
  return (
    <div className="rw-raiz rw-pasos-raiz rw-enfocado">
      <header className="rw-solo-firma">
        <button type="button" className="cl-btn-icono rw-solo-celular" aria-label="Cerrar" onClick={alCerrar}>
          <Icono nombre="cerrar" />
        </button>
        <b className="rw-solo-celular">{titulo}</b>
        <Link className="rw-solo-escritorio" href="/inicio" aria-label="Clover, ir a Inicio">
          <Logo className="rw-enfocado__larga" alto={46} alt="" />
          <Logo className="rw-enfocado__corta" variante="simbolo_positivo_sinfondo" alto={40} alt="" />
        </Link>
        <span className="rw-solo-escritorio">
          <EnlaceSalida alPresionar={alCerrar}>Cerrar</EnlaceSalida>
        </span>
      </header>
      <main id="contenido" className={`rw-enfocado__cuerpo${className ? ` ${className}` : ''}`}>
        {children}
      </main>
      <Pie sinAyuda />
      {capas}
    </div>
  );
}
