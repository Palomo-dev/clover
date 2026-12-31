'use client';

/**
 * El sorteo: antes, en vivo, resultado y su prueba (tableros SorteoAntes, SorteoVivo, SorteoCaida, SorteoResultado,
 * SorteoSinVender, SorteoLoteria, SorteoPublico, ComoSeElige, PruebaSorteo y PruebaTecnica).
 * - `useSorteoEnVivo` se suscribe al sorteo y cancela al salir.
 * - `AnuncioSorteo` dice los cambios de estado a lectores de pantalla, no cada segundo.
 * - `VideoSorteo` es la transmisión, con la franja del nivel de garantías siempre a la vista, y `Marcador`, lo que va debajo.
 * Los estilos están en `src/estilos/sorteo.css`.
 */
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  cantidad,
  fecha,
  fechaHora,
  hora,
  horaConSegundos,
  huellaCorta,
  huellaEnGrupos,
  miles,
  nivelDe,
  numeroAleatorioCorto,
  relojSorteo,
  type EscenarioSorteo,
  type NivelRifa,
  type RedTransmision,
  type SorteoRifa,
} from '@clover/datos-compradores';
import { BotonIcono, Etiqueta, TEXTO_NIVEL } from '@clover/ui-web';
import { useConsulta, useDemo } from '@/datos/consulta';
import { obtenerRepositorio, useSesion } from '@/datos/proveedor';
import { Icono } from '@/locales';
import { Dialogo, Tarjeta } from '@/locales/kit';
import { Ficha, Filas, Historia, useCompartirEnlace, useRecordar, type PasoHistoria } from '@/locales/f2/comunes';
import { EnlaceDato, enlaceAbrible } from './comun';
import { usePresencia, VideoEnVivo } from './video-en-vivo';

export const ESCENARIOS: readonly EscenarioSorteo[] = ['antes', 'en_vivo', 'numero_recibido', 'senal_caida', 'resultado', 'sin_vender'];

/** Conserva `?estado=` (revisión de mesas) al pasar de una pantalla del sorteo a otra. */
export function useConEstado(): (href: string) => string {
  const params = useSearchParams();
  const estado = params.get('estado');
  return (href) => (estado ? `${href}${href.includes('?') ? '&' : '?'}estado=${encodeURIComponent(estado)}` : href);
}

type EstadoVivo = { clave: string; sorteo?: SorteoRifa; error?: unknown };

/**
 * Sorteo en vivo: se suscribe al montar y cancela al desmontar (o al cambiar de rifa o de escenario). Cada aviso del
 * repositorio reemplaza al anterior. `recargar` vuelve a suscribirse después de un error.
 */
export function useSorteoEnVivo(rifaId: string, simular?: EscenarioSorteo) {
  const demo = useDemo();
  const [vuelta, setVuelta] = useState(0);
  const [estado, setEstado] = useState<EstadoVivo | null>(null);
  const clave = `${rifaId}|${simular ?? ''}|${vuelta}`;
  useEffect(() => {
    if (demo === 'cargando' || demo === 'error') return;
    const cancelar = obtenerRepositorio().suscribirSorteo(
      rifaId,
      (s) => setEstado({ clave, sorteo: s }),
      (e) => setEstado((previo) => (previo?.clave === clave && previo.sorteo ? previo : { clave, error: e })),
      simular ? { simular } : undefined,
    );
    return cancelar;
  }, [rifaId, simular, clave, demo]);
  const vigente = estado?.clave === clave ? estado : null;
  if (demo === 'error') return { estado: 'error' as const, recargar: () => setVuelta((v) => v + 1) };
  if (demo === 'cargando' || !vigente) return { estado: 'cargando' as const, recargar: () => setVuelta((v) => v + 1) };
  if (vigente.sorteo) return { estado: 'listo' as const, sorteo: vigente.sorteo, recargar: () => setVuelta((v) => v + 1) };
  return { estado: 'error' as const, error: vigente.error, recargar: () => setVuelta((v) => v + 1) };
}

/** Lo que se anuncia cuando cambia el estado del sorteo (no cada segundo). */
export function anuncioDe(s: SorteoRifa): string {
  if (s.tipo === 'loteria') return '';
  if (s.transmision?.estado === 'reconectando') return s.transmision.corte?.titulo ?? 'La señal se cortó un momento';
  switch (s.momento) {
    case 'antes':
      return '';
    case 'en_vivo': {
      if (s.numeroAleatorio) return `Número recibido: ${s.numeroAleatorio.ultimasCifras}. ${s.pasos.find((p) => p.estado === 'en_curso')?.titulo ?? ''}`.trim();
      return s.pasos.find((p) => p.estado === 'en_curso')?.titulo ?? 'El sorteo empezó';
    }
    case 'resultado':
      return s.resultado ? `Número ganador: ${s.resultado.numero}.` : s.estadoTexto;
    case 'sin_vender':
      return s.resultado ? `El ${s.resultado.numero} no se vendió. No hubo ganador en este intento.` : s.estadoTexto;
    default:
      return s.estadoTexto;
  }
}

/** Región en vivo para lectores de pantalla: solo cambia cuando cambia el estado del sorteo. */
export function AnuncioSorteo({ sorteo }: { sorteo: SorteoRifa }) {
  return (
    <p className="cl-oculto" aria-live="polite" aria-atomic="true">
      {anuncioDe(sorteo)}
    </p>
  );
}

/** La hora del navegador, cada `cadaMs` (para la cuenta regresiva: no hace falta cada segundo). */
function useReloj(cadaMs: number): Date | null {
  const [ahora, setAhora] = useState<Date | null>(null);
  useEffect(() => {
    const t0 = window.setTimeout(() => setAhora(new Date()), 0);
    const t = window.setInterval(() => setAhora(new Date()), cadaMs);
    return () => {
      window.clearTimeout(t0);
      window.clearInterval(t);
    };
  }, [cadaMs]);
  return ahora;
}

/** El nivel de garantías sale de la rifa. Si no se puede leer, el que menos promete. */
export function useNivelSorteo(rifaId: string | undefined): NivelRifa {
  const consulta = useConsulta(
    async (repo) => {
      if (!rifaId) return null;
      try {
        return nivelDe((await repo.rifa(rifaId)).rifa);
      } catch {
        return null;
      }
    },
    [rifaId],
  );
  return (consulta.estado === 'listo' ? consulta.datos : null) ?? 'verificada';
}

/** Mis boletos de esta rifa, por número, para abrir cada uno. */
export function useBoletosPorNumero(sorteo: SorteoRifa): Record<string, string> {
  const { comprador } = useSesion();
  const con = Boolean(comprador) && sorteo.tusBoletos.length > 0;
  const consulta = useConsulta(
    async (repo) => {
      if (!con) return {};
      try {
        const mios = await repo.boletos();
        return Object.fromEntries(mios.filter((b) => b.rifa.id === sorteo.rifa.id).map((b) => [b.boleto.numero, b.boleto.id]));
      } catch {
        return {};
      }
    },
    [sorteo.rifa.id, con],
  );
  return consulta.estado === 'listo' ? consulta.datos : {};
}

/** El bloque que va debajo del video: qué es, un detalle y el número en grande. */
export function Marcador({
  tono,
  titulo,
  detalle,
  children,
  grande,
}: {
  tono: 'trebol' | 'pino' | 'negro' | 'menta';
  titulo: ReactNode;
  detalle?: ReactNode;
  children: ReactNode;
  grande?: boolean;
}) {
  return (
    <section className={`cw-marcador cw-marcador--${tono}${grande ? ' cw-marcador--grande' : ''}`}>
      <div className="cw-marcador__texto">
        <h2>{titulo}</h2>
        {detalle && <p>{detalle}</p>}
      </div>
      <div className="cw-marcador__valor">{children}</div>
    </section>
  );
}

/** Los puntos mientras llega el número: tantos como cifras. */
export function PuntosNumero({ cifras }: { cifras: number }) {
  return (
    <span className="cw-marcador__puntos">
      <span className="cl-oculto">Todavía no llega</span>
      {Array.from({ length: cifras }, (_, i) => (
        <i key={i} aria-hidden="true" />
      ))}
    </span>
  );
}

/** «Empieza en»: días, horas y minutos. El lector de pantalla lee la etiqueta al llegar, no cada cambio. */
export function CuentaSorteo({ horaSorteo }: { horaSorteo: string }) {
  const ahora = useReloj(30_000);
  const r = ahora ? relojSorteo(ahora, horaSorteo) : null;
  const partes = r ? [...(r.dias ? [[r.dias, 'd']] : []), ...(r.dias || r.horas ? [[r.horas, 'h']] : []), [r.minutos, 'min']] : [['··', 'min']];
  return (
    <div className="cw-cuenta" role="timer" aria-label={r ? r.etiqueta : 'Calculando cuánto falta'}>
      {partes.map(([v, u]) => (
        <span key={u} aria-hidden="true">
          {v}
          <small>{u}</small>
        </span>
      ))}
    </div>
  );
}

const CUANTOS = ['', 'Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez'];

/** «Tus boletos»: los números de quien mira, y cada uno abre su boleto. Sin sesión invita a ingresar. */
export function TusBoletos({ sorteo, className }: { sorteo: SorteoRifa; className?: string }) {
  const { comprador } = useSesion();
  const ids = useBoletosPorNumero(sorteo);
  const ruta = usePathname();
  const params = useSearchParams();
  const n = sorteo.tusBoletos.length;
  if (!n) {
    if (comprador) return null;
    const volver = `${ruta}${params.toString() ? `?${params.toString()}` : ''}`;
    return (
      <p className="cw-apoyo cw-sorteo__ingresa">
        ¿Tienes un boleto? <Link href={`/ingresar?volver=${encodeURIComponent(volver)}`}>Ingresa</Link> para verlo aquí.
      </p>
    );
  }
  const termino = sorteo.momento === 'resultado';
  const ganador = sorteo.resultado?.vendido ? sorteo.resultado.numero : null;
  return (
    <Tarjeta className={['cw-sorteo__tuyos', className ?? ''].filter(Boolean).join(' ')}>
      <h2>{n === 1 ? 'Tu boleto' : 'Tus boletos'}</h2>
      <p className="cw-apoyo">
        {CUANTOS[n] ?? miles(n)} {termino ? (n === 1 ? 'jugó' : 'jugaron') : 'en juego'}
      </p>
      <div className="cw-sorteo__fichas">
        {sorteo.tusBoletos.map((num) => {
          const id = ids[num];
          return <Ficha key={num} numero={num} tono={!termino ? 'tuyo' : num === ganador ? 'ganador' : 'no'} {...(id ? { href: `/boletos/${encodeURIComponent(id)}` } : {})} />;
        })}
      </div>
    </Tarjeta>
  );
}

/** Prende el aviso de esta rifa. Sin sesión lleva a ingresar y vuelve aquí. */
export function BotonRecordar({ sorteo, texto, encendido: textoEncendido, className }: { sorteo: SorteoRifa; texto: string; encendido?: string; className: string }) {
  const { comprador } = useSesion();
  const ruta = usePathname();
  const params = useSearchParams();
  const { encendido, ocupado, alternar, avisaEn = sorteo.recordatorio?.avisaEn } = useRecordar(sorteo.rifa.id, sorteo.recordatorio?.activo ?? false);
  const [error, setError] = useState<string | null>(null);
  if (!comprador) {
    const volver = `${ruta}${params.toString() ? `?${params.toString()}` : ''}`;
    return (
      <Link className={className} href={`/ingresar?volver=${encodeURIComponent(volver)}`}>
        <Icono nombre="notificaciones" />
        {texto}
      </Link>
    );
  }
  return (
    <div className="cw-recordar">
      <button
        type="button"
        className={className}
        aria-pressed={encendido}
        disabled={ocupado}
        onClick={() => {
          setError(null);
          void alternar().then((r) => setError(typeof r === 'string' ? r : null));
        }}
      >
        <Icono nombre={encendido ? 'check' : 'notificaciones'} />
        {encendido ? (textoEncendido ?? (avisaEn ? `Te avisamos el ${fecha(avisaEn)}` : 'Te lo recordamos')) : texto}
      </button>
      <p className="cw-apoyo" role="status">
        {error ?? (encendido ? 'Toca de nuevo para quitar el aviso.' : '')}
      </p>
    </div>
  );
}

const NOMBRE_RED: Record<RedTransmision, string> = { youtube: 'YouTube', facebook: 'Facebook' };

/** Las redes con la misma señal y, si se pide, la página pública del sorteo. */
export function RedesSorteo({ sorteo, conPagina, alAviso, className }: { sorteo: SorteoRifa; conPagina?: boolean; alAviso: (texto: string) => void; className?: string }) {
  const redes = sorteo.transmision?.redes ?? [];
  const codigo = sorteo.rifa.codigo ?? sorteo.rifa.id;
  return (
    <div className={['cw-redes', className ?? ''].filter(Boolean).join(' ')}>
      {redes.map((r) => (
        <EnlaceDato key={r.red} url={r.enlace} className="cl-chip" alNoDisponible={alAviso} siempre>
          {r.nombre || NOMBRE_RED[r.red]}
        </EnlaceDato>
      ))}
      {conPagina && (
        <Link className="cl-chip" href={`/sorteos/${encodeURIComponent(codigo)}`}>
          Página del sorteo
        </Link>
      )}
    </div>
  );
}

/** «También en»: dónde más se ve la misma señal. */
export function TambienEn({ sorteo, alAviso }: { sorteo: SorteoRifa; alAviso: (texto: string) => void }) {
  const corte = sorteo.transmision?.estado === 'reconectando';
  return (
    <Tarjeta className="cw-sorteo__redes">
      <h2>{corte ? 'Míralo mientras tanto en' : 'También en'}</h2>
      <p className="cw-apoyo">La misma señal, al mismo tiempo.</p>
      <RedesSorteo sorteo={sorteo} conPagina alAviso={alAviso} />
    </Tarjeta>
  );
}

/**
 * La transmisión. Mientras no se ve video, la caja dice en qué va el sorteo. La franja con el nivel de garantías y la
 * edad no se oculta nunca. `publica` muestra el número en grande apenas llega, también sobre el video.
 */
export function VideoSorteo({ sorteo, nivel, publica, alAviso }: { sorteo: SorteoRifa; nivel: NivelRifa; publica?: boolean; alAviso: (texto: string) => void }) {
  const t = sorteo.transmision;
  const caja = useRef<HTMLDivElement>(null);
  const [silencio, setSilencio] = useState(true);
  const [seVe, setSeVe] = useState(false);
  usePresencia(sorteo.rifa.id, Boolean(t?.video));
  if (!t) return null;
  const programada = t.estado === 'programada';
  const reconectando = t.estado === 'reconectando';
  const enVivo = t.estado === 'en_vivo';
  const numero = sorteo.numeroAleatorio;
  const conectados = t.conectados ? cantidad(t.conectados, 'persona conectada', 'personas conectadas') : '';
  const duracion = t.grabacion ? Math.round(t.grabacion.duracionSegundos / 60) : 0;

  const pantallaCompleta = () => {
    const el = caja.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void el.requestFullscreen?.();
  };

  const nombre = programada ? 'Transmisión del sorteo: aún no empieza' : reconectando ? 'Transmisión del sorteo, reconectando' : enVivo ? 'Transmisión del sorteo, en vivo' : 'Grabación del sorteo';
  return (
    <div ref={caja} className={`cw-video${!programada && !reconectando && !enVivo ? ' cw-video--corto' : ''}`} role="group" aria-label={`${nombre}${t.senal === 'alterna' ? ', señal alterna' : ''}`}>
      {t.video && <VideoEnVivo fuente={t.video} silencio={silencio} alCambiar={setSeVe} />}
      {!programada && (
        <div className="cw-video__estado">
          {enVivo ? <Etiqueta tono="ganador">{seVe && t.conectados ? `En vivo · ${miles(t.conectados)} viendo` : 'En vivo'}</Etiqueta> : reconectando ? <span className="cw-video__cortado"><Icono nombre="sin-red" tam={16} />Reconectando</span> : <Etiqueta tono="activa">Terminó</Etiqueta>}
        </div>
      )}
      {t.video && (
        <div className="cw-video__controles">
          <BotonIcono icono={silencio ? 'silencio' : 'volumen'} etiqueta={silencio ? 'Activar el sonido' : 'Silenciar'} variante="sobre-video" presionado={silencio} onClick={() => setSilencio(!silencio)} />
          <button type="button" className="cl-btn-icono cl-vidrio cl-vidrio--oscuro cl-vidrio--circulo" aria-label="Pantalla completa" onClick={pantallaCompleta}>
            <svg className="cl-icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
            </svg>
          </button>
        </div>
      )}
      <div className={`cw-video__centro${t.video && seVe ? ' cw-video__centro--sobre' : ''}`} hidden={Boolean(t.video) && seVe && enVivo && !(publica && numero)}>
        {programada ? (
          <>
            <p className="cw-video__titulo">Aún no empieza</p>
            <p>{fechaHora(sorteo.horaAutorizada)}, hora de Colombia</p>
          </>
        ) : reconectando ? (
          <>
            <p className="cw-video__titulo">La señal se cortó un momento</p>
            <p>{t.senal === 'alterna' ? 'El sorteo sigue. Pasamos a la señal alterna.' : 'El sorteo sigue'}</p>
          </>
        ) : enVivo && publica && numero ? (
          <>
            <p>Número recibido · {horaConSegundos(numero.recibidoEn)}</p>
            <p className="cw-video__numero">{numero.ultimasCifras}</p>
            <p>{conectados}</p>
          </>
        ) : enVivo ? (
          <>
            <p className="cw-video__titulo">{numero ? 'Llegó el número' : sorteo.momento === 'antes' ? 'Ya casi empieza' : 'Esperando el número'}</p>
            <p>{conectados}</p>
          </>
        ) : (
          <EnlaceDato url={t.grabacion?.enlace} className="cl-btn cl-btn--secundario" alNoDisponible={alAviso}>
            <Icono nombre="reproducir" />
            Ver la grabación
            {duracion > 0 && <span className="cl-oculto">, {cantidad(duracion, 'minuto')}</span>}
          </EnlaceDato>
        )}
      </div>
      <p className="cw-video__franja">
        {TEXTO_NIVEL[nivel]}
        {nivel === 'cinco' && sorteo.rifa.autorizacion ? ` · ${sorteo.rifa.autorizacion}` : ''} · {sorteo.avisoLegal}
      </p>
    </div>
  );
}

/** Lo que va debajo del video mientras el sorteo va: la cuenta, la espera o el número. */
export function MarcadorEnVivo({ sorteo }: { sorteo: SorteoRifa }) {
  const vendidos = sorteo.listaSellada?.vendidos ?? sorteo.rifa.vendidos;
  if (sorteo.momento === 'antes') {
    return (
      <Marcador
        tono="pino"
        titulo="Empieza en"
        detalle={`Cierre de ventas: ${fechaHora(sorteo.rifa.cierreVentas)}${vendidos !== undefined ? ` · ${miles(vendidos)} de ${miles(sorteo.rifa.cantidadBoletos)} vendidos` : ''}`}
      >
        <CuentaSorteo horaSorteo={sorteo.horaAutorizada} />
      </Marcador>
    );
  }
  const n = sorteo.numeroAleatorio;
  if (n) {
    return (
      <Marcador tono="negro" titulo={`Verificando el boleto ${n.ultimasCifras}`} detalle="Miramos si se vendió. Lo comprueba el sistema.">
        {n.ultimasCifras}
      </Marcador>
    );
  }
  const pedido = sorteo.pasos.find((p) => p.titulo.startsWith('Número pedido'))?.en;
  const c = sorteo.confirmaciones;
  return (
    <Marcador
      tono="negro"
      titulo="Número al azar"
      detalle={
        sorteo.transmision?.estado === 'reconectando'
          ? 'El número llega aquí aunque falle el video'
          : [pedido ? `Pedido a las ${horaConSegundos(pedido)}` : 'Ya lo pedimos', c ? `${c.recibidas} de ${c.pedidas} confirmaciones` : ''].filter(Boolean).join(' · ')
      }
    >
      <PuntosNumero cifras={sorteo.rifa.cifras} />
    </Marcador>
  );
}

const TITULOS_PASO = ['Se cierra la lista de boletos', 'Se pide el número al azar', 'Llega el número', 'Las últimas cifras dan el ganador'] as const;
const ESPERA_PASO = ['', '', 'Segundos después', 'Al instante'] as const;

/** Los pasos del sorteo con las palabras de siempre; el estado y las horas salen del repositorio. */
export function PasosSorteo({ sorteo, etiqueta = 'Los pasos del sorteo' }: { sorteo: SorteoRifa; etiqueta?: string }) {
  const ahora = useReloj(30_000);
  const cuatro = sorteo.tipo === 'numero_aleatorio' && sorteo.pasos.length === TITULOS_PASO.length;
  const vendidos = sorteo.listaSellada?.vendidos;
  const pasos: PasoHistoria[] = sorteo.pasos.map((p, i) => {
    // Un cierre que todavía no llega no puede salir como hecho.
    const falta = p.estado === 'hecho' && p.en !== undefined && ahora !== null && sorteo.momento === 'antes' && Date.parse(p.en) > ahora.getTime();
    const estado = falta ? 'pendiente' : p.estado === 'en_curso' ? 'actual' : p.estado;
    if (!cuatro) return { titulo: p.titulo, texto: [p.en ? fechaHora(p.en) : '', p.detalle].filter(Boolean).join(' · '), estado };
    const cuando = i === 0 ? (p.en ? fechaHora(p.en) : '') : p.en ? (estado === 'hecho' ? horaConSegundos(p.en) : hora(p.en)) : '';
    const detalle = i === 0 && estado === 'hecho' && vendidos ? `${miles(vendidos)} boletos` : i === 3 && estado !== 'pendiente' ? (p.detalle ?? '') : '';
    return { titulo: TITULOS_PASO[i], texto: [cuando, detalle].filter(Boolean).join(' · ') || ESPERA_PASO[i], estado };
  });
  return <Historia pasos={pasos} etiqueta={etiqueta} />;
}

/** El número al azar con las cifras que cuentan resaltadas. `completo` lo escribe entero, sin recortar. */
export function NumeroAzar({ valor, cifras, completo }: { valor: string; cifras: number; completo?: boolean }) {
  const corto = numeroAleatorioCorto(valor, cifras, 6);
  return (
    <p className={completo ? 'cw-azar cw-azar--completo' : 'cw-azar'}>
      {completo ? valor.slice(0, -cifras) : corto.inicio}
      <b>{corto.ultimas}</b>
    </p>
  );
}

/** Descarga los datos de la prueba en un archivo, para guardarlos o revisarlos con otra herramienta. */
export function descargarPrueba(s: SorteoRifa) {
  const n = s.resultado?.numeroAleatorio ?? s.numeroAleatorio;
  const d = s.detallesTecnicos;
  const datos = {
    rifa: { codigo: s.rifa.codigo ?? s.rifa.id, nombre: s.rifa.nombre, rifador: s.rifa.rifador },
    sorteo: s.horaAutorizada,
    intento: s.intento,
    resultado: s.resultado ? { numero: s.resultado.numero, vendido: s.resultado.vendido } : null,
    numeroAlAzar: n ? { valor: n.valor, cifrasQueCuentan: n.cifras, solicitadoEn: n.solicitadoEn, recibidoEn: n.recibidoEn, ...n.fuente } : null,
    listaSellada: s.listaSellada ?? null,
    detallesTecnicos: d?.faro ? { ...d.faro, solicitud: d.solicitud, respuesta: d.respuesta } : d ? { contrato: d.contrato, solicitud: d.solicitud, respuesta: d.respuesta, bloque: d.bloque, confirmacionesPedidas: d.confirmacionesPedidas } : null,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `prueba-sorteo-${s.rifa.codigo ?? s.rifa.id}.json`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Detalles técnicos: para quien quiera revisar el registro público por su cuenta. */
export function DialogoDetallesTecnicos({ abierto, alCerrar, sorteo, alAviso }: { abierto: boolean; alCerrar: () => void; sorteo: SorteoRifa; alAviso: (texto: string) => void }) {
  const d = sorteo.detallesTecnicos;
  const huellaLista = d?.huellaLista ?? sorteo.listaSellada?.huella;
  const enlaces = d?.enlaces ?? [{ texto: 'Lista de vendidos (números, sin nombres)', url: sorteo.listaSellada?.enlace }];
  const lista = enlaces[0];
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Detalles técnicos"
      className="cw-dialogo--600 cw-pie-apilado"
      pie={
        <>
          {enlaces.slice(1).map((e) => (
            <EnlaceDato key={e.texto} url={e.url} className="cl-btn cl-btn--secundario" alNoDisponible={alAviso} siempre>
              <Icono nombre="documento" />
              Código del contrato
            </EnlaceDato>
          ))}
          {lista && (
            <EnlaceDato url={lista.url} className="cl-btn" descarga={enlaceAbrible(lista.url)} alNoDisponible={alAviso} siempre>
              <Icono nombre="descargar" />
              Lista de vendidos, sin nombres
            </EnlaceDato>
          )}
        </>
      }
    >
      <div className="cw-tecnicos">
        <p className="cw-apoyo">Para quien quiera revisar el registro público por su cuenta.</p>
        {d ? (
          <Filas
            datos={d.faro ? [
              ['Ronda del faro', d.faro.ronda],
              ['Solicitud', <span key="s" title={d.solicitud}>{huellaCorta(d.solicitud)}</span>],
              ['Respuesta', <span key="r" title={d.respuesta}>{huellaCorta(d.respuesta)}</span>],
              ['Red pública', d.red],
            ] : [
              ['Contrato', <span key="c" title={d.contrato}>{huellaCorta(d.contrato)}</span>],
              ['Solicitud', <span key="s" title={d.solicitud}>{huellaCorta(d.solicitud)}</span>],
              ['Respuesta', <span key="r" title={d.respuesta}>{huellaCorta(d.respuesta)}</span>],
              ['Bloque', d.bloque],
              ['Confirmaciones pedidas', d.confirmacionesPedidas],
              d.auditoria && ['Revisó el contrato', [d.auditoria.firma, d.auditoria.fecha].filter(Boolean).join(' · ')],
            ]}
          />
        ) : (
          <p className="cw-tecnicos__antes">
            La solicitud y la respuesta se publican aquí cuando llegue el número, el {fecha(sorteo.horaAutorizada)} a las {hora(sorteo.horaAutorizada)}.
          </p>
        )}
        {huellaLista && (
          <>
            <h3>Huella de la lista de vendidos</h3>
            <p className="cw-huella-2026">
            <span>{huellaEnGrupos(huellaLista)}</span>
          </p>
          </>
        )}
        {d && (
          <ol className="cw-numerados">
            {d.pasos.map((p) => (
              <li key={p.titulo}>
                <div>
                  <b>{p.titulo}</b>
                  <p>{p.detalle}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Dialogo>
  );
}

/** Comparte la página pública del sorteo: el menú del teléfono o el diálogo con el enlace. */
export function useCompartirSorteo(sorteo: SorteoRifa | null) {
  const nombre = sorteo?.rifa.nombre ?? '';
  const cuando = sorteo ? fechaHora(sorteo.horaAutorizada) : '';
  return useCompartirEnlace({
    titulo: 'Compartir el sorteo',
    nombre,
    apoyo: cuando,
    ...(sorteo?.resultado ? { numero: sorteo.resultado.numero } : {}),
    ruta: `/sorteos/${encodeURIComponent(sorteo?.rifa.codigo ?? sorteo?.rifa.id ?? '')}`,
    texto: `Sorteo · ${nombre}: ${cuando}.`,
  });
}
