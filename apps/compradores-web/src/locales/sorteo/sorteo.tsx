'use client';

/**
 * TC3 · Sorteo con número aleatorio y TC4/TC5 · Sorteo en vivo: piezas comunes.
 * - `useSorteoEnVivo`: se suscribe al sorteo (`suscribirSorteo`) y cancela al salir de la pantalla.
 * - `AnuncioSorteo`: región `aria-live` que dice los cambios de estado (número pedido, recibido, ganador, señal caída),
 *   no cada segundo.
 * - `VideoSorteo`: marcador de la transmisión (no hay video real: se dice en pantalla), con la franja legal fija.
 * - `CuentaSorteo`, `TuBoletoSorteo`, `BotonRecordar`, `RedesSorteo`, `NumeroDestacado`, `DialogoDetallesTecnicos`.
 *
 * Lenguaje simple: nadie tiene que saber qué es una cadena de bloques para entender su boleto; lo técnico va en
 * «Detalles técnicos». Los marcadores del diseño («[por definir]», «[n.º de bloque]», «[firma auditora]») van tal cual.
 */
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  fecha,
  fechaHora,
  hora,
  horaConSegundos,
  huellaCorta,
  huellaEnGrupos,
  miles,
  relojSorteo,
  type EscenarioSorteo,
  type PasoTransparencia,
  type RedTransmision,
  type SorteoRifa,
} from '@clover/datos-compradores';
import { useDemo } from '@/datos/consulta';
import { obtenerRepositorio, useSesion } from '@/datos/proveedor';
import { Dialogo, Icono } from '@/locales';
import { EnlaceDato, IconoS, PasosTransparencia, enlaceAbrible } from './comun';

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
  if (s.transmision?.estado === 'reconectando') return s.transmision.corte?.titulo ?? 'La transmisión se cortó un momento';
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

const dos = (n: number) => n.toString().padStart(2, '0');

/** TC4a · «Empieza en»: días, horas y minutos. Es un temporizador: el lector lee la etiqueta al llegar, no cada cambio. */
export function CuentaSorteo({ horaSorteo }: { horaSorteo: string }) {
  const ahora = useReloj(30_000);
  const r = ahora ? relojSorteo(ahora, horaSorteo) : null;
  return (
    <div className="s-cuenta" role="timer" aria-label={r ? r.etiqueta : 'Calculando cuánto falta'}>
      <div>
        <b aria-hidden="true">{r ? dos(r.dias) : '··'}</b>
        <span aria-hidden="true">días</span>
      </div>
      <div>
        <b aria-hidden="true">{r ? dos(r.horas) : '··'}</b>
        <span aria-hidden="true">horas</span>
      </div>
      <div>
        <b aria-hidden="true">{r ? dos(r.minutos) : '··'}</b>
        <span aria-hidden="true">minutos</span>
      </div>
    </div>
  );
}

/** «Jueves 05/02/2027 · 20:00, hora de Colombia». */
export function diaSemana(iso: string): string {
  const dia = new Intl.DateTimeFormat('es-CO', { weekday: 'long', timeZone: 'America/Bogota' }).format(new Date(iso));
  return dia.charAt(0).toUpperCase() + dia.slice(1);
}

/** El boleto de quien mira (TC4a, TC4b): «00427 · Tu boleto participa». */
export function TuBoletoSorteo({ numeros, children }: { numeros: string[]; children: ReactNode }) {
  if (!numeros.length) return null;
  return (
    <div className="cw-s-tu-boleto">
      <div className="cw-s-tu-boleto__numeros">
        {numeros.map((n) => (
          <span key={n} className="cl-numero is-mio" aria-label={`Tu boleto ${n}`}>
            {n}
          </span>
        ))}
      </div>
      <div>{children}</div>
    </div>
  );
}

/**
 * «Avisarme 15 minutos antes» (TC4a) o «Avisarme antes del sorteo» (TC3a): activa el recordatorio. Sin sesión lleva
 * a ingresar y vuelve aquí.
 */
export function BotonRecordar({
  sorteo,
  texto,
  className,
  alCambiar,
}: {
  sorteo: SorteoRifa;
  texto: string;
  className: string;
  alCambiar?: (activo: boolean) => void;
}) {
  const { comprador } = useSesion();
  const ruta = usePathname();
  const params = useSearchParams();
  const [activo, setActivo] = useState<boolean | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(false);
  const encendido = activo ?? sorteo.recordatorio?.activo ?? false;
  const minutos = sorteo.recordatorio?.minutosAntes ?? 15;
  if (sorteo.momento !== 'antes') return null;
  if (!comprador) {
    const volver = `${ruta}${params.toString() ? `?${params.toString()}` : ''}`;
    return (
      <Link className={className} href={`/ingresar?volver=${encodeURIComponent(volver)}`}>
        <Icono nombre="notificaciones" />
        {texto}
      </Link>
    );
  }
  const cambiar = async () => {
    setOcupado(true);
    setError(false);
    try {
      const r = await obtenerRepositorio().recordarSorteo(sorteo.rifa.id, !encendido);
      setActivo(r.activo);
      alCambiar?.(r.activo);
    } catch {
      setError(true);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <div className="cw-s-recordar">
      <button type="button" className={className} aria-pressed={encendido} disabled={ocupado} onClick={() => void cambiar()}>
        <Icono nombre={encendido ? 'check' : 'notificaciones'} />
        {encendido ? `Te avisamos ${minutos} minutos antes` : texto}
      </button>
      <p className="cl-pie cl-texto-2" role="status">
        {error ? 'No pudimos guardar el aviso. Intenta de nuevo.' : encendido ? 'Toca de nuevo para quitar el aviso.' : ''}
      </p>
    </div>
  );
}

const NOMBRE_RED: Record<RedTransmision, string> = { youtube: 'YouTube', facebook: 'Facebook' };

/** «Dónde verlo»: la página del sorteo y las redes con la misma señal (TC4a, TC4d, TC5a). */
export function RedesSorteo({
  sorteo,
  conPagina,
  alAviso,
  extra,
}: {
  sorteo: SorteoRifa;
  conPagina?: boolean;
  alAviso: (texto: string) => void;
  extra?: ReactNode;
}) {
  const redes = sorteo.transmision?.redes ?? [];
  const codigo = sorteo.rifa.codigo ?? sorteo.rifa.id;
  return (
    <div className="s-redes">
      {conPagina && (
        <Link className="s-red" href={`/sorteos/${encodeURIComponent(codigo)}`}>
          <Icono nombre="enlace" />
          Página del sorteo
        </Link>
      )}
      {redes.map((r) => (
        <EnlaceDato key={r.red} url={r.enlace} className="s-red" alEnsayo={alAviso} siempre>
          <Icono nombre="reproducir" />
          {r.nombre || NOMBRE_RED[r.red]}
        </EnlaceDato>
      ))}
      {extra}
    </div>
  );
}

/** Franja legal fija del video (§2.2 f): no se oculta nunca. */
function FranjaVideo({ sorteo, conNombre }: { sorteo: SorteoRifa; conNombre?: boolean }) {
  return (
    <div className="s-video__franja">
      <span>{conNombre ? `${sorteo.rifa.nombre} · ${sorteo.rifa.autorizacion}` : sorteo.rifa.autorizacion}</span>
      <span>{sorteo.avisoLegal}</span>
    </div>
  );
}

/**
 * Marcador de la transmisión (TC4a portada, TC4b en vivo, TC4d reconectando, TC5a número recibido). No hay video
 * real: lo dice debajo. `publica` usa la franja y los números grandes de la página pública.
 */
export function VideoSorteo({ sorteo, publica, controles }: { sorteo: SorteoRifa; publica?: boolean; controles?: boolean }) {
  const t = sorteo.transmision;
  const caja = useRef<HTMLDivElement>(null);
  const [silencio, setSilencio] = useState(false);
  if (!t) return null;
  const numero = sorteo.numeroAleatorio;
  const reconectando = t.estado === 'reconectando';
  const enVivo = t.estado === 'en_vivo';
  const ganador = sorteo.resultado;

  let arriba: ReactNode;
  let centro: ReactNode;
  let etiqueta: string;
  if (t.estado === 'programada') {
    etiqueta = 'Portada de la transmisión';
    arriba = <span className="s-vivo s-vivo--apagado">Aún no empieza</span>;
    centro = (
      <>
        <span className="s-video__rotulo">{t.portada.etiqueta}</span>
        <span className="cl-h3 cw-s-blanco">{t.portada.titulo}</span>
        <span className="c2-meta cw-s-blanco-2">{t.portada.descripcion}</span>
      </>
    );
  } else if (reconectando) {
    etiqueta = 'Transmisión en vivo del sorteo, reconectando';
    arriba = <span className="s-vivo s-vivo--apagado">Reconectando</span>;
    centro = (
      <>
        <Icono nombre="historial" tam={32} className="cl-giro" />
        <span className="cl-cuerpo cw-s-blanco">{t.aviso ?? 'Pasando a la señal alterna'}</span>
      </>
    );
  } else if (enVivo || (t.estado === 'finalizada' && publica)) {
    etiqueta = enVivo ? 'Transmisión en vivo del sorteo' : 'Grabación del sorteo';
    arriba = (
      <>
        {enVivo ? <span className="s-vivo">En vivo</span> : <span className="s-vivo s-vivo--apagado">Finalizado</span>}
        {t.conectados !== undefined && enVivo && (
          <span className="s-conectados">
            <Icono nombre="usuarios" />
            {miles(t.conectados)}
            {publica ? ' conectados' : <span className="cl-oculto"> personas conectadas</span>}
          </span>
        )}
      </>
    );
    centro = ganador ? (
      <>
        <span className="s-video__rotulo">{ganador.vendido ? 'Número ganador' : 'Número sorteado'}</span>
        <span className={`s-numero-grande cw-s-blanco${publica ? ' cw-s-numero-publico' : ''}`}>{ganador.numero}</span>
        <span className="c2-meta cw-s-blanco-2">
          {ganador.vendido ? `Boleto vendido · ${fecha(ganador.numeroAleatorio.recibidoEn)}` : 'Boleto sin vender · se reprograma'}
        </span>
      </>
    ) : numero ? (
      <>
        <span className="s-video__rotulo">Número recibido · {horaConSegundos(numero.recibidoEn)}</span>
        <span className={`s-numero-grande cw-s-blanco${publica ? ' cw-s-numero-publico' : ''}`}>{numero.ultimasCifras}</span>
        <span className="c2-meta cw-s-blanco-2">
          Últimas {numero.cifras} cifras del número aleatorio
          {numero.fuente.transaccion ? ` · transacción ${huellaCorta(numero.fuente.transaccion)}` : ''}
        </span>
      </>
    ) : (
      <>
        <span className="s-video__rotulo">Esperando el número</span>
        <span className="s-numero-medio cw-s-blanco" aria-hidden="true">
          · · · · ·
        </span>
        <span className="c2-meta cw-s-blanco-2">
          {numero === undefined && sorteo.pasos.find((p) => p.titulo === 'Número pedido')?.en
            ? `Solicitud enviada ${horaConSegundos(sorteo.pasos.find((p) => p.titulo === 'Número pedido')?.en ?? sorteo.horaAutorizada)}`
            : 'Solicitud enviada'}
          {sorteo.confirmaciones ? ` · ${sorteo.confirmaciones.recibidas} de ${sorteo.confirmaciones.pedidas} confirmaciones` : ''}
        </span>
      </>
    );
  } else {
    return null;
  }

  const pantallaCompleta = () => {
    const el = caja.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void el.requestFullscreen?.();
  };

  return (
    <div className="cw-s-video-zona">
      <div ref={caja} className={`s-video cw-s-video${publica ? ' cw-s-video--publica' : ''}`} role="img" aria-label={etiqueta}>
        <div className="s-video__arriba">{arriba}</div>
        <div className="s-video__centro">{centro}</div>
        <FranjaVideo sorteo={sorteo} conNombre={publica} />
      </div>
      {controles && (enVivo || reconectando) && (
        <div className="s-fila-entre cw-s-controles">
          <div className="cl-fila" style={{ gap: 8 }}>
            <button type="button" className="cl-btn-icono" aria-label={silencio ? 'Activar el sonido' : 'Silenciar'} aria-pressed={silencio} onClick={() => setSilencio(!silencio)}>
              <Icono nombre={silencio ? 'silencio' : 'volumen'} />
            </button>
            <button type="button" className="cl-btn-icono" aria-label="Pantalla completa" onClick={pantallaCompleta}>
              <Icono nombre="arriba" />
            </button>
          </div>
          <span className="c2-meta">{t.senal === 'alterna' ? 'Señal alterna' : 'Señal principal'}</span>
        </div>
      )}
      {sorteo.ensayo && <p className="cl-pie cl-texto-2 cw-s-nota-video">Transmisión de ensayo: el video es un marcador, no hay señal real.</p>}
    </div>
  );
}

/** Pasos del sorteo con la línea de apoyo de la mesa: hora con segundos y detalle, o el texto si va pendiente. */
export function PasosSorteo({ sorteo, conFecha, etiqueta }: { sorteo: SorteoRifa; conFecha?: boolean; etiqueta?: string }) {
  const linea = (p: PasoTransparencia) => {
    if (p.estado === 'hecho') {
      // La lista sellada lleva su fecha y hora (TC3b) o solo el detalle (TC4b: «71.904 boletos · huella …»); los pasos
      // del número, la hora con segundos (el número se pide a las 20:00:00 en punto).
      const lista = p.titulo.startsWith('Lista');
      const cuando = !p.en ? '' : lista ? (conFecha ? fechaHora(p.en) : '') : conFecha ? `${fecha(p.en)} · ${horaConSegundos(p.en)}` : horaConSegundos(p.en);
      const partes = [cuando, p.detalle];
      const texto = partes.filter(Boolean).join(' · ');
      return texto ? { texto, tipo: 'fecha' as const } : null;
    }
    return p.detalle ? { texto: p.detalle, tipo: 'texto' as const } : null;
  };
  return <PasosTransparencia pasos={sorteo.pasos} linea={linea} etiqueta={etiqueta} />;
}

/** Número grande en el recuadro gris (TC3b, TC4c, TC4e). */
export function NumeroDestacado({ rotulo, numero, children }: { rotulo: string; numero: string; children?: ReactNode }) {
  return (
    <div className="s-gris cw-s-destacado">
      <span className="cl-rotulo">{rotulo}</span>
      <span className="s-numero-grande">{numero}</span>
      {children}
    </div>
  );
}

/** El número al azar con las cifras que cuentan resaltadas (TC3b). */
export function NumeroAzar({ valor, cifras }: { valor: string; cifras: number }) {
  const inicio = valor.slice(0, -cifras);
  const fin = valor.slice(-cifras);
  return (
    <p className="s-huella cw-s-azar">
      {inicio}
      <b className="cw-s-resalte">{fin}</b>
    </p>
  );
}

/**
 * TC3c · Detalles técnicos (hoja en celular, diálogo en escritorio): para quien quiera revisar la cadena de bloques
 * por su cuenta. Antes de que llegue el número solo hay la huella de la lista sellada.
 */
export function DialogoDetallesTecnicos({
  abierto,
  alCerrar,
  sorteo,
  alAviso,
}: {
  abierto: boolean;
  alCerrar: () => void;
  sorteo: SorteoRifa;
  alAviso: (texto: string) => void;
}) {
  const d = sorteo.detallesTecnicos;
  const huellaLista = d?.huellaLista ?? sorteo.listaSellada?.huella;
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Detalles técnicos" className="cw-s-hoja">
      <div className="cw-s-prueba">
        <p className="cl-pie cl-texto-2">Para quien quiera revisar la cadena de bloques por su cuenta.</p>
        {d ? (
          <dl className="c2-datos">
            <div>
              <dt>Contrato</dt>
              <dd className="cl-dato" title={d.contrato}>
                {huellaCorta(d.contrato)}
              </dd>
            </div>
            <div>
              <dt>Solicitud</dt>
              <dd className="cl-dato" title={d.solicitud}>
                {huellaCorta(d.solicitud)}
              </dd>
            </div>
            <div>
              <dt>Respuesta</dt>
              <dd className="cl-dato" title={d.respuesta}>
                {huellaCorta(d.respuesta)}
              </dd>
            </div>
            <div>
              <dt>Bloque</dt>
              <dd className="cl-dato">{d.bloque}</dd>
            </div>
            <div>
              <dt>Confirmaciones pedidas</dt>
              <dd className="cl-dato">{d.confirmacionesPedidas}</dd>
            </div>
          </dl>
        ) : (
          <p className="cl-cuerpo">
            El contrato, la solicitud y la respuesta se publican aquí cuando llegue el número, el {fecha(sorteo.horaAutorizada)} a las {hora(sorteo.horaAutorizada)}.
          </p>
        )}
        {huellaLista && (
          <div className="s-pila-2">
            <span className="cl-rotulo">Huella de la lista de vendidos</span>
            <p className="s-huella">{huellaEnGrupos(huellaLista)}</p>
          </div>
        )}
        {d && (
          <ol className="cl-pasos">
            {d.pasos.map((p, i) => (
              <li key={p.titulo} className="cl-paso is-pendiente">
                <span className="cl-paso__marca" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <p className="cl-paso__titulo">{p.titulo}</p>
                  <p className="cl-paso__texto">{p.detalle}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
        <div className="cl-grupo-botones cl-grupo-botones--apilado">
          {(d?.enlaces ?? [{ texto: 'Lista de vendidos (números, sin nombres)', url: sorteo.listaSellada?.enlace }]).map((e, i) => (
            <EnlaceDato key={e.texto} url={e.url} className="cl-btn cl-btn--secundario cl-btn--bloque" descarga={i === 0 && enlaceAbrible(e.url)} alEnsayo={alAviso} siempre>
              {i === 0 ? <Icono nombre="descargar" /> : <IconoS nombre="contrato" />}
              {e.texto}
            </EnlaceDato>
          ))}
        </div>
      </div>
    </Dialogo>
  );
}

/** Comparte el enlace de la página pública del sorteo (o lo copia, si el navegador no comparte). */
export function useCompartirSorteo(sorteo: SorteoRifa | null, alAviso: (texto: string) => void) {
  return async () => {
    if (!sorteo) return;
    const codigo = sorteo.rifa.codigo ?? sorteo.rifa.id;
    const url = `${window.location.origin}/sorteos/${encodeURIComponent(codigo)}`;
    const texto = `Sorteo de la ${sorteo.rifa.nombre}: ${fechaHora(sorteo.horaAutorizada)}.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Sorteo de la ${sorteo.rifa.nombre}`, text: texto, url });
      } catch {
        /* la persona cerró el menú */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      alAviso('Enlace copiado.');
    } catch {
      alAviso(url);
    }
  };
}
