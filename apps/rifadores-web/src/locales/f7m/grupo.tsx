'use client';

/**
 * Un grupo (R25): su conversación al lado de la bandeja, su información, quiénes están, quiénes piden entrar, invitar y
 * cerrarlo. Quien escribe sale con su alias; los teléfonos y los enlaces de pago se ocultan igual que en los demás mensajes.
 */
import Link from 'next/link';
import { useCallback, useState, type ReactNode } from 'react';
import {
  ErrorRepositorio,
  formatearCantidad,
  formatearFecha,
  type Conversacion,
  type Grupo,
  type Invitable,
  type MiembroGrupo,
  type ResultadoInvitar,
  type SolicitudGrupo,
} from '@clover/datos-rifadores';
import { AreaTexto, Boton, Buscador, Campo, Casilla, Chat, Entrada, Icono } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { BarraAccion, Cargando, Dialogo, EsqueletoLista, EstadoCentrado, Migas, useCelular, useUltimos } from '@/locales/kit';
import { textoMayores, useReglas } from '@/locales/reglas';
import { Av, BarraHilo, CajaGrupo, Confirmar, MenuMas, Trio, copiar, cuandoCorto, diaCorto, useAlFinal, useAvisos, useEstable, type FilaMas } from './comun';
import { useMensajesNuevos } from './en-vivo';
import { Compositor } from './compositor';
import { Adjuntar, Burbujas, ErrorHilo, HiloCargando, juntar, useEnvio, type MensajeHilo } from './conversacion';
import { bandeja, conCambios, useAjustar, useBandeja } from './estado-bandeja';

export const SOLO_CONVERSAR = 'Las ventas y los pagos van siempre por la rifa, nunca por el grupo.';

export const rutaGrupo = (id: string, ver?: 'info' | 'seguidores') => `/mensajes/grupos?grupo=${encodeURIComponent(id)}${ver ? `&ver=${ver}` : ''}`;

export const cuantosMiembros = (n: number) => `${formatearCantidad(n)} ${n === 1 ? 'miembro' : 'miembros'}`;

/** Cuánto sirve un enlace nuevo. */
const DIAS_ENLACE = 7;
/** El servidor da la ruta; el sitio es el de compradores, que es donde se abre. */
export const enlaceCompleto = (ruta: string) => `${(process.env.NEXT_PUBLIC_CLOVER_COMPRADORES ?? 'https://goclover.app').replace(/\/$/, '')}${ruta}`;

/** Lo que decide el servidor se dice con sus palabras; una caída, con las de la app. */
const porQue = (e: unknown, siNo: string) => (e instanceof ErrorRepositorio && e.codigoApi && e.codigo !== 'red' ? e.message : siNo);

const administra = (g: Grupo) => g.rol !== 'Miembro';

export type OpcionesGrupo = ReturnType<typeof useOpcionesGrupo>;

/** Las opciones de un grupo, iguales en la lista y en la conversación, con los diálogos que abren. */
export function useOpcionesGrupo(alCambiar?: () => void) {
  const repo = useRepositorio();
  const celular = useCelular();
  const guardado = useBandeja();
  const { cerrados } = guardado;
  const { mostrar, dibujo } = useAvisos();
  const ajustar = useAjustar(useCallback((m: string) => mostrar(m, { icono: 'alerta' }), [mostrar]));
  const [cerrar, setCerrar] = useState<Grupo | null>(null);
  const [salir, setSalir] = useState<Grupo | null>(null);
  const [editar, setEditar] = useState<Grupo | null>(null);
  const [invitar, setInvitar] = useState<Grupo | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const estaCerrado = (g: Grupo) => Boolean(g.cerrado) || cerrados.includes(g.id);
  /** Sin conversación a la mano, el grupo y su conversación comparten código. */
  const filas = (g: Grupo, conv?: Conversacion, dentro?: 'info'): FilaMas[] => {
    const hilo = conCambios(conv ?? { id: g.id, tipo: 'grupo', titulo: g.nombre, ultimo: '', instante: '', sinLeer: 0 }, guardado);
    const silenciado = Boolean(hilo.silenciada);
    const abierto = !estaCerrado(g);
    return [
      ...(dentro === 'info' ? [] : [{ icono: 'info' as const, texto: 'Ver el grupo', href: rutaGrupo(g.id, 'info') }]),
      ...(abierto && administra(g)
        ? [
            { icono: 'compartir' as const, texto: 'Invitar', alElegir: () => setInvitar(g) },
            { icono: 'editar' as const, texto: celular ? 'Editar el grupo' : 'Editar el nombre', alElegir: () => setEditar(g) },
          ]
        : []),
      {
        icono: silenciado ? 'volumen' : 'silencio',
        texto: silenciado ? 'Volver a avisarme' : 'Silenciar',
        alElegir: () => {
          mostrar(silenciado ? `Ya te avisamos de ${g.nombre}.` : `Silenciaste ${g.nombre}.`, { icono: silenciado ? 'volumen' : 'silencio' });
          void ajustar(hilo, { silenciada: !silenciado });
        },
      },
      ...(!abierto ? [] : g.rol === 'Creador' ? [{ icono: 'cerrar' as const, texto: 'Cerrar el grupo', alElegir: () => setCerrar(g) }] : [{ icono: 'salir' as const, texto: 'Salir del grupo', alElegir: () => setSalir(g) }]),
    ];
  };

  const hacer = async (accion: () => Promise<void>, listo: string, fallo: string, terminar: () => void) => {
    setOcupado(true);
    try {
      await accion();
      mostrar(listo);
      alCambiar?.();
    } catch (e) {
      mostrar(porQue(e, fallo), { icono: 'alerta' });
    }
    setOcupado(false);
    terminar();
  };

  const dialogos = (
    <>
      {cerrar ? (
        <Confirmar
          titulo={`¿Cerrar ${cerrar.nombre}?`}
          texto={`${cerrar.miembros === 1 ? 'La única persona que está deja' : `Los ${cuantosMiembros(cerrar.miembros)} dejan`} de poder escribir. No se puede volver a abrir.`}
          si="Cerrar el grupo"
          peligro
          ocupado={ocupado}
          alNo={() => setCerrar(null)}
          alSi={() =>
            void hacer(
              async () => {
                await repo.cerrarGrupo(cerrar.id);
                bandeja.cerrarGrupo(cerrar.id);
              },
              `Cerraste ${cerrar.nombre}.`,
              'No pudimos cerrar el grupo. Inténtalo de nuevo.',
              () => setCerrar(null),
            )
          }
        />
      ) : null}
      {salir ? (
        <Confirmar
          titulo={`¿Salir de ${salir.nombre}?`}
          texto={!celular || administra(salir) ? 'Dejas de ver sus mensajes y de administrarlo.' : 'Dejas de ver sus mensajes.'}
          si="Salir del grupo"
          peligro
          ocupado={ocupado}
          alNo={() => setSalir(null)}
          alSi={() => void hacer(() => repo.salirDelGrupo(salir.id), `Saliste de ${salir.nombre}.`, 'No pudimos sacarte del grupo. Inténtalo de nuevo.', () => setSalir(null))}
        />
      ) : null}
      {editar ? (
        <DialogoEditar
          grupo={editar}
          alCerrar={() => setEditar(null)}
          alGuardar={() => {
            setEditar(null);
            mostrar('Guardamos los cambios del grupo.');
            alCambiar?.();
          }}
        />
      ) : null}
      {invitar ? <DialogoInvitar grupo={invitar} alCerrar={() => setInvitar(null)} alAvisar={mostrar} /> : null}
      {dibujo}
    </>
  );
  return { filas, dialogos, mostrar, alInvitar: setInvitar, estaCerrado };
}

function DialogoEditar({ grupo, alCerrar, alGuardar }: { grupo: Grupo; alCerrar: () => void; alGuardar: () => void }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const [nombre, setNombre] = useState(grupo.nombre);
  const [descripcion, setDescripcion] = useState(grupo.descripcion);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cerrar = useEstable(alCerrar);
  const guardar = async () => {
    setOcupado(true);
    try {
      await repo.editarGrupo(grupo.id, { nombre: nombre.trim(), descripcion: descripcion.trim() });
      alGuardar();
    } catch (e) {
      setError(porQue(e, 'No pudimos guardar los cambios. Inténtalo de nuevo.'));
      setOcupado(false);
    }
  };
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      titulo="Editar el grupo"
      ancho={520}
      pie={
        <>
          {celular ? null : (
            <Boton variante="secundario" onClick={alCerrar}>
              Cancelar
            </Boton>
          )}
          <Boton cargando={ocupado} deshabilitado={!nombre.trim()} onClick={() => void guardar()}>
            Guardar
          </Boton>
        </>
      }
    >
      <div className="rw-at-campos">
        <Campo etiqueta="Nombre" {...(error ? { error } : { ayuda: `${nombre.length} de 40` })}>
          <Entrada maxLength={40} valor={nombre} alCambiar={setNombre} />
        </Campo>
        <Campo etiqueta="Descripción, si quieres" ayuda={`${descripcion.length} de 200`}>
          <AreaTexto valor={descripcion} alCambiar={setDescripcion} filas={3} maxLength={200} />
        </Campo>
      </div>
    </Dialogo>
  );
}

/** Compartir el enlace, elegir entre quienes te siguen o dejarlo para después. */
export function DialogoInvitar({ grupo, alCerrar, alAvisar }: { grupo: Grupo; alCerrar: () => void; alAvisar: (texto: string, mas?: { icono: 'copiar' | 'alerta' }) => void }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const cerrar = useEstable(alCerrar);
  const [ocupado, setOcupado] = useState(false);
  const compartir = async () => {
    setOcupado(true);
    let enlace: string;
    try {
      enlace = enlaceCompleto(grupo.enlace ?? (await repo.crearEnlaceGrupo(grupo.id, DIAS_ENLACE)).url);
    } catch (e) {
      setOcupado(false);
      alAvisar(porQue(e, 'No pudimos crear el enlace. Inténtalo de nuevo.'), { icono: 'alerta' });
      return;
    }
    setOcupado(false);
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: grupo.nombre, url: enlace });
        alCerrar();
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    const si = await copiar(enlace);
    alAvisar(si ? 'Copiamos el enlace.' : `No pudimos copiar el enlace. Es ${enlace}`, { icono: si ? 'copiar' : 'alerta' });
    if (si) alCerrar();
  };
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      titulo={`Invita a ${grupo.nombre}`}
      className="rw-m-invitar"
      pie={
        <>
          <Boton variante={celular ? 'texto' : 'secundario'} onClick={alCerrar}>
            Después
          </Boton>
          <Boton variante="secundario" href={rutaGrupo(grupo.id, 'seguidores')} comoEnlace={Link} onClick={alCerrar}>
            Elegir entre tus seguidores
          </Boton>
          <Boton icono="compartir" cargando={ocupado} onClick={() => void compartir()}>
            Compartir el enlace
          </Boton>
        </>
      }
    >
      <p>
        Quien abra el enlace pide entrar y acepta las reglas.{celular && !grupo.enlace ? ` Sirve ${DIAS_ENLACE} días.` : ''}
      </p>
      {grupo.enlace || celular ? null : <p className="rw-m-apoyo">El enlace sirve {DIAS_ENLACE} días.</p>}
    </Dialogo>
  );
}

/* --- Quiénes están y quiénes piden entrar ---------------------------------- */

const papel = (m: MiembroGrupo) => (m.soyYo ? (m.rol === 'miembro' ? 'Tú' : 'Tú · administras') : m.rol === 'creador' ? 'Creó el grupo' : m.rol === 'administrador' ? 'Administra' : 'Miembro');

interface GenteGrupo {
  miembros: MiembroGrupo[];
  solicitudes: SolicitudGrupo[];
  hoy: string;
}

/** Miembros con sus opciones y, si administras, las solicitudes. `buscador`: con muchos, el servidor no los da todos. */
function Gente({ grupo, buscador, alCambiar, alAvisar, titulo }: {
  grupo: Grupo;
  buscador?: boolean;
  alCambiar?: (() => void) | undefined;
  alAvisar: OpcionesGrupo['mostrar'];
  titulo: ReactNode;
}) {
  const repo = useRepositorio();
  const celular = useCelular();
  const [q, setQ] = useState('');
  const [sacar, setSacar] = useState<MiembroGrupo | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const manda = administra(grupo) && !grupo.cerrado;
  const carga = useDatos<GenteGrupo>(
    async (r) => {
      const [miembros, solicitudes, sesion] = await Promise.all([r.listarMiembrosGrupo(grupo.id, q), manda ? r.listarSolicitudesGrupo(grupo.id).catch(() => []) : Promise.resolve([]), r.obtenerSesion()]);
      return { miembros, solicitudes, hoy: sesion?.hoy ?? new Date().toISOString().slice(0, 10) };
    },
    [grupo.id, q, manda],
  );
  const { datos: d } = useUltimos(carga);

  const hacer = async (persona: string, accion: () => Promise<void>, listo: string, fallo: string) => {
    setOcupado(persona);
    try {
      await accion();
      alAvisar(listo);
    } catch (e) {
      alAvisar(porQue(e, fallo), { icono: 'alerta' });
    }
    setOcupado(null);
    setSacar(null);
    carga.recargar();
    alCambiar?.();
  };
  /** Las que ya contestaste salen de la lista de una vez, sin esperar a que se vuelva a leer el grupo. */
  const [resueltas, setResueltas] = useState<readonly string[]>([]);
  const piden = d?.solicitudes.filter((s) => !resueltas.includes(s.persona)) ?? [];
  const contestar = async (s: SolicitudGrupo, si: boolean) => {
    await repo.resolverSolicitudGrupo(grupo.id, s.persona, si);
    setResueltas((xs) => [...xs, s.persona]);
  };
  const resolver = (s: SolicitudGrupo, si: boolean) =>
    void hacer(s.persona, () => contestar(s, si), si ? `${s.nombre} ya está en el grupo.` : `No aceptaste a ${s.nombre}.`, 'No pudimos guardar tu respuesta. Inténtalo de nuevo.');

  const opciones = (m: MiembroGrupo): FilaMas[] => [
    ...(manda && grupo.rol === 'Creador' && !m.soyYo
      ? [
          {
            icono: 'autorizacion' as const,
            texto: m.rol === 'administrador' ? 'Quitarle la administración' : celular ? 'Que también administre' : 'Volver administrador',
            alElegir: () =>
              void hacer(
                m.persona,
                () => repo.cambiarRolGrupo(grupo.id, m.persona, m.rol === 'administrador' ? 'miembro' : 'administrador'),
                m.rol === 'administrador' ? `${m.nombre} ya no administra el grupo.` : `${m.nombre} ahora administra el grupo.`,
                'No pudimos cambiar su papel. Inténtalo de nuevo.',
              ),
          },
        ]
      : []),
    ...(manda && m.puedoSacar ? [{ icono: 'eliminar' as const, texto: 'Sacar del grupo', alElegir: () => setSacar(m) }] : []),
  ];

  return (
    <>
      {d && piden.length ? (
        <section className="rw-at-piden" aria-labelledby={`rw-piden-${grupo.id}`}>
          <h2 id={`rw-piden-${grupo.id}`}>Piden entrar</h2>
          <ul className="rw-m-lista">
            {piden.map((s) => (
              <li key={s.persona}>
                <div>
                  <Av alias={s.nombre} foto={s.foto} lado={44} />
                  <span>
                    <b>{s.nombre}</b>
                    <small>Pidió entrar · {celular ? diaCorto(s.instante.slice(0, 10), d.hoy).toLowerCase() : cuandoCorto(s.instante, d.hoy)}</small>
                  </span>
                </div>
                <p>
                  <Boton compacto variante="secundario" deshabilitado={ocupado !== null} aria-label={`No aceptar a ${s.nombre}`} onClick={() => resolver(s, false)}>
                    No aceptar
                  </Boton>
                  <Boton compacto cargando={ocupado === s.persona} deshabilitado={ocupado !== null} aria-label={`Aceptar a ${s.nombre}`} onClick={() => resolver(s, true)}>
                    Aceptar
                  </Boton>
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {titulo}
      {buscador && (q || (d && d.miembros.length > 8) || (d && grupo.miembros > d.miembros.length)) ? (
        <div className="rw-at-busca">
          <Buscador valor={q} alCambiar={setQ} etiqueta="Buscar en el grupo" />
        </div>
      ) : null}
      {!d ? (
        carga.estado === 'error' ? (
          <p className="rw-m-apoyo" role="alert">
            No pudimos cargar a los miembros.{' '}
            <button type="button" className="cl-enlace" onClick={carga.recargar}>
              Reintentar
            </button>
          </p>
        ) : (
          <Cargando etiqueta="Cargando a los miembros">
            <EsqueletoLista filas={4} />
          </Cargando>
        )
      ) : d.miembros.length ? (
        <ul className="rw-m-lista rw-at-gente">
          {d.miembros.map((m) => {
            const filas = opciones(m);
            return (
              <li key={m.persona}>
                <div>
                  <Av alias={m.nombre} foto={m.foto} lado={44} pino={Boolean(m.soyYo)} />
                  <span>
                    <b>{m.nombre}</b>
                    <small>{papel(m)}</small>
                  </span>
                </div>
                {filas.length ? <MenuMas etiqueta={`Opciones de ${m.nombre}`} titulo={m.nombre} variante="normal" filas={filas} /> : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rw-m-apoyo">Nadie del grupo se llama «{q}».</p>
      )}
      {d && !q && grupo.miembros > d.miembros.length ? <p className="rw-m-apoyo">{celular ? `Ves ${d.miembros.length} de ${formatearCantidad(grupo.miembros)}. Busca a quien necesites.` : `Son ${formatearCantidad(grupo.miembros)} en total.`}</p> : null}
      {sacar ? (
        <Confirmar
          titulo={`¿Sacar a ${sacar.nombre}?`}
          texto="Deja de ver el grupo y de recibir sus mensajes. Lo que ya compró en tus rifas no cambia."
          si="Sacar del grupo"
          peligro
          ocupado={ocupado === sacar.persona}
          alNo={() => setSacar(null)}
          alSi={() => void hacer(sacar.persona, () => repo.sacarDelGrupo(grupo.id, sacar.persona), `Sacaste a ${sacar.nombre} del grupo.`, 'No pudimos sacar a esta persona. Inténtalo de nuevo.')}
        />
      ) : null}
    </>
  );
}

function useHilo(idHilo: string, grupo: Grupo | undefined, nombre: string, version: number) {
  return useDatos(
    async (r) => {
      const [mensajes, sesion, grupos] = await Promise.all([r.listarMensajes(idHilo), r.obtenerSesion(), grupo ? Promise.resolve([grupo]) : r.listarGrupos()]);
      return { hoy: sesion?.hoy ?? new Date().toISOString().slice(0, 10), mensajes, grupo: grupo ?? grupos.find((g) => g.id === idHilo || g.nombre === nombre) };
    },
    [idHilo, grupo?.id ?? '', nombre, grupo ? 0 : version],
  );
}

/** `conv` cuando se llega desde la bandeja; `grupo`, desde Grupos. */
export function ChatGrupo({ conv, grupo, alCambiar, lista, volver = '/mensajes' }: { conv?: Conversacion; grupo?: Grupo; alCambiar: () => void; lista: ReactNode; volver?: string }) {
  const reglas = useReglas();
  const celular = useCelular();
  const idHilo = conv?.id ?? grupo?.id ?? '';
  const nombre = grupo?.nombre ?? conv?.titulo ?? '';
  const [version, setVersion] = useState(0);
  const datos = useHilo(idHilo, grupo, nombre, version);
  const { locales, enviar, reintentar, enviarFoto } = useEnvio(idHilo, alCambiar);
  const [texto, setTexto] = useState('');
  const cambio = () => {
    setVersion((v) => v + 1);
    alCambiar();
  };
  const { filas, dialogos, estaCerrado, mostrar } = useOpcionesGrupo(cambio);

  const { datos: d } = useUltimos(datos);
  useMensajesNuevos(datos.recargar);
  const hilo: MensajeHilo[] = d ? juntar(d.mensajes, locales) : locales;
  const ref = useAlFinal(hilo.length + (d ? 1 : 0));
  const g = grupo ?? d?.grupo;
  const miembros = g?.miembros ?? conv?.miembros ?? 0;
  const barra = (
    <BarraHilo
      volver={volver}
      nivel={2}
      inicio={<CajaGrupo grupo={g} lado={44} />}
      titulo={nombre}
      apoyo={cuantosMiembros(miembros)}
      acciones={g ? <MenuMas etiqueta={celular ? 'Más opciones del grupo' : 'Opciones del grupo'} titulo={nombre} filas={filas(g, conv)} /> : null}
    />
  );
  return (
    <>
      <Trio
        panel="centro"
        etiquetaLista="Tus conversaciones"
        lista={lista}
        etiquetaCentro={`Grupo ${nombre}`}
        centro={
          !d && datos.estado === 'cargando' ? (
            <HiloCargando barra={barra} />
          ) : !d ? (
            <>
              {barra}
              <ErrorHilo alReintentar={datos.recargar} />
            </>
          ) : (
            <>
              {barra}
              <div className="rw-m-hilo" ref={ref} tabIndex={0} role="region" aria-label={`Mensajes de ${nombre}`}>
                {g?.solicitudesPendientes && !estaCerrado(g) ? (
                  <Link className="rw-at-aviso rw-hasta-1023" href={rutaGrupo(g.id, 'info')}>
                    {celular ? <Icono nombre="usuarios" tamano={20} /> : null}
                    {g.solicitudesPendientes === 1 ? '1 persona pide entrar' : `${g.solicitudesPendientes} personas piden entrar`}
                    {celular ? <Icono nombre="adelante" tamano={20} /> : null}
                  </Link>
                ) : null}
                <p className="rw-m-nota">{SOLO_CONVERSAR}</p>
                <Chat etiqueta={`Conversación de ${nombre}`} className="rw-m-chat">
                  {hilo.length ? <Burbujas mensajes={hilo} hoy={d.hoy} reintentar={reintentar} conAutor alias="El grupo" /> : <p className="rw-m-sin-mensajes">Aún no hay mensajes. Invita a tu grupo.</p>}
                </Chat>
              </div>
              {g && estaCerrado(g) ? (
                <div className="rw-m-pie">
                  <p className="rw-m-cerrada">Este grupo está cerrado. Lo que se escribió queda para consulta.</p>
                </div>
              ) : (
                <Compositor
                  alias="El grupo"
                  valor={texto}
                  alCambiar={setTexto}
                  alEnviar={() => {
                    enviar(texto);
                    setTexto('');
                  }}
                  adjuntar={<Adjuntar rifa={null} alFoto={enviarFoto} alRifa={() => undefined} alFallar={(m) => mostrar(m, { icono: 'alerta' })} />}
                />
              )}
            </>
          )
        }
        etiquetaLado="Miembros del grupo"
        lado={
          <div className="rw-m-miembros">
            {g ? <Gente key={`${g.id}-${g.solicitudesPendientes ?? 0}`} grupo={{ ...g, cerrado: estaCerrado(g) }} alCambiar={cambio} alAvisar={mostrar} titulo={<h2>Miembros</h2>} /> : null}
            <p className="rw-m-apoyo">{textoMayores(reglas)} Nadie entra sin aceptar. También aquí se ocultan los teléfonos y los enlaces de pago.</p>
          </div>
        }
      />
      {dialogos}
    </>
  );
}

/** Información del grupo: de qué se habla, quiénes están, quiénes piden entrar e invitar. */
export function InfoGrupo({ grupo, alCambiar, opciones }: { grupo: Grupo; alCambiar: () => void; opciones: OpcionesGrupo }) {
  const reglas = useReglas();
  const celular = useCelular();
  const cerrado = opciones.estaCerrado(grupo);
  const desde = grupo.creado ? ` · desde ${formatearFecha(grupo.creado).slice(3)}` : '';
  const nota = <p className="rw-m-apoyo">{textoMayores(reglas)} Nadie entra sin aceptar. También aquí se ocultan los teléfonos y los enlaces de pago.</p>;
  return (
    <>
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Mensajes', href: '/mensajes' }, { texto: 'Grupos', href: '/mensajes/grupos' }, { texto: grupo.nombre }]} />
      </div>
      <div className="rw-m-info">
        <div>
          <div className="rw-m-info__quien">
            <CajaGrupo grupo={grupo} lado={76} />
            <div>
              <h1>{grupo.nombre}</h1>
              <p>
                {cuantosMiembros(grupo.miembros)}
                {desde}
              </p>
            </div>
          </div>
          {grupo.descripcion ? <p className="rw-m-info__texto">{grupo.descripcion}</p> : null}
          {cerrado ? (
            <p className="rw-m-cerrada">Este grupo está cerrado. Ya nadie puede escribir ni entrar.</p>
          ) : administra(grupo) ? (
            <Boton bloque icono="mas" onClick={() => opciones.alInvitar(grupo)}>
              Invitar
            </Boton>
          ) : null}
          {celular ? null : (
            <>
              <Boton bloque variante="secundario" icono="mensajes" href={rutaGrupo(grupo.id)} comoEnlace={Link}>
                Ir a la conversación
              </Boton>
              {nota}
            </>
          )}
        </div>
        <section aria-labelledby="rw-miembros">
          <Gente grupo={{ ...grupo, cerrado }} buscador alCambiar={alCambiar} alAvisar={opciones.mostrar} titulo={<h2 id="rw-miembros">Miembros</h2>} />
        </section>
        {celular ? nota : null}
      </div>
    </>
  );
}

/* --- Elegir a quiénes se invita -------------------------------------------- */

const detalleInvitable = (p: Invitable) =>
  p.estado === 'adentro' ? 'Ya está en el grupo' : p.estado === 'invitado' ? 'Ya la invitaste' : !p.recibe ? 'No recibe invitaciones a grupos' : p.rifas ? `Compró en ${p.rifas === 1 ? '1 de tus rifas' : `${p.rifas} de tus rifas`}` : 'Te sigue';

/** «Invitaste a 3 personas. A 1 no pudimos.» */
export function resumenInvitar({ invitadas, fuera }: ResultadoInvitar): string {
  const no = fuera.length ? ` A ${fuera.length} no pudimos: ya estaba${fuera.length === 1 ? '' : 'n'} o no recibe${fuera.length === 1 ? '' : 'n'} invitaciones.` : '';
  return invitadas ? `Invitaste a ${invitadas === 1 ? '1 persona' : `${invitadas} personas`}.${no}` : `No invitamos a nadie.${no}`;
}

export function ElegirSeguidores({ grupo, seguidores, alInvitar }: { grupo: Grupo; seguidores: number | null; alInvitar: (resumen: string) => void }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const [q, setQ] = useState('');
  const [marcados, setMarcados] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [falla, setFalla] = useState<string | null>(null);
  const carga = useDatos((r) => r.listarInvitables(grupo.id, q), [grupo.id, q]);
  const { datos: gente } = useUltimos(carga);
  const invitar = async () => {
    setOcupado(true);
    setFalla(null);
    try {
      alInvitar(resumenInvitar(await repo.invitarAlGrupo(grupo.id, marcados)));
    } catch (e) {
      setFalla(porQue(e, 'No pudimos enviar las invitaciones. Inténtalo de nuevo.'));
      setOcupado(false);
    }
  };
  const enviar = (
    <Boton deshabilitado={!marcados.length} cargando={ocupado} onClick={() => void invitar()}>
      {marcados.length ? `Invitar a ${marcados.length}` : 'Invitar'}
    </Boton>
  );
  // Sin nadie que te siga no hay qué buscar.
  const sinNadie = celular && Boolean(gente) && !gente?.length && !q;
  return (
    <>
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Grupos', href: '/mensajes/grupos' }, { texto: grupo.nombre, href: rutaGrupo(grupo.id, 'info') }, { texto: 'Invitar' }]} />
      </div>
      <div className="rw-m-elegir">
        {celular ? null : <h1 className="cl-solo-lector">Elige a quiénes invitas a {grupo.nombre}</h1>}
        {sinNadie ? null : <Buscador valor={q} alCambiar={setQ} etiqueta={seguidores === null ? 'Buscar entre tus seguidores' : `Buscar entre ${formatearCantidad(seguidores)} seguidores`} />}
        {!gente && carga.estado === 'error' ? (
          <EstadoCentrado tono="error" nivel={2} {...(celular ? { icono: 'sin-red' as const } : {})} titulo="No pudimos cargar a tus seguidores" texto="Vuelve a intentar." acciones={<Boton onClick={carga.recargar}>Reintentar</Boton>} />
        ) : !gente ? (
          <Cargando etiqueta="Cargando a tus seguidores">
            <EsqueletoLista filas={5} />
          </Cargando>
        ) : gente.length ? (
          <ul className="rw-m-lista rw-m-lista--casillas">
            {gente.map((p) => {
              const puede = p.estado === 'fuera' && p.recibe;
              return (
                <li key={p.persona}>
                  <Av alias={p.nombre} foto={p.foto} lado={44} />
                  <Casilla deshabilitado={!puede} marcada={marcados.includes(p.persona)} alCambiar={(si) => setMarcados((m) => (si ? [...m, p.persona] : m.filter((x) => x !== p.persona)))}>
                    <b>{p.nombre}</b>
                    <small>{detalleInvitable(p)}</small>
                  </Casilla>
                </li>
              );
            })}
          </ul>
        ) : sinNadie ? (
          <EstadoCentrado icono="usuarios" nivel={2} titulo="Aún no te sigue nadie" texto="Cuando alguien te siga, aparece aquí. Mientras tanto, comparte el enlace del grupo." />
        ) : (
          <p className="rw-m-apoyo">{q && celular ? `Nadie que te siga se llama «${q}».` : q ? `Nadie se llama «${q}».` : 'Cuando alguien te siga, aparece aquí.'}</p>
        )}
        {falla ? (
          <p className="rw-m-fallo" role="alert">
            {falla}
          </p>
        ) : null}
        {celular ? <BarraAccion etiqueta="Invitar" accion={enviar} /> : enviar}
      </div>
    </>
  );
}
