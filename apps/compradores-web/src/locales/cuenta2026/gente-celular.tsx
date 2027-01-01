'use client';

/** Tu gente, la comunidad y el enlace de un grupo en celular, igual que la app. Los datos y las acciones llegan de `comunidad.tsx`. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { ErrorDatos, type Conversacion, type GrupoResumen, type Persona } from '@clover/datos-compradores';
import { Buscador, Chip, Icono, useIdioma } from '@clover/ui-web';
import type { EstadoConsulta } from '@/datos/consulta';
import { Marco, Pagina } from '@/locales';
import { Avatar, AvatarGrupo, Aparte, Centrado, Circulo, EnlaceCorto, Esperando, Fila, FilaConBoton, Grupo, InvitaAIngresar, NoCargo, NotaIcono, PieFijo, Seccion } from '../f3/celular';
import { Avisos, compartir, miembrosDe, Modal } from '../f3/comunes';
import type { useEntrarAGrupo, VistaGente } from './comunidad';
import { rutaPersona } from './rutas-gente';
import { nombreCorto } from './regalo-piezas';

/** Deja a la vista la opción elegida de una fila que se desliza. */
function useElegidaALaVista(clave: string) {
  const fila = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const caja = fila.current;
    const elegida = caja?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (caja && elegida) caja.scrollLeft = elegida.offsetLeft - caja.offsetLeft - (caja.clientWidth - elegida.offsetWidth) / 2;
  }, [clave]);
  return fila;
}

type Entradas = ReturnType<typeof useEntrarAGrupo>;
type Consulta<T> = EstadoConsulta<T> & { recargar: () => void };

function CompartirMiPerfil({ alias, circulo }: { alias: string; circulo?: boolean }) {
  const { t } = useIdioma();
  const tocar = () => void compartir(`/compradores/${encodeURIComponent(alias)}`, alias);
  if (circulo) return <Circulo icono="compartir" etiqueta="Compartir mi perfil" alTocar={tocar} />;
  return (
    <button type="button" className="cl-btn cs-bloque" onClick={tocar}>
      <Icono nombre="compartir" tamano={20} />
      {t('Compartir mi perfil')}
    </button>
  );
}

function FilaPersona({ p, desde, detalle, boton }: { p: Persona; desde: string; detalle?: string | undefined; boton: ReactNode }) {
  const rifador = p.tipo === 'rifador';
  return (
    <FilaConBoton
      avatar={<Avatar nombre={p.nombre} tam={48} rifador={rifador} verificado={rifador && Boolean(p.verificado)} foto={p.foto ?? null} />}
      nombre={nombreCorto(p.nombre)}
      detalle={detalle ?? p.ciudad}
      href={rutaPersona(p, desde)}
      boton={boton}
    />
  );
}

function FilaGrupo({ g, entradas }: { g: GrupoResumen; entradas: Entradas }) {
  const { t } = useIdioma();
  const router = useRouter();
  const estado = entradas.estadoDe(g);
  const ocupado = entradas.ocupado === g.id;
  const entrar = () => void entradas.entrar(g).then((r) => r === 'miembro' && router.push(`/mensajes/${g.id}`));
  const boton =
    estado === 'miembro' ? (
      <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href={`/mensajes/${g.id}`}>
        {t('Ir al grupo')}
      </Link>
    ) : estado === 'solicitado' ? (
      <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" disabled={ocupado} aria-label={`Retirar la solicitud para entrar a ${g.nombre}`} onClick={() => void entradas.retirar(g)}>
        {t('Retirar solicitud')}
      </button>
    ) : estado === 'invitado' ? (
      <>
        <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" disabled={ocupado} aria-label={`No entrar a ${g.nombre}`} onClick={() => void entradas.retirar(g)}>
          {t('No, gracias')}
        </button>
        <button type="button" className="cl-btn cl-btn--compacto" disabled={ocupado} aria-label={`Entrar a ${g.nombre}`} onClick={entrar}>
          {t('Entrar')}
        </button>
      </>
    ) : (
      <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" disabled={ocupado} aria-label={`Pedir entrar a ${g.nombre}`} onClick={entrar}>
        {t('Pedir entrar')}
      </button>
    );
  return (
    <FilaConBoton
      avatar={<AvatarGrupo nombre={g.nombre} categoria={g.categoria} foto={g.foto} tam={48} />}
      nombre={g.nombre}
      detalle={g.invitadoPor ? `Te invitó ${g.invitadoPor}` : miembrosDe(g.cantidadMiembros)}
      boton={boton}
      abajo={estado === 'invitado' || estado === 'solicitado'}
    />
  );
}

/* --- Tu gente ---------------------------------------------------------------- */

const TITULO: Record<VistaGente, string> = { amigos: 'Amigos', rifadores: 'Rifadores', seguidores: 'Seguidores' };

export interface DatosTuGente {
  amigos: Persona[];
  meSiguen: Persona[];
  soloYo: Persona[];
  rifadores: Persona[];
  seguidores: Persona[];
  esAmigo: (p: Persona) => boolean;
  cuentas: Record<VistaGente, number>;
}

export function TuGenteCelular({
  vista,
  alCambiar,
  alias,
  datos,
  alReintentar,
  botonSeguir,
  botonEscribir,
  capas,
}: {
  vista: VistaGente;
  alCambiar: (v: VistaGente) => void;
  alias: string;
  /** `null` mientras carga; `error` si no llegó. */
  datos: DatosTuGente | null | 'error';
  alReintentar: () => void;
  botonSeguir: (p: Persona, texto: string) => ReactNode;
  botonEscribir: (p: Persona) => ReactNode;
  capas?: ReactNode;
}) {
  const { t } = useIdioma();
  const fila = useElegidaALaVista(`${vista}:${datos === null}`);
  const lista = (gente: Persona[], boton: (p: Persona) => ReactNode) => (
    <Grupo>
      {gente.map((p) => (
        <FilaPersona key={p.id} p={p} desde="perfil" boton={boton(p)} />
      ))}
    </Grupo>
  );
  const cuerpo = () => {
    if (datos === null) return <Esperando etiqueta="Cargando tu gente" altos={[44, 144, 144]} />;
    if (datos === 'error') return <NoCargo titulo="No cargó tu gente" alReintentar={alReintentar} />;
    return (
      <>
        <div ref={fila} className="cs-chips" role="group" aria-label={t('A quién ver')}>
          {(Object.keys(TITULO) as VistaGente[]).map((v) => (
            <Chip key={v} seleccionado={vista === v} alPresionar={() => alCambiar(v)}>
              {t(TITULO[v])} · {datos.cuentas[v]}
            </Chip>
          ))}
        </div>
        {vista === 'amigos' && (
          <>
            {datos.amigos.length > 0 ? (
              <div className="cs-pila cs-pila--12">
                {lista(datos.amigos, botonEscribir)}
                <Aparte>Son amigos cuando los dos se siguen. Se escriben directo y se invitan a grupos.</Aparte>
              </div>
            ) : (
              <Centrado
                icono="usuarios"
                titulo="Todavía no tienes amigos aquí"
                texto="Sigue a alguien. Si también te sigue, quedan como amigos."
                acciones={
                  <Link className="cl-btn" href="/comunidad">
                    {t('Buscar personas')}
                  </Link>
                }
              />
            )}
            {datos.meSiguen.length > 0 && <Seccion titulo="Te siguen">{lista(datos.meSiguen, (p) => botonSeguir(p, 'Seguir también'))}</Seccion>}
            {datos.soloYo.length > 0 && <Seccion titulo="Sigues a">{lista(datos.soloYo, (p) => botonSeguir({ ...p, loSigo: true }, 'Seguir'))}</Seccion>}
          </>
        )}
        {vista === 'rifadores' &&
          (datos.rifadores.length > 0 ? (
            <div className="cs-pila cs-pila--12">
              {lista(datos.rifadores, (p) => botonSeguir({ ...p, loSigo: true }, 'Seguir'))}
              <Aparte>Sus videos nuevos aparecen primero en Descubrir.</Aparte>
            </div>
          ) : (
            <Centrado
              icono="seguir"
              titulo="No sigues a ningún rifador"
              texto="Sigue a uno desde su perfil y ves primero sus rifas."
              acciones={
                <Link className="cl-btn" href="/rifas">
                  {t('Ver rifas')}
                </Link>
              }
            />
          ))}
        {vista === 'seguidores' &&
          (datos.seguidores.length > 0 ? (
            lista(datos.seguidores, (p) => (datos.esAmigo(p) ? botonEscribir(p) : botonSeguir(p, 'Seguir también')))
          ) : (
            <Centrado icono="usuarios" titulo="Todavía nadie te sigue" texto="Comparte tu perfil con quien quieras tener cerca." acciones={<CompartirMiPerfil alias={alias} />} />
          ))}
      </>
    );
  };
  return (
    <Marco activa="perfil" pie sinPestanas celular={{ titulo: t(TITULO[vista]), atras: '/perfil', acciones: <Circulo icono="mas" etiqueta="Buscar personas" href="/comunidad" /> }}>
      <Pagina className="cs-area cs-area--20">{cuerpo()}</Pagina>
      {capas}
      <Avisos />
    </Marco>
  );
}

/* --- Tu gente en Clover --------------------------------------------------------- */

export function ComunidadCelular({
  invitar,
  alias,
  texto,
  setTexto,
  minimo,
  buscado,
  inicio,
  busqueda,
  sigue,
  seguir,
  entradas,
}: {
  invitar: boolean;
  alias: string | undefined;
  texto: string;
  setTexto: (v: string) => void;
  minimo: number;
  buscado: string;
  inicio: Consulta<{ comunidad: { personas: Persona[]; grupos: GrupoResumen[]; nota?: string; personasVacio?: string; gruposVacio?: string }; invitaciones: GrupoResumen[] } | null>;
  busqueda: Consulta<{ personas: Persona[]; grupos: GrupoResumen[] } | null>;
  sigue: (p: Persona) => boolean;
  seguir: (p: Persona, si: boolean) => Promise<void>;
  entradas: Entradas;
}) {
  const { t } = useIdioma();
  const q = texto.trim();
  const personas = (lista: Persona[]) => (
    <Grupo>
      {lista.map((p) => {
        const si = sigue(p);
        return (
          <FilaPersona
            key={p.id}
            p={p}
            desde="comunidad"
            detalle={p.rifaEnComun?.nombre ?? p.motivo ?? p.ciudad}
            boton={
              <button type="button" className={`cl-btn cl-btn--compacto${si ? ' cl-btn--secundario' : ''}`} aria-label={si ? `Dejar de seguir a ${p.nombre}` : `Seguir a ${p.nombre}`} onClick={() => void seguir(p, !si)}>
                {t(si ? (p.meSigue ? 'Amigos' : 'Siguiendo') : 'Seguir')}
              </button>
            }
          />
        );
      })}
    </Grupo>
  );
  const grupos = (lista: GrupoResumen[]) => (
    <Grupo>
      {lista.map((g) => (
        <FilaGrupo key={g.id} g={g} entradas={entradas} />
      ))}
    </Grupo>
  );

  const resultados = () => {
    if (busqueda.estado === 'error') return <NoCargo titulo="No pudimos buscar" alReintentar={busqueda.recargar} />;
    if (busqueda.estado === 'cargando' || !busqueda.datos || buscado !== q) return <Esperando etiqueta="Buscando" altos={[80, 80, 80]} />;
    const { personas: gente, grupos: suyos } = busqueda.datos;
    if (gente.length + suyos.length === 0) return <Centrado icono="buscar" titulo={`Nada con «${buscado}»`} texto="Revisa cómo se escribe el alias. Quien se oculta no sale aquí." />;
    return (
      <>
        <p className="cl-oculto" role="status">
          {`${gente.length} ${gente.length === 1 ? 'persona' : 'personas'} y ${suyos.length} ${suyos.length === 1 ? 'grupo' : 'grupos'}`}
        </p>
        {gente.length > 0 && <Seccion titulo="Personas">{personas(gente)}</Seccion>}
        {suyos.length > 0 && <Seccion titulo="Grupos">{grupos(suyos)}</Seccion>}
      </>
    );
  };

  const portada = () => {
    if (inicio.estado === 'error') return <NoCargo titulo="No cargó tu gente" alReintentar={inicio.recargar} />;
    if (inicio.estado === 'cargando' || !inicio.datos) return <Esperando etiqueta="Cargando tu gente" altos={[216, 240]} />;
    const { comunidad, invitaciones } = inicio.datos;
    const invitado = new Set(invitaciones.map((g) => g.id));
    const publicos = comunidad.grupos.filter((g) => !invitado.has(g.id));
    return (
      <>
        {invitaciones.length > 0 && <Seccion titulo="Te invitaron">{grupos(invitaciones)}</Seccion>}
        <Seccion titulo="Van por tus mismas rifas">
          {comunidad.personas.length > 0 ? (
            personas(comunidad.personas)
          ) : (
            <div className="cs-tarjeta">
              <p className="cs-gris">{t(comunidad.personasVacio ?? 'Todavía nadie que vaya por tus rifas quiso mostrarlas.')}</p>
            </div>
          )}
          <Aparte>{comunidad.nota ?? 'Solo sale quien elige mostrar sus rifas.'}</Aparte>
        </Seccion>
        <Seccion titulo="Grupos de lo que te gusta">
          {publicos.length > 0 ? (
            grupos(publicos)
          ) : (
            <div className="cs-tarjeta">
              <p className="cs-gris">{t(comunidad.gruposVacio ?? 'Todavía no hay grupos de lo que te gusta.')}</p>
              <EnlaceCorto href="/mensajes/nuevo-grupo">Crear un grupo</EnlaceCorto>
            </div>
          )}
        </Seccion>
        {alias && (
          <div className="cs-trae">
            <div>
              <h2>{t('Trae a alguien')}</h2>
              <p>{t('Comparte tu perfil y síganse. Solo mayores de 18.')}</p>
            </div>
            <CompartirMiPerfil alias={alias} />
          </div>
        )}
      </>
    );
  };

  return (
    <Marco activa="perfil" pie sinPestanas celular={{ atras: '/perfil', ...(alias ? { acciones: <CompartirMiPerfil alias={alias} circulo /> } : {}) }}>
      <Pagina className="cs-area cs-area--20">
        {invitar ? (
          <InvitaAIngresar texto="Ingresa para ver a tu gente y tus grupos." volver="/comunidad" />
        ) : (
          <>
            <div className="cs-pila">
              <h1>{t('Tu gente en Clover')}</h1>
              <Buscador valor={texto} alCambiar={setTexto} etiqueta={t('Busca un alias o un grupo')} />
            </div>
            {q.length > 0 && q.length < minimo ? (
              <div className="cs-tarjeta">
                <p className="cs-gris">Escribe al menos {minimo} letras.</p>
              </div>
            ) : q.length >= minimo ? (
              resultados()
            ) : (
              portada()
            )}
          </>
        )}
      </Pagina>
      <Avisos />
    </Marco>
  );
}

/* --- Enlace de un grupo ------------------------------------------------------------ */

export function EnlaceGrupoCelular({ codigo, c, cargando, conSesion, entradas }: { codigo: string; c: Consulta<GrupoResumen>; cargando: boolean; conSesion: boolean; entradas: Entradas }) {
  const { t } = useIdioma();
  const router = useRouter();
  const ingresar = `/ingresar?volver=${encodeURIComponent(`/g/${encodeURIComponent(codigo)}`)}`;
  const marco = (cuerpo: ReactNode, titulo?: string) => (
    <Marco activa="mensajes" pie={!titulo} sinPestanas celular={{ ...(titulo ? { titulo } : {}), atras: '/mensajes' }}>
      <Pagina className="cs-area cs-area--20">{titulo ? cuerpo : <div className="cs-al-centro">{cuerpo}</div>}</Pagina>
      <Avisos />
    </Marco>
  );
  if (c.estado === 'cargando' || cargando) return marco(<Esperando etiqueta="Cargando el grupo" altos={[96, 40, 96]} />, t('Grupo'));
  if (c.estado === 'error') {
    const codigoError = c.error instanceof ErrorDatos ? c.error.codigo : null;
    if (codigoError === 'no_encontrado')
      return marco(
        <Centrado
          nivel={1}
          icono="enlace"
          titulo="Este enlace ya no sirve"
          texto="Venció, el grupo se cerró o quien administra cambió el enlace. Pide uno nuevo."
          acciones={
            <Link className="cl-btn" href="/comunidad">
              {t('Ver otros grupos')}
            </Link>
          }
        />,
      );
    if (!conSesion && codigoError === 'sin_sesion')
      return marco(
        <Centrado
          nivel={1}
          icono="usuarios"
          titulo="Te invitaron a un grupo"
          texto="Ingresa para ver el grupo y pedir entrar."
          acciones={
            <Link className="cl-btn" href={ingresar}>
              {t('Ingresar')}
            </Link>
          }
        />,
      );
    return marco(<NoCargo titulo="No cargó el grupo" alReintentar={c.recargar} />);
  }
  const g = c.datos;
  const estado = entradas.estadoDe(g);
  const ocupado = entradas.ocupado === g.id;
  return marco(
    <>
      <div className="cs-pila cs-enlace-grupo">
        <AvatarGrupo nombre={g.nombre} categoria={g.categoria} foto={g.foto} tam={96} />
        <div className="cs-pila cs-pila--4">
          {/* El título de la página ya está en la cabecera: este es el nombre del grupo. */}
          <p className="cs-h1">{g.nombre}</p>
          <p className="cs-enlace-grupo__cuantos">{[miembrosDe(g.cantidadMiembros), g.categoria].filter(Boolean).join(' · ')}</p>
        </div>
        {g.descripcion && <p>{g.descripcion}</p>}
      </div>
      <NotaIcono icono="info">{g.reglas ?? 'Nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.'}</NotaIcono>
      {conSesion && estado === 'solicitado' && (
        <p className="cs-enlace-grupo__espera" role="status">
          <Icono nombre="reloj" tamano={20} />
          {t('Ya pediste entrar. Quien administra el grupo decide.')}
        </p>
      )}
      {conSesion && estado === 'fuera' && <Aparte>Quien administra el grupo ve tu alias y decide si entras.</Aparte>}
      <PieFijo>
        {!conSesion ? (
          <Link className="cl-btn" href={ingresar}>
            {t('Ingresar para pedir entrar')}
          </Link>
        ) : estado === 'miembro' ? (
          <Link className="cl-btn" href={`/mensajes/${g.id}`}>
            {t('Ir al grupo')}
          </Link>
        ) : estado === 'solicitado' ? (
          <button type="button" className="cl-btn cl-btn--secundario" disabled={ocupado} onClick={() => void entradas.retirar(g)}>
            {t('Retirar solicitud')}
          </button>
        ) : (
          <>
            <button type="button" className="cl-btn" disabled={ocupado} onClick={() => void entradas.entrar(g, codigo).then((r) => r === 'miembro' && router.push(`/mensajes/${g.id}`))}>
              {t(ocupado ? 'Enviando…' : estado === 'invitado' ? 'Entrar al grupo' : 'Pedir entrar')}
            </button>
            <button type="button" className="cl-btn cl-btn--texto" onClick={() => (window.history.length > 1 ? router.back() : router.push('/mensajes'))}>
              {t('Ahora no')}
            </button>
          </>
        )}
      </PieFijo>
    </>,
    t('Grupo'),
  );
}

/** «Invitar a andres.m»: sus grupos para elegir uno, o crear otro. */
export function InvitarAGrupoCelular({ abierto, alCerrar, alias, grupos, yaEsta, elegido, alElegir, ocupado, fallo, alInvitar }: { abierto: boolean; alCerrar: () => void; alias: string; grupos: Consulta<Conversacion[]>; yaEsta: string[]; elegido: string | null; alElegir: (id: string) => void; ocupado: boolean; fallo: string | null; alInvitar: () => void }) {
  const lista = grupos.datos ?? [];
  const puede = grupos.estado === 'listo' && lista.some((g) => !yaEsta.includes(g.id));
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={`Invitar a ${alias}`}
      pie={
        puede && (
          <button type="button" className="cl-btn" disabled={!elegido || ocupado} onClick={alInvitar}>
            {ocupado ? 'Invitando…' : 'Enviar invitación'}
          </button>
        )
      }
    >
      <div className="cs-pila">
        {grupos.estado === 'cargando' ? (
          <Esperando etiqueta="Cargando tus grupos" altos={[60, 60]} />
        ) : grupos.estado === 'error' ? (
          <NoCargo titulo="No cargaron tus grupos" alReintentar={grupos.recargar} />
        ) : (
          <div role="radiogroup" aria-label="Tus grupos">
            {lista.length === 0 && <p className="cs-gris">Todavía no estás en ningún grupo.</p>}
            <Grupo suelto>
              {lista.map((g) => {
                const esta = yaEsta.includes(g.id);
                return (
                  <li key={g.id}>
                    <label className={`cs-fila${esta ? ' cs-invitar is-apagado' : ''}`}>
                      <AvatarGrupo nombre={g.nombre} foto={g.foto} tam={44} />
                      <span className="cs-fila__texto">
                        <b>{g.nombre}</b>
                        <small>{esta ? 'Ya está en el grupo' : g.miembros ? miembrosDe(g.miembros) : 'Tu grupo'}</small>
                      </span>
                      <input type="radio" name="grupo" className="cw-radio" disabled={esta} checked={elegido === g.id} onChange={() => alElegir(g.id)} />
                    </label>
                  </li>
                );
              })}
              <Fila icono="mas" titulo="Crear un grupo nuevo" href="/mensajes/nuevo-grupo" />
            </Grupo>
          </div>
        )}
        {fallo && (
          <p className="cs-fallo" role="alert">
            <Icono nombre="alerta" tamano={20} />
            {fallo}
          </p>
        )}
        <Aparte>Entra solo si acepta.</Aparte>
      </div>
    </Modal>
  );
}
