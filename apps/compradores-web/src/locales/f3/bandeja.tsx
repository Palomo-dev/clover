'use client';

/** Bandeja de Mensajes (C24): buscador, filtros, asistente fijado, tarjeta de notificaciones y filas. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { fechaBandeja, type Conversacion, type TipoConversacion } from '@clover/datos-compradores';
import { Esqueleto, ErrorCarga, Icono } from '@/locales';
import { AvatarAsistente, avisar, iniciales, Insignia, MenuMas, type OpcionMenu } from './comunes';
import { textoPlano } from './chat';
import { useReportar } from './reportar';

type Filtro = 'todos' | 'rifador' | 'comprador' | 'grupo' | 'canal';
const FILTROS: { id: Filtro; texto: string }[] = [
  { id: 'todos', texto: 'Todos' },
  { id: 'rifador', texto: 'Rifadores' },
  { id: 'comprador', texto: 'Compradores' },
  { id: 'grupo', texto: 'Grupos' },
  { id: 'canal', texto: 'Canales' },
];
const VACIO_FILTRO: Record<Exclude<Filtro, 'todos'>, string> = {
  grupo: 'No estás en ningún grupo.',
  rifador: 'Todavía no le has escrito a ningún rifador.',
  comprador: 'Todavía no le has escrito a ningún comprador.',
  canal: 'Cuando compres un boleto, te unimos al canal de esa rifa.',
};

const sinTildes = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export function AvatarConversacion({ c, tam = 48 }: { c: Pick<Conversacion, 'tipo' | 'nombre'>; tam?: 48 | 's' }) {
  if (c.tipo === 'asistente') return <AvatarAsistente tam={tam === 's' ? 's' : 48} />;
  const clase = `cl-avatar ${tam === 's' ? 'cl-avatar--s' : 'cw-f3-avatar-48'}${c.tipo === 'rifador' || c.tipo === 'canal' ? ' cl-avatar--rifador' : ''}`;
  return (
    <span className={clase} aria-hidden="true">
      {c.tipo === 'grupo' ? <Icono nombre="usuarios" tam={20} /> : c.tipo === 'canal' ? <Icono nombre="canal" tam={20} /> : iniciales(c.nombre)}
    </span>
  );
}

/* --- Tarjeta de notificaciones (Permiso previo, versión web) --------------- */

const CLAVE_NOTIF = 'clover-notificaciones-previo';

type EstadoTarjeta = 'oculta' | 'pedir' | 'negadas';

/** Lo que dice el navegador: si admite notificaciones, si ya se pidieron y si están bloqueadas. */
function estadoNavegador(forzar: boolean): EstadoTarjeta {
  if (!('Notification' in window)) return 'oculta';
  if (forzar) return 'pedir';
  let respondida = false;
  try {
    respondida = window.localStorage.getItem(CLAVE_NOTIF) !== null;
  } catch {
    /* sin almacenamiento */
  }
  if (respondida) return 'oculta';
  return Notification.permission === 'default' ? 'pedir' : Notification.permission === 'denied' ? 'negadas' : 'oculta';
}
const sinSuscripcion = () => () => undefined;

function TarjetaNotificaciones({ forzar }: { forzar: boolean }) {
  const base = useSyncExternalStore(sinSuscripcion, () => estadoNavegador(forzar), (): EstadoTarjeta => 'oculta');
  const [elegido, setEstado] = useState<EstadoTarjeta | null>(null);
  const estado = elegido ?? base;

  const recordar = (valor: string) => {
    try {
      window.localStorage.setItem(CLAVE_NOTIF, valor);
    } catch {
      /* sin almacenamiento */
    }
  };
  const ahoraNo = () => {
    recordar('ahora_no');
    setEstado('oculta');
  };
  const activar = async () => {
    const r = await Notification.requestPermission();
    recordar(r);
    if (r === 'granted') {
      setEstado('oculta');
      avisar('Listo. Te avisamos de mensajes, canales y sorteos.');
    } else if (r === 'denied') setEstado('negadas');
  };

  if (estado === 'oculta') return null;
  return (
    <div className="cw-f3-permiso" role="region" aria-label="Notificaciones">
      <span className="cl-icono-caja">
        <Icono nombre="notificaciones" />
      </span>
      <button className="cl-btn-icono" type="button" aria-label="Ahora no" onClick={ahoraNo}>
        <Icono nombre="cerrar" />
      </button>
      {estado === 'pedir' ? (
        <>
          <p className="cl-cuerpo-fuerte">Entérate cuando te respondan</p>
          <p className="cl-pie">
            Te avisamos cuando te escriba un rifador, cuando haya novedades en el canal de tus rifas y cuando salga el resultado de tus sorteos.
            Tú eliges cuáles recibir en Cuenta y soporte.
          </p>
          <div className="cl-grupo-botones">
            <button className="cl-btn" type="button" onClick={() => void activar()}>
              Activar notificaciones
            </button>
            <button className="cl-btn cl-btn--texto" type="button" onClick={ahoraNo}>
              Ahora no
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="cl-cuerpo-fuerte">Las notificaciones están apagadas</p>
          <p className="cl-pie">
            Así no te enterarás a tiempo de las respuestas ni del resultado de tus sorteos. Puedes activarlas en la configuración de tu navegador.
          </p>
          <div className="cl-grupo-botones">
            <button className="cl-btn cl-btn--texto" type="button" onClick={ahoraNo}>
              Ahora no
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* --- Bandeja --------------------------------------------------------------- */

export function Bandeja({
  estado,
  conversaciones,
  elegida,
  alReintentar,
  vacio,
}: {
  estado: 'cargando' | 'listo' | 'error';
  conversaciones: Conversacion[];
  elegida?: string;
  alReintentar: () => void;
  vacio: boolean;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const reportar = useReportar();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [silenciadas, setSilenciadas] = useState<string[]>([]);
  const [archivadas, setArchivadas] = useState<string[]>([]);
  const [enLinea, setEnLinea] = useState(true);
  const buscador = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);

  // «/» lleva al buscador.
  useEffect(() => {
    const tecla = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !/input|textarea|select/i.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        buscador.current?.focus();
      }
    };
    document.addEventListener('keydown', tecla);
    const linea = () => setEnLinea(window.navigator.onLine);
    linea();
    window.addEventListener('online', linea);
    window.addEventListener('offline', linea);
    return () => {
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('online', linea);
      window.removeEventListener('offline', linea);
    };
  }, []);

  const asistente = conversaciones.find((c) => c.tipo === 'asistente');
  const filas = useMemo(() => {
    const q = sinTildes(busqueda.trim());
    return (vacio ? [] : conversaciones)
      .filter((c) => c.tipo !== 'asistente' && !archivadas.includes(c.id))
      .filter((c) => filtro === 'todos' || c.tipo === (filtro as TipoConversacion))
      .filter((c) => !q || sinTildes(`${c.nombre} ${textoPlano(c.vistaPrevia)}`).includes(q));
  }, [conversaciones, filtro, busqueda, archivadas, vacio]);

  // ↑/↓ recorren las filas; Enter abre (es un enlace).
  const flechas = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const enlaces = Array.from(lista.current?.querySelectorAll<HTMLElement>('[data-fila]') ?? []);
    const i = enlaces.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    enlaces[e.key === 'ArrowDown' ? Math.min(i + 1, enlaces.length - 1) : Math.max(i - 1, 0)]?.focus();
  };

  const silenciar = (c: Conversacion) => {
    setSilenciadas((s) => (s.includes(c.id) ? s.filter((x) => x !== c.id) : [...s, c.id]));
    if (c.tipo === 'grupo') avisar('Silenciaste el grupo.', 'info');
    else if (c.tipo === 'canal') avisar('Silenciaste este canal. Igual te avisamos del resultado del sorteo.', 'info');
  };

  const opciones = (c: Conversacion): OpcionMenu[] => {
    const s = { texto: 'Silenciar', alElegir: () => silenciar(c) };
    const rep = { texto: 'Reportar', alElegir: () => reportar(c.tipo === 'grupo' ? 'grupo' : 'conversacion', c.id) };
    if (c.tipo === 'canal') return [s, rep];
    return [
      s,
      { texto: 'Archivar', alElegir: () => setArchivadas((a) => [...a, c.id]) },
      rep,
      c.tipo === 'grupo'
        ? { texto: 'Salir del grupo', alElegir: () => router.push(`/mensajes/${c.id}?dialogo=salir`) }
        : { texto: 'Bloquear', alElegir: () => router.push(`/mensajes/${c.id}?dialogo=bloquear`) },
    ];
  };

  return (
    <aside className="cw-bandeja" aria-label="Bandeja de mensajes">
      <div className="cw-f3-bandeja__titulo">
        <h1 className="cl-h3">Mensajes</h1>
        <Link className="cl-btn-icono" href="/mensajes/nuevo-grupo" aria-label="Crear grupo" data-tip="Crear grupo">
          <Icono nombre="mas" />
        </Link>
      </div>
      <div className="cw-f3-bandeja__herr">
        <label className="cl-entrada">
          <Icono nombre="buscar" tam={20} />
          <input
            ref={buscador}
            type="search"
            placeholder="Busca por nombre o mensaje"
            aria-label="Busca por nombre o mensaje"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </label>
        <div className="cw-f3-chips" role="group" aria-label="Filtrar conversaciones">
          {FILTROS.map((f) => (
            <button key={f.id} className="cl-chip" type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
              {f.texto}
            </button>
          ))}
        </div>
      </div>
      <div className="cw-bandeja__lista" ref={lista} onKeyDown={flechas}>
        {filtro === 'todos' && (
          <div className="cw-f3-fila-caja">
            <Link
              className="cw-f3-asistente"
              href="/mensajes/asistente"
              aria-current={elegida === 'asistente' ? 'true' : undefined}
              data-fila
            >
              <AvatarAsistente tam={48} />
              <span className="cw-f3-asistente__texto">
                <b>{asistente?.nombre ?? 'Asistente de Clover'}</b>
                <span className="cl-etiqueta">Inteligencia artificial</span>
                <span>{asistente?.vistaPrevia ?? 'Pregúntame por rifas, garantías o tus boletos.'}</span>
              </span>
              <Icono nombre="fijar" tam={20} etiqueta="Fijado" />
            </Link>
            <MenuMas
              className="cw-f3-fila-mas cw-f3-fila-mas--asistente"
              tam={20}
              opciones={[{ texto: 'Silenciar', alElegir: () => avisar('Silenciaste el asistente.', 'info') }]}
            />
          </div>
        )}
        {filtro === 'todos' && <TarjetaNotificaciones forzar={params.get('notificaciones') === '1'} />}
        {!enLinea && (
          <div className="cl-aviso cl-aviso--exito cw-f3-aviso-bandeja" role="status">
            <Icono nombre="info" />
            <p className="cl-pie">Sin conexión. Te mostramos lo último que cargó.</p>
          </div>
        )}
        {filtro === 'canal' && filas.length > 0 && <p className="cl-pie cl-texto-2 cw-f3-ayuda-bandeja">Te unimos al canal de cada rifa en la que compras.</p>}
        {estado === 'cargando' && (
          <div aria-busy="true">
            <span className="cl-oculto" role="status">
              Cargando
            </span>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="cw-fila-chat" aria-hidden="true">
                <span className="cl-esqueleto" style={{ width: 48, height: 48, borderRadius: '50%' }} />
                <div className="cw-f3-pila">
                  <Esqueleto ancho="60%" />
                  <Esqueleto ancho="90%" />
                </div>
                <span />
              </div>
            ))}
          </div>
        )}
        {estado === 'error' && <ErrorCarga titulo="No pudimos cargar tus mensajes." alReintentar={alReintentar} />}
        {estado === 'listo' &&
          filas.map((c) => (
            <div key={c.id} className="cw-f3-fila-caja">
              <Link className="cw-fila-chat" href={`/mensajes/${c.id}`} aria-current={elegida === c.id ? 'true' : undefined} data-fila>
                <AvatarConversacion c={c} />
                <div style={{ minWidth: 0 }}>
                  <p className="cw-fila-chat__nombre">
                    <span className="cw-f3-corta">{c.nombre}</span>
                    {c.verificado && <Insignia />}
                    {c.tipo === 'grupo' && <span className="cl-etiqueta">Grupo</span>}
                    {c.tipo === 'canal' && <span className="cl-etiqueta">Canal</span>}
                    {silenciadas.includes(c.id) && <Icono nombre="silencio" tam={16} etiqueta="Silenciado" />}
                  </p>
                  <p className="cw-fila-chat__ultimo">{textoPlano(c.vistaPrevia)}</p>
                </div>
                <div className="cw-fila-chat__lado">
                  <time dateTime={c.fecha}>{fechaBandeja(c.fecha, new Date())}</time>
                  {c.noLeidos > 0 && elegida !== c.id && (
                    <span className="cw-contador" aria-label={`${c.noLeidos} sin leer`}>
                      {c.noLeidos}
                    </span>
                  )}
                </div>
              </Link>
              <MenuMas className="cw-f3-fila-mas" tam={20} opciones={opciones(c)} />
            </div>
          ))}
        {estado === 'listo' && filas.length === 0 && busqueda.trim() && (
          <p className="cl-cuerpo cl-texto-2 cw-f3-ayuda-bandeja">No encontramos conversaciones con “{busqueda.trim()}”.</p>
        )}
        {estado === 'listo' && filas.length === 0 && !busqueda.trim() && filtro !== 'todos' && (
          <div className="cw-f3-ayuda-bandeja cw-f3-pila">
            <p className="cl-cuerpo cl-texto-2">{VACIO_FILTRO[filtro]}</p>
            {filtro === 'grupo' && (
              <Link className="cl-btn cl-btn--texto cw-f3-plano" href="/mensajes/nuevo-grupo" style={{ alignSelf: 'flex-start' }}>
                Crear un grupo
              </Link>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
