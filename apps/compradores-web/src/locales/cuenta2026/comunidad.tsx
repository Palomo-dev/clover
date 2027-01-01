'use client';

/** Gente: «Tu gente» del perfil, «Tu gente en Clover», pedir entrar a un grupo e invitar a alguien. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { ErrorDatos, type GrupoResumen, type Persona, type Rifa } from '@clover/datos-compradores';
import { Buscador, Chip, Icono } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Marco, Migas, Pagina } from '@/locales';
import { Av, AvGrupo, Avisos, avisar, compartir, Confirmar, FotoMini, miembrosDe, Modal } from '../f3/comunes';
import { useCelular, useSesionDePagina } from '../f3/celular';
import { Columnas, Encabezado, EsqueletoLista, EstadoCentrado, EstadoErrorCarga } from '../kit';
import { DibujoGusto } from './gustos';
import { ComunidadCelular, EnlaceGrupoCelular, InvitarAGrupoCelular, TuGenteCelular } from './gente-celular';
import { mensajeError, nombreCorto } from './regalo-piezas';
import { rutaPersona } from './rutas-gente';

export { rutaPersona };

/** Lleva al chat que ya existe con esa persona, o a uno nuevo. */
export function useEscribirle() {
  const repo = useRepositorio();
  const router = useRouter();
  return async (id: string) => {
    const todas = await repo.conversaciones().catch(() => []);
    const c = todas.find((x) => x.contraparteId === id && (x.tipo === 'comprador' || x.tipo === 'rifador') && x.solicitud !== 'recibida');
    router.push(c ? `/mensajes/${c.id}` : `/mensajes/nueva?comprador=${id}`);
  };
}

/** Lo que la persona cambió aquí (a quién sigue), mientras los datos se vuelven a leer. */
function useSeguimiento() {
  const repo = useRepositorio();
  const { refrescar } = useSesion();
  const [cambios, setCambios] = useState<Record<string, boolean>>({});
  const sigue = (p: Persona) => cambios[p.id] ?? p.loSigo ?? false;
  const seguir = async (p: Persona, si: boolean) => {
    const poner = (v: boolean) => setCambios((c) => ({ ...c, [p.id]: v }));
    poner(si);
    try {
      await repo.seguir(p.id, si);
      void refrescar();
      if (si) avisar(p.meSigue ? `Ahora ${p.nombre} y tú son amigos.` : `Sigues a ${nombreCorto(p.nombre)}.`);
    } catch (e) {
      poner(!si);
      avisar(mensajeError(e, 'No pudimos guardar el cambio. Intenta de nuevo.'), 'error');
    }
  };
  return { sigue, seguir };
}

/* --- Tu gente (`/perfil?ver=amigos|siguiendo|seguidores`) --------------------------------------------------------- */

export type VistaGente = 'amigos' | 'rifadores' | 'seguidores';
export const vistaDeGente = (ver: string | null): VistaGente | null =>
  ver === 'amigos' ? 'amigos' : ver === 'siguiendo' ? 'rifadores' : ver === 'seguidores' ? 'seguidores' : null;

function FilaPersona({ p, desde, children }: { p: Persona; desde: string; children?: ReactNode }) {
  const rifador = p.tipo === 'rifador';
  return (
    <li>
      <Link href={rutaPersona(p, desde)}>
        <Av nombre={p.nombre} tam={52} rifador={rifador} verificado={Boolean(p.verificado)} {...(p.foto ? { imagen: p.foto } : {})} />
        <span className="cw-p-fila__texto">
          <b>{nombreCorto(p.nombre)}</b>
          {p.ciudad && <small>{p.ciudad}</small>}
        </span>
      </Link>
      {children}
    </li>
  );
}

export function TuGente({ vista }: { vista: VistaGente }) {
  const { comprador, cargando } = useSesion();
  const [grupo, setGrupo] = useState<VistaGente>(vista);
  const celular = useCelular();
  const c = useConsulta(
    async (r) => {
      const [amigos, seguidos, seguidores] = await Promise.all([r.amigos(), r.seguidos(), r.seguidores()]);
      return { amigos, seguidos, seguidores };
    },
    [comprador?.id],
    // Hasta saber quién es: si no, la lista se pide dos veces y se borra un instante.
    { activa: !cargando },
  );
  const { sigue, seguir } = useSeguimiento();
  const escribirle = useEscribirle();
  const [dejar, setDejar] = useState<Persona | null>(null);

  if (!celular && c.estado === 'cargando') return <EsqueletoLista filas={4} />;
  if (!celular && c.estado === 'error') return <EstadoErrorCarga titulo="No cargó tu gente" alReintentar={c.recargar} />;
  const { amigos, seguidos, seguidores } = c.estado === 'listo' ? c.datos : { amigos: [], seguidos: [], seguidores: [] };
  const rifadores = seguidos.filter((p) => p.tipo === 'rifador');
  const deAmigos = new Set(amigos.map((p) => p.id));
  const meSiguen = seguidores.filter((p) => !deAmigos.has(p.id));
  const idsMeSiguen = new Set(meSiguen.map((p) => p.id));
  // A quien sigues y no te sigue: no es amigo, pero tampoco se pierde de vista.
  const soloYo = seguidos.filter((p) => p.tipo === 'comprador' && !deAmigos.has(p.id) && !idsMeSiguen.has(p.id));

  const botonSeguir = (p: Persona, texto: string) => {
    const si = sigue(p);
    return (
      <button
        type="button"
        className={`cl-btn cl-btn--compacto${si ? ' cl-btn--secundario' : ''}`}
        aria-label={si ? `Dejar de seguir a ${p.nombre}` : `${texto} a ${p.nombre}`}
        onClick={() => (si ? setDejar(p) : void seguir(p, true))}
      >
        {si ? 'Siguiendo' : texto}
      </button>
    );
  };
  const botonEscribir = (p: Persona) => (
    <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" aria-label={`Escribirle a ${p.nombre}`} onClick={() => void escribirle(p.id)}>
      Escribirle
    </button>
  );
  const chips: [VistaGente, string, number][] = [
    ['amigos', 'Amigos', amigos.filter((p) => sigue({ ...p, loSigo: p.loSigo ?? true })).length],
    ['rifadores', 'Rifadores', rifadores.filter((p) => sigue({ ...p, loSigo: true })).length],
    ['seguidores', 'Seguidores', seguidores.length],
  ];

  const preguntaDejar = (
    <Confirmar
      abierto={dejar !== null}
      alCerrar={() => setDejar(null)}
      titulo={`¿Dejar de seguir a ${dejar?.nombre ?? ''}?`}
      texto={dejar?.tipo === 'rifador' ? 'Sus videos ya no aparecerán primero en Descubrir.' : 'Si te escribe, le llega como solicitud. No le avisamos.'}
      confirmar={{
        texto: 'Dejar de seguir',
        alElegir: () => {
          if (dejar) void seguir(dejar, false);
          setDejar(null);
        },
      }}
    />
  );

  if (celular)
    return (
      <TuGenteCelular
        vista={grupo}
        alCambiar={setGrupo}
        alias={comprador?.alias ?? ''}
        datos={
          c.estado === 'cargando'
            ? null
            : c.estado === 'error'
              ? 'error'
              : { amigos, meSiguen, soloYo, rifadores, seguidores, esAmigo: (p) => p.esAmigo || deAmigos.has(p.id), cuentas: { amigos: chips[0]?.[2] ?? 0, rifadores: chips[1]?.[2] ?? 0, seguidores: chips[2]?.[2] ?? 0 } }
        }
        alReintentar={c.recargar}
        botonSeguir={botonSeguir}
        botonEscribir={botonEscribir}
        capas={preguntaDejar}
      />
    );

  return (
    <>
      <div className="cw-gente__arriba">
        <div className="cl-chips cw-p-chips" role="group" aria-label="A quién ver">
          {chips.map(([id, texto, n]) => (
            <Chip key={id} seleccionado={grupo === id} alPresionar={() => setGrupo(id)}>
              {texto} · {n}
            </Chip>
          ))}
        </div>
        <Link className="cl-btn cl-btn--secundario cw-gente__buscar" href="/comunidad">
          <Icono nombre="buscar" tamano={20} />
          Buscar personas
        </Link>
      </div>

      {grupo === 'amigos' && (
        <>
          {amigos.length > 0 ? (
            <ul className="cw-p-seguidos">
              {amigos.map((p) => (
                <FilaPersona key={p.id} p={p} desde="perfil">
                  {botonEscribir(p)}
                </FilaPersona>
              ))}
            </ul>
          ) : (
            <EstadoCentrado nivel={2} icono="usuarios" titulo="Todavía no tienes amigos aquí" texto="Sigue a alguien. Si también te sigue, quedan como amigos." acciones={<Link className="cl-btn" href="/comunidad">Buscar personas</Link>} />
          )}
          <p className="cw-m-letra cw-p-aire">Son amigos cuando los dos se siguen. Se escriben directo y se invitan a grupos.</p>
          {meSiguen.length > 0 && (
            <section className="cw-gente__mas" aria-labelledby="gente-siguen">
              <h2 id="gente-siguen">Te siguen</h2>
              <ul className="cw-p-seguidos">
                {meSiguen.map((p) => (
                  <FilaPersona key={p.id} p={p} desde="perfil">
                    {botonSeguir(p, 'Seguir también')}
                  </FilaPersona>
                ))}
              </ul>
            </section>
          )}
          {soloYo.length > 0 && (
            <section className="cw-gente__mas" aria-labelledby="gente-sigues">
              <h2 id="gente-sigues">Sigues a</h2>
              <ul className="cw-p-seguidos">
                {soloYo.map((p) => (
                  <FilaPersona key={p.id} p={p} desde="perfil">
                    {botonSeguir({ ...p, loSigo: true }, 'Seguir')}
                  </FilaPersona>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {grupo === 'rifadores' &&
        (rifadores.length > 0 ? (
          <>
            <ul className="cw-p-seguidos">
              {rifadores.map((p) => (
                <FilaPersona key={p.id} p={p} desde="perfil">
                  {botonSeguir({ ...p, loSigo: true }, 'Seguir')}
                </FilaPersona>
              ))}
            </ul>
            <p className="cw-m-letra cw-p-aire">Sus videos nuevos aparecen primero en Descubrir.</p>
          </>
        ) : (
          <EstadoCentrado nivel={2} icono="seguir" titulo="No sigues a ningún rifador" texto="Sigue a uno desde su perfil y ves primero sus rifas." acciones={<Link className="cl-btn" href="/rifas">Ver rifas</Link>} />
        ))}

      {grupo === 'seguidores' &&
        (seguidores.length > 0 ? (
          <ul className="cw-p-seguidos">
            {seguidores.map((p) => (
              <FilaPersona key={p.id} p={p} desde="perfil">
                {p.esAmigo || deAmigos.has(p.id) ? botonEscribir(p) : botonSeguir(p, 'Seguir también')}
              </FilaPersona>
            ))}
          </ul>
        ) : (
          <EstadoCentrado nivel={2} icono="usuarios" titulo="Todavía nadie te sigue" texto="Comparte tu perfil con quien quieras tener cerca." acciones={<BotonCompartirPerfil />} />
        ))}

      {preguntaDejar}
    </>
  );
}

function BotonCompartirPerfil({ clase = 'cl-btn' }: { clase?: string }) {
  const { comprador } = useSesion();
  if (!comprador) return null;
  return (
    <button type="button" className={clase} onClick={() => void compartir(`/compradores/${encodeURIComponent(comprador.alias)}`, comprador.alias)}>
      <Icono nombre="compartir" tamano={20} />
      Compartir mi perfil
    </button>
  );
}

/* --- Tu gente en Clover (`/comunidad`) ---------------------------------------------------------------------------- */

/** Persona con la rifa que tienen en común: tarjeta en computador y tableta, fila en celular. */
function TarjetaPersona({ p, rifa, sigue, alSeguir }: { p: Persona; rifa: Rifa | null; sigue: boolean; alSeguir: (si: boolean) => void }) {
  return (
    <li className="cw-persona26">
      <Link href={rutaPersona(p, 'comunidad')}>
        <Av nombre={p.nombre} tam={76} rifador={p.tipo === 'rifador'} verificado={Boolean(p.verificado)} {...(p.foto ? { imagen: p.foto } : {})} />
        <b>{nombreCorto(p.nombre)}</b>
      </Link>
      <span className="cw-persona26__motivo">
        {rifa && <FotoMini rifa={rifa} />}
        <span>{p.rifaEnComun?.nombre ?? p.motivo ?? p.ciudad ?? ''}</span>
      </span>
      <button type="button" className={`cl-btn cl-btn--compacto${sigue ? ' cl-btn--secundario' : ''}`} aria-label={sigue ? `Dejar de seguir a ${p.nombre}` : `Seguir a ${p.nombre}`} onClick={() => alSeguir(!sigue)}>
        {sigue ? (p.meSigue ? 'Amigos' : 'Siguiendo') : 'Seguir'}
      </button>
    </li>
  );
}

/** Pide entrar, acepta la invitación o retira la solicitud. */
export function useEntrarAGrupo() {
  const repo = useRepositorio();
  const [estados, setEstados] = useState<Record<string, GrupoResumen['estado']>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const estadoDe = (g: GrupoResumen) => estados[g.id] ?? g.estado;
  const hacer = async (g: GrupoResumen, tarea: () => Promise<GrupoResumen['estado']>, siNo: string) => {
    setOcupado(g.id);
    try {
      const estado = await tarea();
      setEstados((x) => ({ ...x, [g.id]: estado }));
      return estado;
    } catch (e) {
      avisar(mensajeError(e, siNo), 'error');
      return null;
    } finally {
      setOcupado(null);
    }
  };
  const entrar = async (g: GrupoResumen, enlace?: string) => {
    const estado = await hacer(
      g,
      async () => {
        const r = await repo.unirseAGrupo(g.id, enlace);
        return r.estado ?? (g.estado === 'invitado' ? 'miembro' : 'solicitado');
      },
      'No pudimos enviar tu solicitud. Intenta de nuevo.',
    );
    if (estado === 'solicitado') avisar(`Listo. Quien administra ${g.nombre} decide si entras.`);
    return estado;
  };
  const retirar = (g: GrupoResumen) =>
    hacer(
      g,
      async () => {
        await repo.retirarseDeGrupo(g.id);
        return 'fuera' as const;
      },
      'No pudimos retirar tu solicitud. Intenta de nuevo.',
    );
  return { estadoDe, ocupado, entrar, retirar };
}

function TarjetaGrupo({ g, entradas }: { g: GrupoResumen; entradas: ReturnType<typeof useEntrarAGrupo> }) {
  const router = useRouter();
  const estado = entradas.estadoDe(g);
  const ocupado = entradas.ocupado === g.id;
  return (
    <li className="cw-grupo26">
      <span className="cw-grupo26__dibujo" aria-hidden="true">
        <Icono nombre="usuarios" tamano={20} />
        {g.categoria && <DibujoGusto nombre={g.categoria} tamano={32} />}
      </span>
      <span className="cw-p-fila__texto">
        <b>{g.nombre}</b>
        <small>{g.invitadoPor ? `Te invitó ${g.invitadoPor}` : miembrosDe(g.cantidadMiembros)}</small>
      </span>
      {estado === 'miembro' ? (
        <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href={`/mensajes/${g.id}`}>
          Ir al grupo
        </Link>
      ) : estado === 'solicitado' ? (
        <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" disabled={ocupado} aria-label={`Retirar la solicitud para entrar a ${g.nombre}`} onClick={() => void entradas.retirar(g)}>
          Retirar solicitud
        </button>
      ) : estado === 'invitado' ? (
        <>
          <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" disabled={ocupado} aria-label={`No entrar a ${g.nombre}`} onClick={() => void entradas.retirar(g)}>
            No, gracias
          </button>
          <button type="button" className="cl-btn cl-btn--compacto" disabled={ocupado} aria-label={`Entrar a ${g.nombre}`} onClick={() => void entradas.entrar(g).then((r) => r === 'miembro' && router.push(`/mensajes/${g.id}`))}>
            Entrar
          </button>
        </>
      ) : (
        <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" disabled={ocupado} aria-label={`Pedir entrar a ${g.nombre}`} onClick={() => void entradas.entrar(g)}>
          Pedir entrar
        </button>
      )}
    </li>
  );
}

const MINIMO = 3;

export function PaginaComunidad() {
  const { comprador, cargando, celular, invitar } = useSesionDePagina('/comunidad');
  const [texto, setTexto] = useState('');
  const [buscado, setBuscado] = useState('');
  const q = texto.trim();
  useEffect(() => {
    const espera = window.setTimeout(() => setBuscado(q), 300);
    return () => window.clearTimeout(espera);
  }, [q]);
  const buscando = q.length >= MINIMO;

  const c = useConsulta(
    async (r) => {
      if (!comprador) return null;
      const [comunidad, invitaciones] = await Promise.all([r.comunidad(), r.invitacionesGrupos().catch(() => [])]);
      const ids = [...new Set(comunidad.personas.flatMap((p) => (p.rifaEnComun ? [p.rifaEnComun.id] : [])))];
      const fichas = await Promise.all(ids.map((id) => r.rifa(id).catch(() => null)));
      const rifas = Object.fromEntries(fichas.flatMap((f, i) => (f ? [[ids[i] as string, f.rifa]] : []))) as Record<string, Rifa>;
      return { comunidad, invitaciones, rifas };
    },
    [comprador?.id],
    { activa: !cargando },
  );
  const b = useConsulta(async (r) => (comprador && buscado.length >= MINIMO ? r.buscarEnComunidad(buscado) : null), [comprador?.id, buscado]);
  const { sigue, seguir } = useSeguimiento();
  const entradas = useEntrarAGrupo();

  if (celular)
    return <ComunidadCelular invitar={invitar} alias={comprador?.alias} texto={texto} setTexto={setTexto} minimo={MINIMO} buscado={buscado} inicio={c} busqueda={b} sigue={sigue} seguir={seguir} entradas={entradas} />;

  const personas = (lista: Persona[], rifas: Record<string, Rifa> = {}) => (
    <ul className="cw-personas26">
      {lista.map((p) => (
        <TarjetaPersona key={p.id} p={p} rifa={(p.rifaEnComun && rifas[p.rifaEnComun.id]) ?? null} sigue={sigue(p)} alSeguir={(si) => void seguir(p, si)} />
      ))}
    </ul>
  );
  const grupos = (lista: GrupoResumen[]) => (
    <ul className="cw-grupos26">
      {lista.map((g) => (
        <TarjetaGrupo key={g.id} g={g} entradas={entradas} />
      ))}
    </ul>
  );

  const resultados = () => {
    if (b.estado === 'error') return <EstadoErrorCarga titulo="No pudimos buscar" alReintentar={b.recargar} />;
    if (b.estado === 'cargando' || !b.datos || buscado !== q) return <EsqueletoLista filas={3} />;
    const { personas: gente, grupos: suyos } = b.datos;
    if (gente.length + suyos.length === 0) return <EstadoCentrado nivel={2} icono="buscar" titulo={`Nada con «${buscado}»`} texto="Revisa cómo se escribe el alias. Quien se oculta no sale aquí." />;
    return (
      <>
        <p className="cl-oculto" role="status">
          {`${gente.length} ${gente.length === 1 ? 'persona' : 'personas'} y ${suyos.length} ${suyos.length === 1 ? 'grupo' : 'grupos'}`}
        </p>
        {gente.length > 0 && (
          <section>
            <h2>Personas</h2>
            {personas(gente)}
          </section>
        )}
        {suyos.length > 0 && (
          <section>
            <h2>Grupos</h2>
            {grupos(suyos)}
          </section>
        )}
      </>
    );
  };

  const inicio = () => {
    if (c.estado === 'error') return <EstadoErrorCarga titulo="No cargó tu gente" alReintentar={c.recargar} />;
    if (c.estado === 'cargando' || !c.datos) return <EsqueletoLista filas={5} />;
    const { comunidad, invitaciones, rifas } = c.datos;
    const invitado = new Set(invitaciones.map((g) => g.id));
    const publicos = comunidad.grupos.filter((g) => !invitado.has(g.id));
    return (
      <>
        {invitaciones.length > 0 && (
          <section>
            <h2>Te invitaron</h2>
            {grupos(invitaciones)}
          </section>
        )}
        <section className="cw-comunidad__van">
          <h2>Van por tus mismas rifas</h2>
          {comunidad.personas.length > 0 ? personas(comunidad.personas, rifas) : <p className="cw-tarjeta">{comunidad.personasVacio ?? 'Todavía nadie que vaya por tus rifas quiso mostrarlas.'}</p>}
          <p className="cw-comunidad__nota">{comunidad.nota ?? 'Solo sale quien elige mostrar sus rifas.'}</p>
        </section>
        <section>
          <h2>Grupos de lo que te gusta</h2>
          {publicos.length > 0 ? (
            grupos(publicos)
          ) : (
            <p className="cw-tarjeta">
              {comunidad.gruposVacio ?? 'Todavía no hay grupos de lo que te gusta.'}{' '}
              <Link className="cl-enlace" href="/mensajes/nuevo-grupo">
                Crear un grupo
              </Link>
            </p>
          )}
        </section>
      </>
    );
  };

  return (
    <Marco
      activa="perfil"
      pie
      celular={{
        atras: '/perfil',
        ...(comprador
          ? {
              acciones: (
                <button type="button" className="cl-btn-icono" aria-label="Compartir mi perfil" onClick={() => void compartir(`/compradores/${encodeURIComponent(comprador.alias)}`, comprador.alias)}>
                  <Icono nombre="compartir" tamano={20} />
                </button>
              ),
            }
          : {}),
      }}
    >
      <Pagina className="cw-llena cw-comunidad">
        <Migas pasos={[{ texto: 'Perfil', href: '/perfil' }, { texto: 'Tu gente en Clover' }]} />
        <Encabezado titulo="Tu gente en Clover" acciones={<Buscador className="cw-comunidad__buscar" valor={texto} alCambiar={setTexto} etiqueta="Busca un alias o un grupo" />} />
        <Columnas
          ancho={320}
          lateral={
            <div className="cw-trae cl-bloque cl-bloque--pino">
              <h2>Trae a alguien</h2>
              <p>Comparte tu perfil y síganse. Solo mayores de 18.</p>
              <BotonCompartirPerfil clase="cl-btn cl-btn--compra cl-btn--bloque" />
            </div>
          }
        >
          <div className="cw-comunidad__cuerpo">
            {q.length > 0 && !buscando ? <p className="cw-tarjeta">Escribe al menos {MINIMO} letras.</p> : buscando ? resultados() : inicio()}
          </div>
        </Columnas>
      </Pagina>
      <Avisos />
    </Marco>
  );
}

/* --- Enlace de un grupo (`/g/[codigo]`) --------------------------------------------------------------------------- */

export function PaginaEnlaceGrupo({ codigo }: { codigo: string }) {
  const router = useRouter();
  const { comprador, cargando } = useSesion();
  const c = useConsulta((r) => r.grupoPorEnlace(codigo), [codigo, comprador?.id], { activa: !cargando });
  const entradas = useEntrarAGrupo();
  const volver = `/ingresar?volver=${encodeURIComponent(`/g/${encodeURIComponent(codigo)}`)}`;
  const celular = useCelular();
  if (celular) return <EnlaceGrupoCelular codigo={codigo} c={c} cargando={cargando} conSesion={Boolean(comprador)} entradas={entradas} />;

  const cuerpo = () => {
    if (c.estado === 'cargando' || cargando) return <EsqueletoLista filas={2} />;
    if (c.estado === 'error') {
      const e = c.error;
      if (e instanceof ErrorDatos && e.codigo === 'no_encontrado')
        return <EstadoCentrado icono="enlace" titulo="Este enlace ya no sirve" texto="El grupo se cerró o quien administra cambió el enlace. Pide uno nuevo." acciones={<Link className="cl-btn" href="/comunidad">Ver otros grupos</Link>} />;
      if (!comprador && e instanceof ErrorDatos && e.codigo === 'sin_sesion') return <EstadoCentrado icono="usuarios" titulo="Te invitaron a un grupo" texto="Ingresa para ver el grupo y pedir entrar." acciones={<Link className="cl-btn" href={volver}>Ingresar</Link>} />;
      return <EstadoErrorCarga titulo="No cargó el grupo" alReintentar={c.recargar} />;
    }
    const g = c.datos;
    const estado = entradas.estadoDe(g);
    const ocupado = entradas.ocupado === g.id;
    return (
      <div className="cw-enlace26">
        <AvGrupo foto={g.foto} nombre={g.nombre} tam={96} />
        <h1>{g.nombre}</h1>
        <p className="cw-enlace26__cuantos">{[miembrosDe(g.cantidadMiembros), g.categoria].filter(Boolean).join(' · ')}</p>
        {g.descripcion && <p>{g.descripcion}</p>}
        <p className="cw-nota26">
          <Icono nombre="info" tamano={20} />
          <span>{g.reglas ?? 'Nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.'}</span>
        </p>
        <div className="cw-pie26">
          {!comprador ? (
            <Link className="cl-btn" href={volver}>
              Ingresar para pedir entrar
            </Link>
          ) : estado === 'miembro' ? (
            <Link className="cl-btn" href={`/mensajes/${g.id}`}>
              Ir al grupo
            </Link>
          ) : estado === 'solicitado' ? (
            <>
              <p className="cw-enlace26__espera" role="status">
                <Icono nombre="reloj" tamano={20} />
                Ya pediste entrar. Quien administra el grupo decide.
              </p>
              <button type="button" className="cl-btn cl-btn--secundario" disabled={ocupado} onClick={() => void entradas.retirar(g)}>
                Retirar solicitud
              </button>
            </>
          ) : (
            <button
              type="button"
              className="cl-btn"
              disabled={ocupado}
              onClick={() => void entradas.entrar(g, codigo).then((r) => r === 'miembro' && router.push(`/mensajes/${g.id}`))}
            >
              {ocupado ? 'Enviando…' : estado === 'invitado' ? 'Entrar al grupo' : 'Pedir entrar'}
            </button>
          )}
          {comprador && estado !== 'miembro' && estado !== 'solicitado' && (
            <Link className="cl-btn cl-btn--texto" href="/mensajes">
              Ahora no
            </Link>
          )}
        </div>
        {comprador && estado === 'fuera' && <p className="cw-regalo__aparte">Quien administra el grupo ve tu alias y decide si entras.</p>}
      </div>
    );
  };

  return (
    <Marco activa="mensajes" pie celular={{ titulo: 'Grupo', atras: '/mensajes' }}>
      <Pagina>{cuerpo()}</Pagina>
      <Avisos />
    </Marco>
  );
}

/* --- Invitar a alguien a uno de tus grupos (desde su perfil) ------------------------------------------------------ */

export function DialogoInvitarAGrupo({ abierto, alCerrar, persona, yaEsta }: { abierto: boolean; alCerrar: () => void; persona: { id: string; alias: string }; yaEsta: string[] }) {
  const repo = useRepositorio();
  const c = useConsulta(async (r) => (abierto ? (await r.conversaciones()).filter((x) => x.tipo === 'grupo') : []), [abierto]);
  const [elegido, setElegido] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const invitar = async () => {
    if (!elegido) return;
    setOcupado(true);
    setFallo(null);
    try {
      await repo.invitarAGrupo(elegido, [persona.id]);
      alCerrar();
      avisar(`Le llega una invitación a ${persona.alias}. Entra solo si la acepta.`);
    } catch (e) {
      setFallo(mensajeError(e, 'No pudimos invitar. Intenta de nuevo.'));
    } finally {
      setOcupado(false);
    }
  };
  const lista = c.datos ?? [];
  const puede = lista.some((g) => !yaEsta.includes(g.id));
  const celular = useCelular();
  if (celular) {
    return <InvitarAGrupoCelular abierto={abierto} alCerrar={alCerrar} alias={persona.alias} grupos={c} yaEsta={yaEsta} elegido={elegido} alElegir={setElegido} ocupado={ocupado} fallo={fallo} alInvitar={() => void invitar()} />;
  }
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={`Invitar a ${persona.alias}`}
      pie={
        puede ? (
          <button type="button" className="cl-btn cl-btn--bloque" disabled={!elegido || ocupado} onClick={() => void invitar()}>
            {ocupado ? 'Invitando…' : 'Invitar'}
          </button>
        ) : (
          <Link className="cl-btn cl-btn--bloque" href="/mensajes/nuevo-grupo">
            Crear un grupo
          </Link>
        )
      }
    >
      {c.estado === 'cargando' && <EsqueletoLista filas={2} />}
      {c.estado === 'error' && (
        <p role="alert">
          No cargaron tus grupos.{' '}
          <button type="button" className="cl-enlace" onClick={c.recargar}>
            Reintentar
          </button>
        </p>
      )}
      {c.estado === 'listo' && lista.length === 0 && <p>Todavía no estás en ningún grupo.</p>}
      <div role="radiogroup" aria-label="Tus grupos">
        {lista.map((g) => {
          const esta = yaEsta.includes(g.id);
          return (
            <label key={g.id} className="cw-pop__fila">
              <AvGrupo foto={g.foto} nombre={g.nombre} tam={40} apagado={esta} />
              <span className="cw-pop__texto">
                <b>{g.nombre}</b>
                <small>{esta ? 'Ya está en este grupo' : g.miembros ? miembrosDe(g.miembros) : 'Tu grupo'}</small>
              </span>
              <input type="radio" name="grupo" className="cw-radio" disabled={esta} checked={elegido === g.id} onChange={() => setElegido(g.id)} />
            </label>
          );
        })}
      </div>
      {fallo && (
        <p className="cw-fallo26" role="alert">
          <Icono nombre="alerta" tamano={20} />
          {fallo}
        </p>
      )}
    </Modal>
  );
}
