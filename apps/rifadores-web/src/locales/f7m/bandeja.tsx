'use client';

/**
 * Bandeja del chat (R22, y a la izquierda de R23, R24 y R25): buscador, fila fijada del asistente,
 * banda de preguntas, filtros y filas de conversación. Con el filtro «Grupos» lista los grupos
 * que administra (R25) con su etiqueta de rol.
 */
import Link from 'next/link';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { formatearCantidad, type Conversacion, type Grupo, type TipoConversacion } from '@clover/datos-rifadores';
import { useDatos } from '@/datos/proveedor';
import { Icono } from '@/locales/icono';
import { AvisoBreve, MenuOpciones, cuandoCorto, iniciales, inicialesNombre } from './comun';

export type Filtro = 'todos' | TipoConversacion;

const FILTROS: { id: Filtro; texto: string }[] = [
  { id: 'todos', texto: 'Todos' },
  { id: 'comprador', texto: 'Compradores' },
  { id: 'canal', texto: 'Canales' },
  { id: 'grupo', texto: 'Grupos' },
];

const SIN_RESULTADOS: Record<Exclude<Filtro, 'todos'>, { titulo: string; texto?: string }> = {
  canal: { titulo: 'No tienes canales.', texto: 'Cada rifa en venta tiene su canal. Se crea solo cuando empiezan las ventas.' },
  grupo: { titulo: 'No tienes grupos.' },
  comprador: { titulo: 'No tienes chats con compradores.' },
};

const ROL: Record<Grupo['rol'], string> = { Creador: 'Creado por ti', Administrador: 'Administras' };

export interface PropsBandeja {
  /** Conversación (CV-…) o grupo (GR-…) abierto en el centro. */
  abierta?: string;
  filtroInicial?: Filtro;
  /** Fuerza el estado vacío (mesa R22 · Vacío). */
  vacia?: boolean;
  /** Tarjeta previa de notificaciones (N1), entre el buscador y la fila del asistente. */
  notificaciones?: ReactNode;
  /** Cambia cuando se envía algo, para releer la bandeja. */
  version?: number;
  /** Fuerza la lista de grupos vacía (mesa R25 · Vacío). */
  sinGrupos?: boolean;
}

interface DatosBandeja {
  hoy: string;
  conversaciones: Conversacion[];
  grupos: Grupo[];
  pendientes: number;
  rifas: Record<string, string>;
  nombres: Record<string, string>;
}

export function useDatosBandeja(version = 0) {
  return useDatos<DatosBandeja>(async (r) => {
    const [sesion, conversaciones, grupos, preguntas, rifas] = await Promise.all([
      r.obtenerSesion(),
      r.listarConversaciones(),
      r.listarGrupos(),
      r.listarPreguntas(),
      r.listarRifas(),
    ]);
    // Nombres de los compradores (para las iniciales del avatar), desde sus compras.
    const ids = [...new Set(conversaciones.map((c) => c.rifaId).filter((x): x is string => Boolean(x)))];
    const ventas = (await Promise.all(ids.map((id) => r.listarVentasRecientes(id, 100)))).flat();
    const nombres: Record<string, string> = {};
    for (const v of ventas) nombres[v.comprador.alias] = v.comprador.nombre;
    return {
      hoy: sesion?.hoy ?? new Date().toISOString().slice(0, 10),
      conversaciones,
      grupos,
      pendientes: preguntas.filter((p) => !p.respuesta).length,
      rifas: Object.fromEntries(rifas.map((x) => [x.id, x.titulo])),
      nombres,
    };
  }, [version]);
}

/** Conversación del grupo: el repositorio no las enlaza, se buscan por nombre. */
export function conversacionDeGrupo(grupo: Grupo, conversaciones: Conversacion[]): Conversacion | undefined {
  return conversaciones.find((c) => c.tipo === 'grupo' && c.titulo === grupo.nombre);
}

export function Bandeja({ abierta, filtroInicial = 'todos', vacia, notificaciones, version, sinGrupos }: PropsBandeja) {
  const datos = useDatosBandeja(version);
  const [filtro, setFiltro] = useState<Filtro>(filtroInicial);
  const [busqueda, setBusqueda] = useState('');
  const [archivadas, setArchivadas] = useState<string[]>([]);
  const [silenciadas, setSilenciadas] = useState<string[]>([]);
  const [leidas, setLeidas] = useState<Record<string, boolean>>({});
  const [aviso, setAviso] = useState<{ texto: string; deshacer?: () => void } | null>(null);
  const cerrarAviso = useCallback(() => setAviso(null), []);

  const d = datos.estado === 'listo' ? datos.datos : null;
  const conversaciones = useMemo(() => (vacia || !d ? [] : d.conversaciones.filter((c) => !archivadas.includes(c.id))), [d, vacia, archivadas]);
  const sinNada = datos.estado === 'listo' && conversaciones.length === 0 && archivadas.length === 0;

  const q = busqueda.trim().toLowerCase();
  const visibles = conversaciones.filter((c) => (filtro === 'todos' || c.tipo === filtro) && (!q || `${c.titulo} ${c.ultimo}`.toLowerCase().includes(q)));
  const grupos = filtro === 'grupo' && d && !sinGrupos ? d.grupos.filter((g) => !q || `${g.nombre} ${g.descripcion}`.toLowerCase().includes(q)) : [];

  const noLeidos = (c: Conversacion) => {
    if (c.id === abierta) return 0;
    if (c.id in leidas) return leidas[c.id] ? 0 : Math.max(1, c.sinLeer);
    return c.sinLeer;
  };

  const archivar = (c: Conversacion) => {
    setArchivadas((a) => [...a, c.id]);
    setAviso({ texto: `Archivamos la conversación con ${c.titulo}.`, deshacer: () => setArchivadas((a) => a.filter((x) => x !== c.id)) });
  };
  const silenciar = (c: Conversacion) => setSilenciadas((s) => (s.includes(c.id) ? s.filter((x) => x !== c.id) : [...s, c.id]));

  return (
    <aside className="w-chat__bandeja w7-bandeja r7m-bandeja" aria-label="Bandeja">
      <div className="w7-buscar">
        <label className="cl-entrada">
          <Icono nombre="buscar" tamano={20} />
          <input type="search" placeholder="Buscar en mensajes" aria-label="Buscar en mensajes" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </label>
      </div>
      {notificaciones}
      <Link className="w7-fijada" href="/asistente">
        <span className="cl-icono-caja w7-caja48">
          <Icono nombre="asistente" />
        </span>
        <span className="w7-conv__texto">
          <span className="w7-conv__nombre">Asistente de Clover</span>
          <span className="w7-conv__sub">Inteligencia artificial</span>
          <span className="w7-conv__vista">Te ayudo con tus rifas, tus videos y tus respuestas.</span>
        </span>
        <Icono nombre="fijar" tamano={16} etiqueta="Fijada" />
      </Link>
      {datos.estado === 'cargando' ? (
        <div className="r7m-esqueletos" role="status" aria-live="polite">
          <span className="r7m-oculto">Cargando tus mensajes…</span>
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="r7m-esqueleto-fila">
              <span className="cl-esqueleto r7m-esq-av" />
              <span className="r7m-esq-lineas">
                <span className="cl-esqueleto" style={{ width: '60%' }} />
                <span className="cl-esqueleto" style={{ width: '40%' }} />
                <span className="cl-esqueleto" style={{ width: '85%' }} />
              </span>
            </div>
          ))}
        </div>
      ) : null}
      {datos.estado === 'error' ? (
        <div className="r-estado" role="alert">
          <p className="cl-h3">No pudimos cargar tus mensajes.</p>
          <p className="cl-texto-2">Revisa tu conexión e inténtalo de nuevo.</p>
          <button className="cl-btn cl-btn--secundario" type="button" onClick={datos.recargar}>
            Reintentar
          </button>
        </div>
      ) : null}
      {d && !sinNada ? (
        <>
          {d.pendientes > 0 ? (
            <Link className="w7-banda" href="/preguntas">
              <span className="cl-icono-caja">
                <Icono nombre="preguntar" tamano={20} />
              </span>
              <span className="w7-conv__texto">
                <span className="w7-fuerte">
                  Tienes <span className="w7-d">{d.pendientes}</span> {d.pendientes === 1 ? 'pregunta' : 'preguntas'} sin responder
                </span>
                <span className="w7-pie">Son públicas: las ven todos en la ficha de la rifa.</span>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </Link>
          ) : null}
          <div className="w7-filtros" role="group" aria-label="Filtrar">
            {FILTROS.map((f) => (
              <button key={f.id} className="cl-chip" type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
                {f.texto}
              </button>
            ))}
            <Link className="cl-btn cl-btn--texto" href="/mensajes/grupos">
              Ver grupos
            </Link>
          </div>
          {filtro === 'grupo' ? <p className="w7-bandeja-ayuda">Grupos para conversar con tus seguidores. Las ventas y los pagos van siempre por la rifa, nunca por el grupo.</p> : null}
          <div className="r7m-filas">
            {filtro === 'grupo'
              ? grupos.map((g) => {
                  const c = conversacionDeGrupo(g, d.conversaciones);
                  const n = c ? noLeidos(c) : 0;
                  return (
                    <Link key={g.id} className="w7-conv" href={`/mensajes/grupos?grupo=${g.id}`} {...(abierta === g.id || (c && abierta === c.id) ? { 'aria-current': 'true' as const } : {})}>
                      <span className="cl-icono-caja w7-caja48">
                        <Icono nombre="usuarios" />
                      </span>
                      <span className="w7-conv__texto">
                        <span className="w7-conv__nombre">{g.nombre}</span>
                        <span className="w7-conv__sub r7m-sub-rol">
                          <span className={`cl-etiqueta${g.rol === 'Administrador' ? ' w7-rol-borde' : ''}`}>{ROL[g.rol]}</span>
                          <span>
                            <span className="w7-mono">{formatearCantidad(g.miembros)}</span> miembros
                          </span>
                        </span>
                        <span className="w7-conv__vista">{c?.ultimo ?? g.descripcion}</span>
                      </span>
                      <span className="w7-conv__lado">
                        {c ? <span className="w7-mono-pie">{cuandoCorto(c.instante, d.hoy)}</span> : null}
                        {n > 0 ? (
                          <span className="w7-noleidos" aria-label={`${n} sin leer`}>
                            {n}
                          </span>
                        ) : null}
                      </span>
                    </Link>
                  );
                })
              : visibles.map((c) => (
                  <FilaConversacion
                    key={c.id}
                    c={c}
                    hoy={d.hoy}
                    rifa={c.rifaId ? d.rifas[c.rifaId] : undefined}
                    nombre={d.nombres[c.titulo]}
                    abierta={abierta === c.id}
                    noLeidos={noLeidos(c)}
                    silenciada={silenciadas.includes(c.id)}
                    alSilenciar={() => silenciar(c)}
                    alArchivar={c.tipo === 'canal' ? undefined : () => archivar(c)}
                    alMarcar={() => setLeidas((l) => ({ ...l, [c.id]: noLeidos(c) > 0 }))}
                  />
                ))}
            {(filtro === 'grupo' ? grupos.length === 0 && !sinGrupos : visibles.length === 0) ? (
              <div className="r7m-sin-resultados">
                {q ? (
                  <p className="w7-gris">No encontramos “{busqueda.trim()}” en tus mensajes.</p>
                ) : filtro !== 'todos' ? (
                  <>
                    <p className="w7-fuerte">{SIN_RESULTADOS[filtro].titulo}</p>
                    {SIN_RESULTADOS[filtro].texto ? <p className="w7-pie">{SIN_RESULTADOS[filtro].texto}</p> : null}
                    {filtro === 'grupo' ? (
                      <Link className="cl-btn cl-btn--secundario w7-btn-chico" href="/mensajes/grupos?estado=crear">
                        Crear un grupo
                      </Link>
                    ) : null}
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </>
      ) : null}
      {aviso ? (
        <AvisoBreve
          texto={aviso.texto}
          alCerrar={cerrarAviso}
          {...(aviso.deshacer
            ? {
                accion: {
                  texto: 'Deshacer',
                  alElegir: () => {
                    aviso.deshacer?.();
                    setAviso(null);
                  },
                },
              }
            : {})}
        />
      ) : null}
    </aside>
  );
}

function FilaConversacion({
  c,
  hoy,
  rifa,
  nombre,
  abierta,
  noLeidos,
  silenciada,
  alSilenciar,
  alArchivar,
  alMarcar,
}: {
  c: Conversacion;
  hoy: string;
  rifa?: string;
  nombre?: string;
  abierta: boolean;
  noLeidos: number;
  silenciada: boolean;
  alSilenciar: () => void;
  alArchivar?: () => void;
  alMarcar: () => void;
}) {
  const automatica = c.ultimo.startsWith('Respuesta automática:');
  const sub =
    c.tipo === 'canal'
      ? `Canal · ${formatearCantidad(c.miembros ?? 0)} compradores`
      : c.tipo === 'grupo'
        ? `Grupo · ${formatearCantidad(c.miembros ?? 0)} miembros`
        : (rifa ?? '');
  const opciones = [
    { texto: noLeidos > 0 ? 'Marcar como leído' : 'Marcar como no leído', icono: 'check', alElegir: alMarcar },
    { texto: silenciada ? 'Quitar silencio' : 'Silenciar', icono: 'silencio', alElegir: alSilenciar },
    ...(alArchivar ? [{ texto: 'Archivar', icono: 'descargar', alElegir: alArchivar }] : []),
  ];
  return (
    <div className="r7m-fila">
      <Link className="w7-conv" href={`/mensajes/${c.id}`} {...(abierta ? { 'aria-current': 'true' as const } : {})}>
        {c.tipo === 'comprador' ? (
          <span className="cl-avatar w7-av48" aria-hidden="true">
            {nombre ? inicialesNombre(nombre) : iniciales(c.titulo)}
          </span>
        ) : (
          <span className="cl-icono-caja w7-caja48">
            <Icono nombre={c.tipo === 'canal' ? 'canal' : 'usuarios'} />
          </span>
        )}
        <span className="w7-conv__texto">
          <span className="w7-conv__nombre">{c.titulo}</span>
          <span className="w7-conv__sub">
            {sub}
            {silenciada ? <Icono nombre="silencio" tamano={16} etiqueta="Silenciada" /> : null}
          </span>
          <span className="w7-conv__vista">
            {automatica ? <Icono nombre="automatica" tamano={16} /> : null}
            {c.ultimo}
          </span>
        </span>
        <span className="w7-conv__lado">
          <span className="w7-mono-pie">{cuandoCorto(c.instante, hoy)}</span>
          {noLeidos > 0 ? (
            <span className="w7-noleidos" aria-label={`${noLeidos} sin leer`}>
              {noLeidos}
            </span>
          ) : null}
        </span>
      </Link>
      <div className="r7m-fila__acciones">
        <button className="cl-btn-icono" type="button" aria-label={silenciada ? `Quitar silencio a ${c.titulo}` : `Silenciar a ${c.titulo}`} title={silenciada ? 'Quitar silencio' : 'Silenciar'} onClick={alSilenciar}>
          <Icono nombre="silencio" tamano={20} />
        </button>
        {alArchivar ? (
          <button className="cl-btn-icono" type="button" aria-label={`Archivar la conversación con ${c.titulo}`} title="Archivar" onClick={alArchivar}>
            <Icono nombre="descargar" tamano={20} />
          </button>
        ) : null}
        <MenuOpciones etiqueta={`Más opciones de ${c.titulo}`} opciones={opciones} />
      </div>
    </div>
  );
}
