'use client';

/**
 * La lista de Mensajes (R22, y a la izquierda de cada conversación): buscador, filtros, preguntas sin responder, el
 * asistente y las conversaciones, con sus opciones. Archivados y bloqueados tienen su propia vista.
 */
import Link from 'next/link';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { formatearCantidad, formatearFecha, type Conversacion, type Grupo, type TipoConversacion } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, Buscador, Chip, Icono } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { EstadoCentrado, horaAhora, useCelular, useUltimos } from '@/locales/kit';
import { Av, AvatarIA, Caja, CajaGrupo, MenuMas, cuandoCorto, plural, useAvisos, type FilaMas } from './comun';
import { FilaDeslizable, type AccionDeslizar } from './deslizable';
import { useMensajesNuevos } from './en-vivo';
import { DialogoBloquear, DialogoReportar } from './dialogos';
import { bandeja, conCambios, useAjustar, useBandeja } from './estado-bandeja';

export type Filtro = 'todos' | TipoConversacion;
type Vista = 'bandeja' | 'archivados' | 'bloqueados';

const FILTROS: { id: Filtro; texto: string }[] = [
  { id: 'todos', texto: 'Todos' },
  { id: 'comprador', texto: 'Compradores' },
  { id: 'canal', texto: 'Canales' },
  { id: 'grupo', texto: 'Grupos' },
];

const SIN_FILAS: Record<Exclude<Filtro, 'todos'>, { titulo: string; texto: string }> = {
  canal: { titulo: 'Aún no tienes canales', texto: 'Cada rifa en venta tiene su canal. Se crea solo cuando empiezan las ventas.' },
  grupo: { titulo: 'Aún no tienes grupos', texto: 'Sirven para conversar con quienes te siguen.' },
  comprador: { titulo: 'Nadie te ha escrito', texto: 'Cuando alguien te escriba, lo ves aquí.' },
};

/** En celular, lo mismo con la forma y las palabras de la app. */
const SIN_FILAS_CELULAR: Record<Exclude<Filtro, 'todos'>, { icono: NombreIcono; titulo: string; texto: string }> = {
  canal: { icono: 'canal', ...SIN_FILAS.canal },
  grupo: { icono: 'usuarios', ...SIN_FILAS.grupo },
  comprador: { icono: 'mensajes', titulo: 'Ningún comprador te ha escrito', texto: SIN_FILAS.comprador.texto },
};

export interface OpcionesLista {
  /** Conversación (CV-…) o grupo (GR-…) abierto en el centro. */
  abierta?: string;
  /** Cambia cuando se envía algo, para releer la lista. */
  version?: number;
  /** Variante de la pantalla: `vacio`, `cargando`, `error`, `sin-red`. */
  variante?: string;
}

export function useDatosBandeja(version = 0) {
  return useDatos(
    async (r) => {
      const [sesion, activas, archivadas, grupos, preguntas, rifas, automaticas] = await Promise.all([r.obtenerSesion(), r.listarConversaciones(), r.listarArchivadas().catch(() => []), r.listarGrupos(), r.listarPreguntas(), r.listarRifas(), r.contarAutomaticas().catch(() => null)]);
      const conversaciones = [...activas, ...archivadas.filter((a) => !activas.some((c) => c.id === a.id))];
      const enVenta = rifas.filter((x) => x.estado === 'En venta');
      return {
        hoy: sesion?.hoy ?? new Date().toISOString().slice(0, 10),
        conversaciones,
        grupos,
        pendientes: preguntas.filter((p) => !p.respuesta).length,
        /** Rifas con las respuestas automáticas encendidas; `null` si no se pudo saber. */
        automaticas,
        enVenta: enVenta[0]?.id ?? null,
        hora: horaAhora(),
      };
    },
    [version],
  );
}

/** Conversación del grupo. */
export function conversacionDeGrupo(grupo: Grupo, conversaciones: Conversacion[]): Conversacion | undefined {
  // Con la API son la misma cosa y comparten código; en el ejemplo se juntan por nombre.
  return conversaciones.find((c) => c.tipo === 'grupo' && (c.id === grupo.id || c.titulo === grupo.nombre));
}

/** Todo lo que sabe la lista. Va aparte para que el centro de Mensajes diga lo mismo (buscar, cargar, error). */
export function useLista({ abierta, version = 0, variante = '' }: OpcionesLista = {}) {
  const [vuelta, setVuelta] = useState(0);
  const carga = useDatosBandeja(version * 1000 + vuelta);
  const { datos: ultimos, viejo } = useUltimos(carga);
  useMensajesNuevos(() => setVuelta((v) => v + 1));
  const guardado = useBandeja();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [vista, setVista] = useState<Vista>('bandeja');

  const d = variante === 'cargando' || variante === 'error' ? null : ultimos;
  const estado = variante === 'cargando' || variante === 'error' ? variante : d ? 'listo' : carga.estado;
  const todas = useMemo(
    () => (!d || variante === 'vacio' ? [] : d.conversaciones.map((c) => conCambios(c, guardado)).map((c) => (c.id === abierta ? { ...c, sinLeer: 0 } : c))),
    [d, variante, abierta, guardado],
  );
  const activas = todas.filter((c) => !c.archivada);
  const q = busqueda.trim();
  const visibles = activas.filter((c) => (q ? `${c.titulo} ${c.ultimo}`.toLowerCase().includes(q.toLowerCase()) : filtro === 'todos' || c.tipo === filtro));
  return {
    d,
    estado,
    viejo: viejo || variante === 'sin-red',
    recargar: () => setVuelta((v) => v + 1),
    abierta,
    filtro,
    setFiltro,
    q,
    busqueda,
    setBusqueda,
    vista,
    setVista,
    activas,
    visibles,
    archivadas: todas.filter((c) => c.archivada),
    bloqueadas: todas.filter((c) => c.bloqueada),
    vacia: estado === 'listo' && todas.length === 0,
    sinLeer: activas.reduce((n, c) => n + c.sinLeer, 0),
  };
}
export type Lista = ReturnType<typeof useLista>;

/* --- Estados que se dicen en el centro y, en celular, en la lista ----------- */

export function EstadoSinResultados({ l, nivel = 2 }: { l: Lista; nivel?: 1 | 2 }) {
  return (
    <EstadoCentrado
      nivel={nivel}
      icono="buscar"
      titulo={`No encontramos a «${l.q}»`}
      texto="Busca por alias o por una palabra del mensaje."
      acciones={
        <Boton variante="secundario" onClick={() => l.setBusqueda('')}>
          Borrar la búsqueda
        </Boton>
      }
    />
  );
}

export function EstadoErrorMensajes({ alReintentar }: { alReintentar: () => void }) {
  const celular = useCelular();
  return <EstadoCentrado tono="error" nivel={2} {...(celular ? { icono: 'sin-red' as const } : {})} titulo="No pudimos cargar tus mensajes" texto="Siguen guardados. Vuelve a intentar." acciones={<Boton onClick={alReintentar}>Reintentar</Boton>} />;
}

export function EstadoSinMensajes({ rifa }: { rifa: string | null }) {
  return (
    <EstadoCentrado
      nivel={2}
      icono="mensajes"
      titulo="Aquí te escriben tus compradores"
      texto="Cuando tu rifa esté en venta, sus preguntas llegan a esta bandeja."
      acciones={
        <Boton href={rifa ? `/rifas/${rifa}?pestana=compartir` : '/rifas'} comoEnlace={Link}>
          {rifa ? 'Compartir mi rifa' : 'Ver mis rifas'}
        </Boton>
      }
    />
  );
}

/* --- La lista --------------------------------------------------------------- */

/** Con su propio estado: al lado de una conversación. */
export function Bandeja({ aviso, ...opciones }: OpcionesLista & { aviso?: ReactNode }) {
  const l = useLista(opciones);
  return <ListaMensajes l={l} aviso={aviso} />;
}

/** `centro`: el centro ya dice que no hay resultados o que falló; aquí solo se repite en celular. */
export function ListaMensajes({ l, aviso, centro }: { l: Lista; aviso?: ReactNode; centro?: boolean }) {
  const tira = useRef<HTMLDivElement>(null);
  const repo = useRepositorio();
  const celular = useCelular();
  const { mostrar, dibujo } = useAvisos();
  const [persona, setPersona] = useState<{ c: Conversacion; que: 'reportar' | 'bloquear' } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const { d } = l;
  const clase = centro ? 'rw-solo-celular' : undefined;

  const ajustar = useAjustar(useCallback((m: string) => mostrar(m, { icono: 'alerta' }), [mostrar]));

  const silenciar = (c: Conversacion) => {
    const antes = Boolean(c.silenciada);
    mostrar(antes ? `Ya te avisamos de ${c.titulo}.` : `Silenciaste a ${c.titulo}.`, { icono: antes ? 'volumen' : 'silencio', deshacer: () => void ajustar({ ...c, silenciada: !antes }, { silenciada: antes }) });
    void ajustar(c, { silenciada: !antes });
  };
  const archivar = (c: Conversacion, si = true) => {
    mostrar(si ? 'Archivaste la conversación.' : 'La conversación volvió a Mensajes.', { icono: 'archivar', deshacer: () => void ajustar({ ...c, archivada: si }, { archivada: !si }) });
    void ajustar(c, { archivada: si });
  };
  const administro = (c: Conversacion) => c.tipo === 'grupo' && Boolean(d?.grupos.some((g) => conversacionDeGrupo(g, [c]) && g.rol !== 'Miembro'));
  const opcionesDe = (c: Conversacion): FilaMas[] => {
    const archivada = l.vista === 'archivados';
    return [
      { icono: 'check', texto: c.sinLeer ? 'Marcar como leída' : 'Marcar como no leída', alElegir: () => void ajustar(c, { noLeida: !c.sinLeer }) },
      c.silenciada ? { icono: 'volumen', texto: 'Volver a avisarme', alElegir: () => silenciar(c) } : { icono: 'silencio', texto: 'Silenciar', alElegir: () => silenciar(c) },
      // Los canales y los grupos que administras no se archivan.
      ...(c.tipo === 'canal' || administro(c) ? [] : [{ icono: 'archivar' as const, texto: archivada ? 'Volver a Mensajes' : 'Archivar', alElegir: () => archivar(c, !archivada) }]),
      ...(c.tipo === 'comprador' ? [{ icono: 'reportar' as const, texto: 'Reportar', alElegir: () => setPersona({ c, que: 'reportar' }) }] : []),
      ...(c.tipo === 'comprador' && !l.bloqueadas.some((b) => b.id === c.id) ? [{ icono: 'bloquear' as const, texto: 'Bloquear', alElegir: () => setPersona({ c, que: 'bloquear' }) }] : []),
    ];
  };
  /** Lo que aparece al deslizar la fila en celular. */
  const deslizar = (c: Conversacion): { izquierda?: AccionDeslizar; derecha: AccionDeslizar[] } =>
    l.vista === 'archivados'
      ? { derecha: [{ texto: 'Volver a Mensajes', icono: 'mensajes', alElegir: () => archivar(c, false) }] }
      : {
          izquierda: { texto: c.sinLeer ? 'Leída' : 'No leída', icono: 'check', alElegir: () => void ajustar(c, { noLeida: !c.sinLeer }) },
          derecha: [
            { texto: c.silenciada ? 'Con aviso' : 'Silenciar', icono: c.silenciada ? 'volumen' : 'silencio', alElegir: () => silenciar(c) },
            ...(c.tipo === 'canal' || administro(c) ? [] : [{ texto: 'Archivar', icono: 'archivar' as const, oscura: true, alElegir: () => archivar(c) }]),
          ],
        };
  const fila = (c: Conversacion) => (
    <FilaConversacion key={c.id} {...(celular ? { deslizar: deslizar(c) } : {})} c={c} hoy={d?.hoy ?? ''} q={l.vista === 'bandeja' ? l.q : ''} abierta={l.abierta === c.id} silenciada={Boolean(c.silenciada)} opciones={opcionesDe(c)} {...(c.tipo === 'grupo' && d ? { grupo: d.grupos.find((g) => conversacionDeGrupo(g, [c])) } : {})} />
  );

  const capas = (
    <>
      {persona?.que === 'reportar' ? (
        <DialogoReportar
          alias={persona.c.titulo}
          alEnviar={(motivo) => repo.reportarConversacion(persona.c.id, motivo)}
          alCerrar={() => setPersona(null)}
          alListo={() => {
            setPersona(null);
            mostrar('Recibimos tu reporte. Clover lo revisa.');
          }}
        />
      ) : null}
      {persona?.que === 'bloquear' ? (
        <DialogoBloquear
          alias={persona.c.titulo}
          ocupado={ocupado}
          alCerrar={() => setPersona(null)}
          alBloquear={async () => {
            setOcupado(true);
            try {
              await repo.bloquearConversacion(persona.c.id);
              bandeja.bloquear(persona.c.id, true);
              l.recargar();
              mostrar(`Bloqueaste a ${persona.c.titulo}.`, { icono: 'bloquear' });
            } catch {
              mostrar(`No pudimos bloquear a ${persona.c.titulo}. Inténtalo de nuevo.`, { icono: 'alerta' });
            }
            setOcupado(false);
            setPersona(null);
          }}
        />
      ) : null}
      {dibujo}
    </>
  );

  if (l.vista !== 'bandeja' && d) {
    const bloqueados = l.vista === 'bloqueados';
    const filas = bloqueados ? l.bloqueadas : l.archivadas;
    return (
      <>
        <div className="rw-m-volver">
          <button type="button" className="cl-btn-icono cl-btn-icono--relleno" aria-label="Volver a Mensajes" onClick={() => l.setVista('bandeja')}>
            <Icono nombre="atras" />
          </button>
          <h1>{bloqueados ? 'Bloqueados' : 'Archivados'}</h1>
        </div>
        {celular && bloqueados ? (
          <BloqueadosCelular avisar={mostrar} alCambiar={l.recargar} />
        ) : filas.length ? (
          <>
            <ul className="rw-m-filas">
              {bloqueados
                ? filas.map((c) => (
                    <li key={c.id} className="rw-m-fila">
                      <Av alias={c.titulo} foto={c.foto} />
                      <span className="rw-m-fila__texto">
                        <b>{c.titulo}</b>
                        <span>{c.ultimo && c.instante ? `Última vez: ${cuandoCorto(c.instante, d.hoy)}` : 'Todavía no hay mensajes'}</span>
                      </span>
                      <Boton
                        compacto
                        variante="secundario"
                        aria-label={`Desbloquear a ${c.titulo}`}
                        onClick={() => {
                          void repo.desbloquearConversacion(c.id).then(
                            () => {
                              bandeja.bloquear(c.id, false);
                              mostrar(`Desbloqueaste a ${c.titulo}.`, { deshacer: () => void repo.bloquearConversacion(c.id).then(() => bandeja.bloquear(c.id, true)) });
                            },
                            () => mostrar(`No pudimos desbloquear a ${c.titulo}. Inténtalo de nuevo.`, { icono: 'alerta' }),
                          );
                        }}
                      >
                        Desbloquear
                      </Boton>
                    </li>
                  ))
                : filas.map(fila)}
            </ul>
            <p className="rw-m-apoyo">{bloqueados ? 'No te pueden escribir. Sus boletos siguen vigentes.' : 'Si te escriben, vuelven a Mensajes.'}</p>
          </>
        ) : celular ? (
          <EstadoCentrado nivel={2} icono="archivar" titulo="No tienes conversaciones archivadas" texto="Desliza una conversación en Mensajes para guardarla aquí." />
        ) : (
          <SinFilas titulo={bloqueados ? 'No has bloqueado a nadie' : 'No tienes conversaciones archivadas'} texto={bloqueados ? 'A quien bloquees lo puedes desbloquear desde aquí.' : 'Archiva una conversación desde sus opciones para guardarla aquí.'} />
        )}
        {capas}
      </>
    );
  }

  const filtros = [...FILTROS].sort((a, b) => Number(b.id === l.filtro) - Number(a.id === l.filtro));
  const grupos = l.filtro === 'grupo' && !l.q && d && !celular ? d.grupos.filter((g) => !conversacionDeGrupo(g, d.conversaciones)) : [];
  return (
    <>
      <div className="rw-m-titulo">
        <h1>Mensajes</h1>
        <MenuMas
          etiqueta="Más opciones de Mensajes"
          titulo="Mensajes"
          filas={[
            { icono: 'historial', texto: 'Actualizar', alElegir: l.recargar },
            {
              icono: 'automatica',
              texto: 'Respuestas automáticas',
              href: '/respuestas-automaticas',
              ...(d && d.automaticas !== null ? { apoyo: d.automaticas ? `Encendidas para ${plural(d.automaticas, 'rifa', 'rifas')}` : 'Apagadas' } : {}),
            },
            // En celular, como en la app, a los grupos se llega por su filtro y por Perfil.
            ...(celular ? [] : [{ icono: 'usuarios' as const, texto: 'Grupos', href: '/mensajes/grupos', ...(d ? { apoyo: plural(d.grupos.length, 'grupo', 'grupos') } : {}) }]),
            { icono: 'archivar', texto: 'Archivados', apoyo: plural(l.archivadas.length, 'conversación', 'conversaciones'), alElegir: () => l.setVista('archivados') },
            { icono: 'bloquear', texto: 'Bloqueados', apoyo: plural(l.bloqueadas.length, 'persona', 'personas'), alElegir: () => l.setVista('bloqueados') },
          ]}
        />
      </div>
      {l.estado === 'error' || l.vacia ? null : <Buscador className="rw-m-buscador" valor={l.busqueda} alCambiar={l.setBusqueda} etiqueta="Buscar por nombre o mensaje" />}
      {l.viejo && d ? (
        <div className="rw-m-linea" role="status">
          <Icono nombre="sin-red" tamano={24} />
          <p>Sin conexión. Esto es de las {d.hora}.</p>
          <button type="button" onClick={l.recargar}>
            Reintentar
          </button>
        </div>
      ) : null}

      {l.estado === 'cargando' ? <ListaCargando /> : null}
      {l.estado === 'error' ? (
        <div className={clase}>
          <EstadoErrorMensajes alReintentar={l.recargar} />
        </div>
      ) : null}
      {l.vacia ? (
        <>
          <ul className="rw-m-filas">
            <FilaAsistente />
          </ul>
          <div className={clase}>
            <EstadoSinMensajes rifa={d?.enVenta ?? null} />
          </div>
        </>
      ) : null}

      {d && !l.vacia && l.q ? (
        l.visibles.length ? (
          <>
            <p className="rw-m-apoyo" role="status">
              {plural(l.visibles.length, 'resultado', 'resultados')}
            </p>
            <ul className="rw-m-filas rw-m-filas--cerca">{l.visibles.map(fila)}</ul>
          </>
        ) : (
          <div className={clase}>
            <EstadoSinResultados l={l} />
          </div>
        )
      ) : null}

      {d && !l.vacia && !l.q ? (
        <>
          <div ref={tira} className={`rw-m-filtros${l.viejo ? ' rw-solo-escritorio' : ''}`} role="group" aria-label="Filtrar">
            {filtros.map((f) => (
              <Chip
                key={f.id}
                seleccionado={l.filtro === f.id}
                alPresionar={() => {
                  l.setFiltro(f.id);
                  // El elegido pasa de primero: en celular la tira vuelve al comienzo para que se vea.
                  tira.current?.scrollTo?.({ left: 0 });
                }}
              >
                {f.texto}
              </Chip>
            ))}
          </div>
          {l.viejo ? null : aviso}
          {l.filtro === 'todos' && d.pendientes > 0 && !aviso ? (
            <Link className="rw-m-banda" href="/preguntas">
              <Icono nombre="info" tamano={24} />
              <span>
                <b>{plural(d.pendientes, 'pregunta', 'preguntas')} sin responder</b>
                <small>Son públicas, en la ficha de tu rifa</small>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </Link>
          ) : null}
          {l.visibles.length || grupos.length || l.filtro === 'todos' ? (
            <ul className="rw-m-filas">
              {l.filtro === 'todos' ? <FilaAsistente /> : null}
              {l.visibles.map(fila)}
              {grupos.map((g) => (
                <li key={g.id} className="rw-m-fila" data-elegida={l.abierta === g.id || undefined}>
                  <Link href={`/mensajes/grupos?grupo=${g.id}`} {...(l.abierta === g.id ? { 'aria-current': 'true' as const } : {})}>
                    <Caja icono="usuarios" />
                    <span className="rw-m-fila__texto">
                      <b>{g.nombre}</b>
                      <span>{g.descripcion || `${formatearCantidad(g.miembros)} miembros`}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : celular ? (
            <EstadoCentrado
              nivel={2}
              {...SIN_FILAS_CELULAR[l.filtro]}
              {...(l.filtro === 'grupo'
                ? {
                    acciones: (
                      <Boton href="/mensajes/grupos?estado=crear" comoEnlace={Link}>
                        Crear un grupo
                      </Boton>
                    ),
                  }
                : {})}
            />
          ) : (
            <SinFilas {...SIN_FILAS[l.filtro]}>
              {l.filtro === 'grupo' ? (
                <Boton compacto variante="secundario" href="/mensajes/grupos?estado=crear" comoEnlace={Link}>
                  Crear un grupo
                </Boton>
              ) : null}
            </SinFilas>
          )}
          {l.filtro === 'grupo' && (l.visibles.length || grupos.length) ? (
            <Boton bloque variante="secundario" className="rw-m-todos" href="/mensajes/grupos" comoEnlace={Link}>
              Ver todos los grupos
            </Boton>
          ) : null}
        </>
      ) : null}
      {capas}
    </>
  );
}

function SinFilas({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
  return (
    <div className="rw-m-nada">
      <b>{titulo}</b>
      <p>{texto}</p>
      {children}
    </div>
  );
}

/** A quiénes bloqueaste y desde cuándo, con la forma de la app. */
function BloqueadosCelular({ avisar, alCambiar }: { avisar: ReturnType<typeof useAvisos>['mostrar']; alCambiar: () => void }) {
  const repo = useRepositorio();
  const carga = useDatos((r) => r.listarBloqueados(), []);
  const { datos: gente } = useUltimos(carga);
  if (!gente) return carga.estado === 'error' ? <EstadoErrorMensajes alReintentar={carga.recargar} /> : <ListaCargando />;
  if (!gente.length) return <EstadoCentrado nivel={2} icono="bloquear" titulo="No has bloqueado a nadie" texto="A quien bloquees lo puedes desbloquear desde aquí." />;
  return (
    <>
      <ul className="rw-m-filas">
        {gente.map((p) => (
          <li key={p.persona} className="rw-m-fila rw-m-fila--bloqueada">
            <Av alias={p.alias} />
            <span className="rw-m-fila__texto">
              <b>{p.alias}</b>
              <span>Bloqueado el {formatearFecha(p.desde)}</span>
            </span>
            <Boton
              compacto
              variante="secundario"
              aria-label={`Desbloquear a ${p.alias}`}
              onClick={() =>
                void repo.desbloquearPersona(p.persona).then(
                  () => {
                    avisar(`Desbloqueaste a ${p.alias}.`);
                    carga.recargar();
                    alCambiar();
                  },
                  () => avisar(`No pudimos desbloquear a ${p.alias}. Inténtalo de nuevo.`, { icono: 'alerta' }),
                )
              }
            >
              Desbloquear
            </Boton>
          </li>
        ))}
      </ul>
      <p className="rw-m-apoyo">No te pueden escribir. Sus boletos siguen vigentes.</p>
    </>
  );
}

function ListaCargando() {
  return (
    <div className="rw-m-cargando" role="status">
      <span className="cl-solo-lector">Cargando tus mensajes…</span>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i}>
          <span className="cl-esqueleto" />
          <span>
            <i className="cl-esqueleto" />
            <i className="cl-esqueleto" />
          </span>
        </div>
      ))}
    </div>
  );
}

function FilaAsistente() {
  return (
    <li className="rw-m-fila">
      <Link href="/asistente">
        <AvatarIA />
        <span className="rw-m-fila__texto">
          <b>Asistente de Clover</b>
          <small>Inteligencia artificial</small>
          <span>¿En qué te ayudo con tu rifa?</span>
        </span>
      </Link>
    </li>
  );
}

/** Lo buscado, resaltado. */
function Resaltado({ texto, q }: { texto: string; q: string }) {
  const i = q ? texto.toLowerCase().indexOf(q.toLowerCase()) : -1;
  return i < 0 ? (
    <>{texto}</>
  ) : (
    <>
      {texto.slice(0, i)}
      <mark>{texto.slice(i, i + q.length)}</mark>
      {texto.slice(i + q.length)}
    </>
  );
}

function FilaConversacion({ c, hoy, q, abierta, silenciada, opciones, grupo, deslizar }: { /** Solo en celular. */ deslizar?: { izquierda?: AccionDeslizar; derecha: AccionDeslizar[] }; c: Conversacion; hoy: string; q: string; abierta: boolean; silenciada: boolean; opciones: FilaMas[]; grupo?: Grupo | undefined }) {
  const titulo = c.tipo === 'canal' ? `Canal · ${c.titulo.replace(/ · Canal$/, '')}` : c.titulo;
  const sinNada = deslizar ? (c.tipo === 'canal' ? 'Aún sin novedades' : 'Aún no hay mensajes') : 'Todavía no hay mensajes';
  const caja = useRef<HTMLLIElement>(null);
  const abrirOpciones = () => caja.current?.querySelector<HTMLElement>('[aria-expanded="false"]')?.click();
  const enlace = (
    <Link href={grupo && c.tipo === 'grupo' ? `/mensajes/grupos?grupo=${grupo.id}` : `/mensajes/${c.id}`} onClick={() => bandeja.marcar(c, 0)} {...(abierta ? { 'aria-current': 'true' as const } : {})}>
      {c.tipo === 'comprador' ? <Av alias={c.titulo} foto={c.foto} /> : c.tipo === 'grupo' ? <CajaGrupo grupo={{ id: c.id, conFoto: Boolean(c.foto), ...(c.foto ? { foto: c.foto } : {}) }} lado={48} /> : <Caja icono="canal" tono="pino" />}
      <span className="rw-m-fila__texto">
        <b>
          <Resaltado texto={titulo} q={q} />
        </b>
        <span>
          {c.ultimo ? <Resaltado texto={c.ultimo} q={q} /> : sinNada}
        </span>
      </span>
      <span className="rw-m-fila__lado">
        <time dateTime={c.instante}>{cuandoCorto(c.instante, hoy)}</time>
        {c.sinLeer > 0 ? (
          <span className="rw-m-cuenta" role="img" aria-label={`${c.sinLeer} sin leer`}>
            {c.sinLeer}
          </span>
        ) : silenciada ? (
          <Icono nombre="silencio" tamano={16} etiqueta="Silenciada" />
        ) : null}
      </span>
    </Link>
  );
  return (
    <li
      ref={caja}
      className="rw-m-fila"
      data-elegida={abierta || undefined}
      data-sin-leer={c.sinLeer > 0 || undefined}
      // Clic derecho, o mantener el dedo: las mismas opciones del botón.
      onContextMenu={(e) => {
        e.preventDefault();
        abrirOpciones();
      }}
    >
      {deslizar ? (
        <FilaDeslizable {...deslizar} alMantener={abrirOpciones}>
          {enlace}
        </FilaDeslizable>
      ) : (
        enlace
      )}
      <MenuMas className="rw-m-fila__mas" etiqueta={`Opciones de ${titulo}`} titulo={titulo} filas={opciones} variante="normal" lado="izquierda" />
    </li>
  );
}
