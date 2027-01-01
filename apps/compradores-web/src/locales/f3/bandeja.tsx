'use client';

/** Bandeja de Mensajes (C24): buscador, filtros, Asistente de primero, permiso de notificaciones y filas. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { fechaBandeja, type Conversacion, type TipoConversacion } from '@clover/datos-compradores';
import { Buscador, Chip } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useExcluida } from '@/datos/control';
import { useRepositorio } from '@/datos/proveedor';
import { Esqueleto, Icono } from '@/locales';
import { Av, AvatarAsistente, AvGrupo, avisar, FotoMini, MenuMas, type OpcionMenu } from './comunes';
import { FranjaSinRed, textoPlano, useMensajes, type Filtro } from './chat';
import { useReportar } from './reportar';
import { FilaSolicitudes, ListaSolicitudes } from '../cuenta2026/solicitudes';
import { useCelular } from './celular';
import { AvatarDe, BandejaCelular, SolicitudesCelular } from './mensajes-celular';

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
  canal: 'Sin canales todavía.',
};

const sinTildes = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Las conversaciones que pasan el filtro y la búsqueda (sin el Asistente, que va aparte). */
export function filtrar(conversaciones: Conversacion[], filtro: Filtro, busqueda: string): Conversacion[] {
  const q = sinTildes(busqueda.trim());
  return conversaciones
    .filter((c) => c.tipo !== 'asistente' && c.solicitud !== 'recibida')
    .filter((c) => filtro === 'todos' || c.tipo === (filtro as TipoConversacion))
    .filter((c) => !q || sinTildes(`${c.nombre} ${textoPlano(c.vistaPrevia)}`).includes(q));
}

function FotoDeCanal({ rifaId }: { rifaId?: string }) {
  const c = useConsulta(async (r) => (rifaId ? (await r.rifa(rifaId)).rifa : null), [rifaId]);
  return <FotoMini rifa={c.datos ?? undefined} />;
}

/** 46 en la bandeja (el canal, con la foto de su rifa) y 42 en la cabecera del chat. */
export function AvatarConversacion({ c, tam = 46 }: { c: Pick<Conversacion, 'tipo' | 'nombre' | 'rifaId' | 'verificado' | 'foto'>; tam?: 42 | 46 }) {
  const celular = useCelular();
  if (celular && c.tipo !== 'asistente') return <AvatarDe c={c} tam={tam === 42 ? 40 : 48} />;
  if (c.tipo === 'asistente') return <AvatarAsistente tam={tam} />;
  if (c.tipo === 'canal') return tam === 46 ? <FotoDeCanal rifaId={c.rifaId} /> : <Av nombre={c.nombre} tam={tam} rifador icono="canal" />;
  if (c.tipo === 'grupo') return <AvGrupo foto={c.foto} nombre={c.nombre} tam={tam} />;
  return <Av nombre={c.nombre} tam={tam} rifador={c.tipo === 'rifador'} verificado={c.verificado ?? false} imagen={c.foto ?? null} />;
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
  const celular = useCelular();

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
  if (celular) {
    return (
      <div className="cs-tarjeta cs-permiso" role="region" aria-label="Notificaciones">
        <div className="cs-permiso__arriba">
          <span className="cl-icono-caja" aria-hidden="true">
            <Icono nombre="notificaciones" tam={20} />
          </span>
          <div>
            <h2>{estado === 'pedir' ? 'Entérate cuando te respondan' : 'Las notificaciones están apagadas'}</h2>
            <p>
              {estado === 'pedir'
                ? 'Te avisamos de mensajes, de los canales de tus rifas y del resultado de tus sorteos.'
                : 'Actívalas en los ajustes de tu navegador para saber de tus sorteos a tiempo.'}
            </p>
          </div>
        </div>
        <div className="cs-permiso__botones">
          {estado === 'pedir' && (
            <button className="cl-btn cl-btn--compacto" type="button" onClick={() => void activar()}>
              Activar notificaciones
            </button>
          )}
          <button className="cl-btn cl-btn--compacto cl-btn--secundario" type="button" onClick={ahoraNo}>
            Ahora no
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="cw-m-permiso" role="region" aria-label="Notificaciones">
      <Icono nombre="notificaciones" />
      <div>
        {estado === 'pedir' ? (
          <>
            <b>Entérate cuando te respondan</b>
            <p>Te avisamos de mensajes, novedades de tus rifas y resultados. Tú eliges cuáles en Cuenta y soporte.</p>
          </>
        ) : (
          <>
            <b>Las notificaciones están apagadas</b>
            <p>Puedes perderte respuestas y el resultado de tus sorteos. Actívalas en la configuración de tu navegador.</p>
          </>
        )}
        <div className="cw-m-permiso__botones">
          {estado === 'pedir' && (
            <button className="cl-btn cl-btn--compacto" type="button" onClick={() => void activar()}>
              Activar
            </button>
          )}
          <button className="cl-btn cl-btn--compacto cl-btn--texto" type="button" onClick={ahoraNo}>
            Ahora no
          </button>
        </div>
      </div>
    </div>
  );
}

/* --- Bandeja --------------------------------------------------------------- */

export function Bandeja({
  estado,
  conversaciones,
  solicitudes,
  elegida,
  filtro,
  alFiltrar,
  busqueda,
  alBuscar,
  alReintentar,
}: {
  estado: 'cargando' | 'listo' | 'error';
  conversaciones: Conversacion[];
  /** De personas a las que no sigue: esperan su respuesta. */
  solicitudes: Conversacion[];
  elegida?: string;
  filtro: Filtro;
  alFiltrar: (f: Filtro) => void;
  busqueda: string;
  alBuscar: (t: string) => void;
  alReintentar: () => void;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const reportar = useReportar();
  const { abrirNuevo } = useMensajes();
  const celular = useCelular();
  const repo = useRepositorio();
  /** Lo que se cambió aquí; lo demás sale de cada conversación. */
  const [silencio, setSilencio] = useState<Record<string, boolean>>({});
  const estaCallada = (c: Conversacion) => silencio[c.id] ?? c.silenciada ?? false;
  const [archivadas, setArchivadas] = useState<string[]>([]);
  const raiz = useRef<HTMLElement>(null);

  // «/» lleva al buscador.
  useEffect(() => {
    const tecla = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !/input|textarea|select/i.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        raiz.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
      }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);

  const soloSolicitudes = params.get('ver') === 'solicitudes';
  const asistente = conversaciones.find((c) => c.tipo === 'asistente');
  // Con la autoexclusión activa los grupos y canales quedan aparte y en silencio; nada invita a ver rifas.
  const excluida = useExcluida();
  const pasan = useMemo(() => filtrar(conversaciones, excluida ? 'todos' : filtro, busqueda).filter((c) => !archivadas.includes(c.id)), [conversaciones, excluida, filtro, busqueda, archivadas]);
  const deVenta = (c: Conversacion) => c.tipo === 'grupo' || c.tipo === 'canal';
  const filas = excluida ? pasan.filter((c) => !deVenta(c)) : pasan;
  const silenciados = excluida ? pasan.filter(deVenta) : [];

  // ↑/↓ recorren las filas; Enter abre (es un enlace).
  const flechas = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const enlaces = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-fila]'));
    const i = enlaces.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    enlaces[e.key === 'ArrowDown' ? Math.min(i + 1, enlaces.length - 1) : Math.max(i - 1, 0)]?.focus();
  };

  const opciones = (c: Conversacion): OpcionMenu[] => {
    const callada = estaCallada(c);
    const silenciar: OpcionMenu = {
      texto: 'Silenciar',
      icono: 'silencio',
      apoyo: c.tipo === 'canal' ? 'Igual te avisamos el resultado del sorteo' : 'No te avisamos de mensajes nuevos',
      activo: callada,
      alElegir: () => {
        setSilencio((s) => ({ ...s, [c.id]: !callada }));
        repo.ajustarConversacion(c.id, { silenciada: !callada }).catch(() => {
          setSilencio((s) => ({ ...s, [c.id]: callada }));
          avisar('No pudimos guardar el cambio. Intenta de nuevo.', 'error');
        });
      },
    };
    const reporte: OpcionMenu = {
      texto: c.tipo === 'grupo' ? 'Reportar grupo' : c.tipo === 'canal' ? 'Reportar canal' : 'Reportar conversación',
      icono: 'reportar',
      alElegir: () => reportar(c.tipo === 'grupo' ? 'grupo' : 'conversacion', c.id),
    };
    if (c.tipo === 'canal') return [silenciar, reporte];
    return [
      silenciar,
      {
        texto: 'Archivar',
        icono: 'guardar',
        alElegir: () => {
          setArchivadas((a) => [...a, c.id]);
          repo.ajustarConversacion(c.id, { archivada: true }).then(
            () => avisar('Archivaste la conversación.'),
            () => {
              setArchivadas((a) => a.filter((x) => x !== c.id));
              avisar('No pudimos archivarla. Intenta de nuevo.', 'error');
            },
          );
        },
      },
      reporte,
      c.tipo === 'grupo'
        ? { texto: 'Salir del grupo', icono: 'salir', alElegir: () => router.push(`/mensajes/${c.id}?dialogo=salir`) }
        : { texto: 'Bloquear', icono: 'bloquear', alElegir: () => router.push(`/mensajes/${c.id}?dialogo=bloquear`) },
    ];
  };

  if (celular) {
    if (soloSolicitudes) return <SolicitudesCelular estado={estado} solicitudes={solicitudes} alReintentar={alReintentar} />;
    return (
      <BandejaCelular
        estado={estado}
        filas={filas}
        silenciados={silenciados}
        solicitudes={solicitudes}
        filtros={FILTROS}
        filtro={filtro}
        alFiltrar={alFiltrar}
        busqueda={busqueda}
        alBuscar={alBuscar}
        alReintentar={alReintentar}
        excluida={excluida}
        estaCallada={estaCallada}
        opciones={(c) =>
          // En la hoja el nombre ya dice de quién se trata: basta el verbo, como en la app.
          opciones(c).map((o) => (o.icono === 'silencio' ? { texto: o.texto, icono: o.icono, activo: o.activo ?? false, alElegir: o.alElegir } : o.icono === 'reportar' ? { ...o, texto: 'Reportar' } : o))
        }
        abrirNuevo={abrirNuevo}
        permiso={excluida ? null : <TarjetaNotificaciones forzar={params.get('notificaciones') === '1'} />}
      />
    );
  }

  return (
    <aside ref={raiz} className="cw-m-bandeja" aria-label="Bandeja de mensajes">
      <div className="cw-m-bandeja__titulo">
        <h1>Mensajes</h1>
        {!excluida && (
          <button type="button" className="cl-btn-icono cl-btn-icono--tinta" aria-label="Nuevo mensaje o grupo" onClick={abrirNuevo}>
            <Icono nombre="mas" tam={20} />
          </button>
        )}
      </div>
      <Buscador className="cw-m-buscador" valor={busqueda} alCambiar={alBuscar} etiqueta="Nombre o mensaje" />
      {!excluida && (
        <div className="cw-m-filtros" role="group" aria-label="Filtrar conversaciones">
          {FILTROS.map((f) => (
            <Chip key={f.id} seleccionado={filtro === f.id} alPresionar={() => alFiltrar(f.id)}>
              {f.texto}
            </Chip>
          ))}
        </div>
      )}
      <div className="cw-m-lista" onKeyDown={flechas}>
        <FranjaSinRed />
        {soloSolicitudes ? (
          <ListaSolicitudes solicitudes={solicitudes} elegida={elegida} />
        ) : (
          <>
        {filtro === 'todos' && !busqueda.trim() && (
          <Link className="cw-m-fila" href="/mensajes/asistente" aria-current={elegida === 'asistente' ? 'true' : undefined} data-fila>
            <AvatarAsistente />
            <span className="cw-m-fila__texto">
              <b>{asistente?.nombre ?? 'Asistente de Clover'}</b>
              <small>Inteligencia artificial</small>
            </span>
          </Link>
        )}
        {!excluida && filtro === 'todos' && !busqueda.trim() && <FilaSolicitudes solicitudes={solicitudes} elegida={elegida} />}
        {!excluida && filtro === 'todos' && !busqueda.trim() && <TarjetaNotificaciones forzar={params.get('notificaciones') === '1'} />}
        {estado === 'cargando' && (
          <div aria-busy="true">
            <span className="cl-oculto" role="status">
              Cargando
            </span>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="cw-m-fila" aria-hidden="true">
                <span className="cl-esqueleto cw-m-esq-avatar" />
                <span className="cw-m-fila__texto">
                  <Esqueleto ancho="60%" />
                  <Esqueleto ancho="90%" />
                </span>
              </div>
            ))}
          </div>
        )}
        {estado === 'error' && (
          <p className="cw-m-lista__nota" role="alert">
            No cargaron tus mensajes.{' '}
            <button type="button" className="cl-enlace" onClick={alReintentar}>
              Reintentar
            </button>
          </p>
        )}
        {estado === 'listo' &&
          filas.map((c) => (
            <div key={c.id} className="cw-m-fila-caja">
              <Link className="cw-m-fila" href={`/mensajes/${c.id}`} aria-current={elegida === c.id ? 'true' : undefined} data-fila>
                <AvatarConversacion c={c} />
                <span className="cw-m-fila__texto">
                  <span className="cw-m-fila__arriba">
                    <b>
                      <span>{c.nombre}</span>
                      {estaCallada(c) && <Icono nombre="silencio" tam={16} etiqueta="Silenciado" />}
                    </b>
                    {c.fecha && <time dateTime={c.fecha}>{fechaBandeja(c.fecha, new Date())}</time>}
                  </span>
                  <span className="cw-m-fila__abajo">
                    <small>{textoPlano(c.vistaPrevia)}</small>
                    {c.noLeidos > 0 && elegida !== c.id && (
                      <span className="cw-m-cuenta" aria-label={`${c.noLeidos} sin leer`}>
                        {c.noLeidos}
                      </span>
                    )}
                  </span>
                </span>
              </Link>
              <MenuMas etiqueta={`Opciones de ${c.nombre}`} className="cw-m-fila-mas" clase="cl-btn-icono cw-m-chico" opciones={opciones(c)} />
            </div>
          ))}
        {silenciados.length > 0 && (
          <section className="cw-m-callados" aria-labelledby="m-callados">
            <h2 id="m-callados">Silenciados</h2>
            {silenciados.map((c) => {
              const dentro = (
                <>
                  {c.tipo === 'grupo' ? <AvGrupo foto={c.foto} nombre={c.nombre} tam={46} /> : <Av nombre={c.nombre} tam={46} icono="canal" />}
                  <span className="cw-m-fila__texto">
                    <b>{c.nombre}</b>
                    <small>{c.tipo === 'grupo' ? 'Puedes leerlo. No llegan avisos' : 'No se muestra mientras dure la autoexclusión'}</small>
                  </span>
                </>
              );
              return c.tipo === 'grupo' ? (
                <Link key={c.id} className="cw-m-fila" href={`/mensajes/${c.id}`} aria-current={elegida === c.id ? 'true' : undefined} data-fila>
                  {dentro}
                </Link>
              ) : (
                <div key={c.id} className="cw-m-fila is-callada">
                  {dentro}
                </div>
              );
            })}
          </section>
        )}
        {estado === 'listo' && pasan.length === 0 && busqueda.trim() && <p className="cw-m-lista__nota">No encontramos conversaciones con «{busqueda.trim()}».</p>}
        {estado === 'listo' && filas.length === 0 && !busqueda.trim() && !excluida && filtro !== 'todos' && (
          <p className="cw-m-lista__nota">
            {VACIO_FILTRO[filtro]}{' '}
            {filtro === 'grupo' && (
              <Link className="cl-enlace" href="/mensajes/nuevo-grupo">
                Crear un grupo
              </Link>
            )}
          </p>
        )}
        {estado === 'listo' && filas.length === 0 && !busqueda.trim() && (excluida || filtro === 'todos') && (
          <p className="cw-m-lista__nota cw-solo-celular">{excluida ? 'Aquí siguen tus chats sobre boletos y premios, y soporte.' : 'Aquí verás tus chats, tus grupos y los canales de las rifas en las que compres.'}</p>
        )}
          </>
        )}
      </div>
    </aside>
  );
}
