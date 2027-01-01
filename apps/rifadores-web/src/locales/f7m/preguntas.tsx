'use client';

/**
 * R26 · Preguntas de sus rifas: la lista a la izquierda y la respuesta a la derecha; en celular, una pantalla para cada
 * cosa. Lo que propone el asistente se copia al campo, nunca se publica solo. Una respuesta con teléfono o enlace no se
 * publica, porque la ve cualquiera.
 */
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorRepositorio, formatearHora, ocultarContactos, type Pregunta, type PreguntaOculta, type Rifa } from '@clover/datos-rifadores';
import { AreaTexto, Boton, Campo, Icono, Segmentado } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo, EstadoCentrado, MiniaturaPremio, useCelular } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { AvatarIA, BarraHilo, Confirmar, HojaFilas, MenuMas, Radios, Trio, cuandoCorto, plural, selloDe, useAvisos, useEstable } from './comun';
import { AntesDespues, DialogoReportar } from './dialogos';

const MAXIMO = 500;

export const ERRORES_RESPUESTA = {
  vacia: 'Escribe tu respuesta.',
  telefono: 'Quita el teléfono. Tus compradores te escriben por Clover.',
  enlace: 'Quita el enlace. Los boletos solo se pagan dentro de Clover.',
} as const;

/** Error de la respuesta pública o `null` si se puede publicar. */
export function validarRespuesta(texto: string): string | null {
  if (!texto.trim()) return ERRORES_RESPUESTA.vacia;
  const { avisos } = ocultarContactos(texto);
  if (avisos.includes('telefono')) return ERRORES_RESPUESTA.telefono;
  if (avisos.includes('enlace-pago')) return ERRORES_RESPUESTA.enlace;
  return null;
}

/** Promesas de resultado que el asistente marca antes de publicar (guionizado). */
const PROMESA = /aqu[ií] s[ií] ganas|gana seguro|seguro te la llevas|seguro te la ganas|seguro ganas|ganar es f[aá]cil|tu suerte va a cambiar/i;

const EJEMPLO: Record<string, string> = {
  revision: 'Tranquila, compra varios y seguro te la ganas.',
  telefono: 'Llámanos al 300 000 0000 y te explicamos.',
};

type Propuesta = { id: string; texto: string | null };
type Pestana = 'pendientes' | 'respondidas' | 'ocultas';

const cuando = (instante: string, hoy: string) => (instante.slice(0, 10) === hoy ? `Hoy, ${formatearHora(instante)}` : cuandoCorto(instante, hoy));

export function PantallaPreguntas() {
  const variante = useVariante();
  const celular = useCelular();
  const repo = useRepositorio();
  const [version, setVersion] = useState(0);
  const datos = useDatos(async (r) => {
    const [preguntas, ocultas, rifas, sesion] = await Promise.all([r.listarPreguntas(), r.listarPreguntasOcultas().catch((): PreguntaOculta[] => []), r.listarRifas(), r.obtenerSesion()]);
    return { preguntas, ocultas, rifas, hoy: sesion?.hoy ?? new Date().toISOString().slice(0, 10) };
  }, [version]);
  // Al publicar se vuelve a pedir la lista: mientras llega sigue a la vista la que había.
  const [previos, setPrevios] = useState<typeof ultimos>(null);
  const falla = datos.estado === 'error' || variante === 'error';
  const ultimos = datos.estado === 'listo' && !falla && variante !== 'cargando' ? datos.datos : null;
  if (ultimos && ultimos !== previos) setPrevios(ultimos);
  const d = ultimos ?? (datos.estado === 'cargando' ? previos : null);

  const [pestana, setPestana] = useState<Pestana>(variante === 'respondidas' || variante === 'ocultas' ? variante : 'pendientes');
  const [rifaId, setRifaId] = useState<string | null>(null);
  const [elegidaId, setElegidaId] = useState<string | null>(null);
  const [texto, setTexto] = useState(EJEMPLO[variante] ?? '');
  const [error, setError] = useState<string | null>(null);
  const [sugerido, setSugerido] = useState(false);
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null);
  const [ignorada, setIgnorada] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [moviendo, setMoviendo] = useState(false);
  const [dialogo, setDialogo] = useState<'confirmar' | 'cambiar' | 'ocultar' | 'reportar' | 'filtro' | { salir: () => void } | null>(variante === 'confirmar' ? 'confirmar' : null);
  const [publicando, setPublicando] = useState(false);
  const { mostrar, dibujo } = useAvisos();
  const campo = useRef<HTMLDivElement>(null);
  /** Los textos de ejemplo de `?estado=` solo valen hasta que se publica la primera. */
  const respondio = useRef(false);

  const rifas: Rifa[] = d ? d.rifas.filter((x) => [...d.preguntas, ...d.ocultas].some((p) => p.rifaId === x.id)) : [];
  const rifa = rifas.find((x) => x.id === rifaId);
  const muestra = rifa ?? rifas[0];
  const visibles = d ? d.preguntas.filter((p) => !rifa || p.rifaId === rifa.id) : [];
  const ocultas = d ? d.ocultas.filter((p) => !rifa || p.rifaId === rifa.id) : [];
  const pendientes = variante === 'vacio' ? [] : visibles.filter((p) => !p.respuesta);
  const respondidas = visibles.filter((p) => p.respuesta);
  const lista: Pregunta[] = pestana === 'pendientes' ? pendientes : pestana === 'respondidas' ? respondidas : ocultas;
  // Los estados que se miran por separado empiezan con la primera pregunta abierta.
  const conPregunta = ['revision', 'telefono', 'confirmar', 'propuesta', 'propuesta-cargando'].includes(variante);
  const elegida = lista.find((p) => p.id === elegidaId) ?? (conPregunta && elegidaId === null ? lista[0] : undefined);
  const rifaDeElegida = d?.rifas.find((x) => x.id === elegida?.rifaId);
  const oculta = pestana === 'ocultas' ? ocultas.find((p) => p.id === elegida?.id) : undefined;
  const leyendo = pestana !== 'pendientes' && !editando;

  const id = elegida?.id;
  useEffect(() => {
    if (!id || leyendo || variante === 'propuesta-cargando') return;
    let vivo = true;
    repo
      .sugerenciasAsistente('pregunta', id)
      .then(([s]) => s?.texto ?? null)
      .catch(() => null)
      .then((t) => {
        if (!vivo) return;
        setPropuesta({ id, texto: t });
        if (t && !respondio.current && (variante === 'confirmar' || variante === 'propuesta')) {
          setTexto((x) => x || t);
          setSugerido(true);
        }
      });
    return () => {
      vivo = false;
    };
  }, [id, leyendo, repo, variante]);
  const propuestaLista = propuesta && propuesta.id === id ? propuesta : null;

  const limpiar = () => {
    setTexto('');
    setError(null);
    setSugerido(false);
    setEditando(false);
  };
  const original = editando ? (elegida?.respuesta ?? '') : '';
  /** Cambiar de pregunta, de pestaña o de rifa no borra en silencio lo escrito. */
  const conCuidado = (seguir: () => void) => {
    const ir = () => {
      limpiar();
      seguir();
    };
    if (texto.trim() && texto !== original && !sugerido) setDialogo({ salir: ir });
    else ir();
  };
  const elegir = (p: Pregunta) => {
    if (p.id !== elegida?.id) conCuidado(() => setElegidaId(p.id));
  };
  const cerrar = () => conCuidado(() => setElegidaId(''));
  const cambiarPestana = (t: string) => conCuidado(() => {
    setPestana(t as Pestana);
    setElegidaId('');
  });

  const responder = () => {
    const e = validarRespuesta(texto);
    setError(e);
    if (e) campo.current?.querySelector('textarea')?.focus();
    else setDialogo('confirmar');
  };
  const publicar = async () => {
    if (!elegida) return;
    setPublicando(true);
    try {
      await repo.responderPregunta(elegida.id, texto.trim());
      mostrar('Tu respuesta ya está en la ficha.');
      respondio.current = true;
      // Queda en Respondidas, arriba de todas; si se estaba editando, vuelve a leerla.
      if (!editando || celular) {
        setPestana('respondidas');
        setElegidaId('');
      }
      limpiar();
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No pudimos publicar tu respuesta. Inténtalo de nuevo.');
    } finally {
      setPublicando(false);
      setDialogo(null);
    }
  };
  /** Ocultar y volver a mostrar: queda registrado en el servidor y la lista se vuelve a pedir. */
  const mover = async (p: Pregunta, accion: 'ocultar' | 'mostrar') => {
    setMoviendo(true);
    try {
      if (accion === 'ocultar') await repo.ocultarPregunta(p.id);
      else await repo.mostrarPregunta(p.id);
      setElegidaId('');
      limpiar();
      setVersion((v) => v + 1);
      if (accion === 'ocultar') mostrar('Ocultaste la pregunta.', { icono: 'ojo-tachado', deshacer: () => void mover(p, 'mostrar') });
      else {
        mostrar('La pregunta volvió a la ficha.', { icono: 'ojo' });
        setPestana(p.respuesta ? 'respondidas' : 'pendientes');
      }
    } catch (e) {
      mostrar(e instanceof ErrorRepositorio && e.codigoApi && e.codigo !== 'red' ? e.message : 'No pudimos guardar el cambio. Inténtalo de nuevo.', { icono: 'alerta' });
    }
    setMoviendo(false);
    setDialogo(null);
  };
  const usar = (t: string) => {
    setTexto(t);
    setSugerido(true);
    setError(null);
    campo.current?.querySelector('textarea')?.focus();
  };

  // Lo que no se puede publicar se dice al escribir; el campo vacío, solo al intentar.
  const contacto = texto.trim() ? validarRespuesta(texto) : null;
  const mensaje = contacto ?? error;
  const promesa = !contacto && ignorada !== texto ? (PROMESA.exec(texto)?.[0] ?? null) : null;

  const menu = elegida && !oculta ? (
    <MenuMas
      etiqueta="Opciones de la pregunta"
      titulo="Esta pregunta"
      filas={[
        ...(elegida.respuesta && !celular
          ? [
              {
                icono: 'editar' as const,
                texto: 'Editar la respuesta',
                alElegir: () => {
                  setTexto(elegida.respuesta ?? '');
                  setEditando(true);
                },
              },
            ]
          : []),
        ...(celular ? [] : [{ icono: 'ojo' as const, texto: 'Ver en la ficha', href: `/rifas/${elegida.rifaId}` }]),
        { icono: 'ojo-tachado', texto: 'Ocultar la pregunta', apoyo: 'Queda registrado', alElegir: () => setDialogo('ocultar') },
        { icono: 'reportar', texto: 'Reportar', alElegir: () => setDialogo('reportar') },
      ]}
    />
  ) : null;

  const vacio = Boolean(d) && !pendientes.length && pestana === 'pendientes';
  // Lo ya contestado y lo oculto abren sus opciones en una hoja; responder y editar, su propia pantalla.
  const enHoja = celular && leyendo;
  const enCelularSolo = Boolean(elegida) && !enHoja;
  const soltar = () => {
    setDialogo(null);
    if (enHoja) setElegidaId('');
  };

  const columnaLista = (
    <>
      <div className="rw-solo-celular rw-m-volver">
        <BarraHilo volver="/mensajes" />
      </div>
      <h1 className={`rw-q__titulo${falla ? ' rw-solo-escritorio' : ''}`}>Preguntas</h1>
      {falla ? null : (
        <>
          <Segmentado
            etiqueta="Preguntas"
            activa={pestana}
            alCambiar={cambiarPestana}
            opciones={[
              { clave: 'pendientes', etiqueta: `Pendientes ${d ? pendientes.length : ''}`.trim() },
              { clave: 'respondidas', etiqueta: celular && (ocultas.length || pestana === 'ocultas') ? 'Respondidas' : `Respondidas ${d ? respondidas.length : ''}`.trim() },
              ...(ocultas.length || pestana === 'ocultas' ? [{ clave: 'ocultas', etiqueta: celular ? 'Ocultas' : `Ocultas ${ocultas.length}` }] : []),
            ]}
          />
          {rifas.length || (celular && !d) ? (
            <button type="button" className="rw-q__rifa" disabled={!d} aria-haspopup="dialog" onClick={() => setDialogo('filtro')}>
              {muestra ? <MiniaturaPremio premio={muestra.premio} tono="pino" className="rw-q__foto" /> : celular ? <MiniaturaPremio className="rw-q__foto" /> : null}
              <span>{rifa || rifas.length === 1 ? muestra?.titulo : 'Todas tus rifas'}</span>
              <Icono nombre="abajo" tamano={20} />
            </button>
          ) : null}
          {d || celular ? <p className="rw-m-apoyo">{pestana === 'ocultas' ? 'No se ven en la ficha de la rifa.' : 'Las ve cualquiera en la ficha de la rifa, con tu respuesta.'}</p> : null}
          {!d ? (
            <div className="rw-m-cargando" role="status">
              <span className="cl-solo-lector">Cargando las preguntas…</span>
              {[1, 2, 3, 4].map((i) => (
                <div key={i}>
                  <span>
                    <i className="cl-esqueleto" />
                    <i className="cl-esqueleto" />
                  </span>
                </div>
              ))}
            </div>
          ) : lista.length ? (
            <ul className="rw-q__filas">
              {lista.map((p) => (
                <li key={p.id} data-elegida={p.id === id ? '' : undefined}>
                  <button type="button" aria-pressed={p.id === id} onClick={() => elegir(p)}>
                    <span>
                      <small>
                        {p.alias} · {cuando(p.instante, d.hoy)}
                      </small>
                      <b>{p.texto}</b>
                      {p.respuesta ? <span>{p.respuesta}</span> : null}
                    </span>
                    <Icono nombre="adelante" tamano={20} />
                  </button>
                </li>
              ))}
            </ul>
          ) : pestana === 'respondidas' ? (
            <p className="rw-m-apoyo">{celular ? `Todavía no has respondido preguntas${rifa ? ' de esta rifa' : ''}.` : 'Aún no has respondido preguntas.'}</p>
          ) : pestana === 'ocultas' ? (
            <p className="rw-m-apoyo">No tienes preguntas ocultas.</p>
          ) : null}
        </>
      )}
    </>
  );

  const respondiste = (
    <EstadoCentrado
      tono="exito"
      nivel={2}
      titulo="Respondiste todo"
      texto="Cuando alguien pregunte algo nuevo, te avisamos."
      acciones={
        respondidas.length ? (
          <Boton variante="secundario" onClick={() => cambiarPestana('respondidas')}>
            Ver las respondidas
          </Boton>
        ) : undefined
      }
    />
  );
  const errorCarga = <EstadoCentrado tono="error" nivel={2} {...(celular ? { icono: 'sin-red' as const } : {})} titulo="No pudimos cargar las preguntas" texto="Siguen guardadas. Vuelve a intentar." acciones={<Boton onClick={datos.recargar}>Reintentar</Boton>} />;

  const detalle = !elegida ? (
    falla ? (
      errorCarga
    ) : vacio ? (
      respondiste
    ) : !d ? null : pestana === 'pendientes' ? (
      <EstadoCentrado nivel={2} icono="mensajes" titulo="Elige una pregunta" texto="El asistente prepara una propuesta para cada una." />
    ) : pestana === 'ocultas' ? (
      <EstadoCentrado nivel={2} icono="ojo-tachado" titulo={ocultas.length ? 'Elige una pregunta oculta' : 'No tienes preguntas ocultas'} {...(ocultas.length ? { texto: 'Puedes volver a mostrar las que ocultaste tú.' } : {})} />
    ) : (
      <EstadoCentrado nivel={2} icono="check" titulo={respondidas.length ? `Respondiste ${plural(respondidas.length, 'pregunta', 'preguntas')}` : 'Aún no has respondido preguntas'} {...(respondidas.length ? { texto: 'Elige una para ver tu respuesta o editarla.' } : {})} />
    )
  ) : (
    <div className="rw-q__detalle">
      <div className="rw-solo-celular">
        <BarraHilo cierra alVolver={cerrar} etiquetaVolver="Cerrar" titulo="Responder" nivel={2} acciones={menu} />
      </div>
      <div className="rw-q__cuerpo">
        <div className="rw-q__cabeza">
          <div>
            <p>
              {elegida.alias} · {cuando(elegida.instante, d?.hoy ?? '')}
              {rifas.length > 1 && rifaDeElegida ? ` · ${rifaDeElegida.titulo}` : ''}
            </p>
            <h2>{elegida.texto}</h2>
          </div>
          <span className="rw-solo-escritorio">{menu}</span>
        </div>
        {oculta ? (
          <>
            {oculta.respuesta ? (
              <div className="rw-q__respuesta">
                <b>Tu respuesta</b>
                <p>{oculta.respuesta}</p>
              </div>
            ) : null}
            <p className="rw-m-apoyo">
              {oculta.puedesMostrarla ? 'La ocultaste tú. No se ve en la ficha y Clover puede revisarlo.' : 'La ocultó Clover. Si crees que es un error, escríbele a Soporte.'}
              {oculta.motivo ? ` Motivo: ${oculta.motivo}` : ''}
            </p>
            <div className="rw-q__pie">
              {oculta.puedesMostrarla ? (
                <Boton icono="ojo" cargando={moviendo} onClick={() => void mover(oculta, 'mostrar')}>
                  Volver a mostrarla
                </Boton>
              ) : (
                <Boton variante="secundario" href="/historial?vista=escribir" comoEnlace={Link}>
                  Escribir a Soporte
                </Boton>
              )}
            </div>
          </>
        ) : leyendo ? (
          <>
            <div className="rw-q__respuesta">
              <b>Tu respuesta{elegida.automatica ? ' · Automática' : ''}</b>
              <p>{elegida.respuesta}</p>
            </div>
            <div className="rw-q__pie">
              <Boton
                icono="editar"
                onClick={() => {
                  setTexto(elegida.respuesta ?? '');
                  setEditando(true);
                }}
              >
                Editar la respuesta
              </Boton>
              <Boton variante="secundario" href={`/rifas/${elegida.rifaId}`} comoEnlace={Link}>
                Ver en la ficha
              </Boton>
            </div>
          </>
        ) : (
          <>
            <div ref={campo}>
              <p className="cl-solo-lector" role="alert">
                {mensaje}
              </p>
              <Campo etiqueta="Tu respuesta" {...(mensaje ? { error: mensaje } : { ayuda: `${texto.length} de ${MAXIMO}` })}>
                <AreaTexto
                  valor={texto}
                  alCambiar={(v) => {
                    setTexto(v);
                    setError(null);
                    if (!v) setSugerido(false);
                  }}
                  filas={5}
                  maxLength={MAXIMO}
                  placeholder="Escribe tu respuesta"
                />
              </Campo>
            </div>
            {sugerido && texto ? (
              <p className="rw-m-sugerido">
                <AvatarIA lado={22} />
                Texto sugerido. Revísalo antes de publicar.
                <button
                  type="button"
                  onClick={() => {
                    setTexto('');
                    setSugerido(false);
                  }}
                >
                  Quitar
                </button>
              </p>
            ) : null}
            {promesa ? (
              <div className="rw-m-consejo" role="status">
                <p className="rw-m-consejo__firma">
                  <AvatarIA lado={22} />
                  Asistente · Inteligencia artificial
                </p>
                <p>
                  «{promesa.charAt(0).toUpperCase() + promesa.slice(1)}» es una promesa y nadie puede asegurarla.
                  {propuestaLista?.texto ? ' Prueba con esto:' : ' Cuenta mejor cómo se elige al ganador.'}
                </p>
                {propuestaLista?.texto ? (
                  <p>
                    <b>«{propuestaLista.texto}»</b>
                  </p>
                ) : null}
                <div>
                  {propuestaLista?.texto ? (
                    <Boton compacto onClick={() => (celular ? usar(propuestaLista.texto ?? '') : setDialogo('cambiar'))}>
                      Usar este texto
                    </Boton>
                  ) : null}
                  <Boton compacto variante="secundario" onClick={() => setIgnorada(texto)}>
                    Dejar el mío
                  </Boton>
                </div>
              </div>
            ) : !texto && !editando ? (
              !propuestaLista ? (
                <div className="rw-m-consejo" role="status">
                  <p className="rw-m-consejo__firma">
                    <AvatarIA lado={22} />
                    Escribiendo una propuesta…
                  </p>
                  <i className="cl-esqueleto" />
                  <i className="cl-esqueleto" />
                  <i className="cl-esqueleto" />
                </div>
              ) : propuestaLista.texto ? (
                <div className="rw-m-consejo">
                  <p className="rw-m-consejo__firma">
                    <AvatarIA lado={22} />
                    Propuesta del asistente · Inteligencia artificial
                  </p>
                  <p>{propuestaLista.texto}</p>
                  <p className="rw-m-apoyo">Revísala antes de publicar. Puede equivocarse.</p>
                  <div>
                    <Boton compacto onClick={() => usar(propuestaLista.texto ?? '')}>
                      Usar esta respuesta
                    </Boton>
                  </div>
                </div>
              ) : null
            ) : null}
            <div className="rw-q__pie">
              <Boton variante="compra" onClick={responder} deshabilitado={Boolean(contacto) || (celular && !texto.trim())} className={!texto.trim() ? 'rw-q__apagado' : ''}>
                Publicar respuesta
              </Boton>
              {editando && !celular ? (
                <Boton variante="secundario" onClick={() => conCuidado(() => undefined)}>
                  Cancelar
                </Boton>
              ) : null}
              <p>Se publica en la ficha de la rifa con tu nombre.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <Marco activo="preguntas" sinContenido sinBarra="celular">
      <Trio
        className={`rw-q${vacio || falla ? ' rw-q--entero' : ''}`}
        panel={enCelularSolo ? 'centro' : 'lista'}
        etiquetaLista="Preguntas de tus rifas"
        etiquetaCentro={elegida ? `Pregunta de ${elegida.alias}` : 'Respuesta'}
        lista={
          <>
            {columnaLista}
            <div className="rw-solo-celular">{falla ? errorCarga : vacio ? respondiste : null}</div>
          </>
        }
        centro={detalle}
      />
      {enHoja && elegida && !dialogo ? (
        <HojaFilas
          titulo="Esta pregunta"
          alCerrar={() => setElegidaId('')}
          {...(oculta
            ? {
                antes: (
                  <p>
                    {oculta.puedesMostrarla ? 'La ocultaste tú. No se ve en la ficha y Clover puede revisarlo.' : 'La ocultó Clover. Si crees que es un error, escríbele a Soporte.'}
                    {oculta.motivo ? ` Motivo: ${oculta.motivo}` : ''}
                  </p>
                ),
              }
            : {})}
          filas={
            oculta
              ? oculta.puedesMostrarla
                ? [{ icono: 'ojo', texto: 'Volver a mostrarla', alElegir: () => void mover(oculta, 'mostrar') }]
                : [{ icono: 'mensajes', texto: 'Escribir a Soporte', href: '/historial?vista=escribir' }]
              : [
                  {
                    icono: 'editar',
                    texto: 'Editar la respuesta',
                    ...(elegida.automatica ? { apoyo: 'La contestó el asistente' } : {}),
                    alElegir: () => {
                      setElegidaId(elegida.id);
                      setTexto(elegida.respuesta ?? '');
                      setEditando(true);
                    },
                  },
                  { icono: 'ojo', texto: 'Ver en la ficha', href: `/rifas/${elegida.rifaId}` },
                  {
                    icono: 'ojo-tachado',
                    texto: 'Ocultar la pregunta',
                    apoyo: 'Queda registrado',
                    alElegir: () => {
                      setElegidaId(elegida.id);
                      setDialogo('ocultar');
                    },
                  },
                  {
                    icono: 'reportar',
                    texto: 'Reportar',
                    alElegir: () => {
                      setElegidaId(elegida.id);
                      setDialogo('reportar');
                    },
                  },
                ]
          }
        />
      ) : null}
      {dialogo === 'confirmar' && elegida ? (
        <Confirmar
          titulo="¿Publicar tu respuesta?"
          texto="La ve cualquiera en la ficha de la rifa. Puedes editarla después."
          si="Publicar"
          no="Seguir editando"
          compra
          ocupado={publicando}
          alSi={publicar}
          alNo={() => setDialogo(null)}
        />
      ) : null}
      {dialogo === 'cambiar' && propuestaLista?.texto ? (
        <Confirmar
          titulo="¿Cambiar tu respuesta?"
          si="Cambiarla"
          no="Dejarla como está"
          alSi={() => {
            usar(propuestaLista.texto ?? '');
            setDialogo(null);
          }}
          alNo={() => setDialogo(null)}
        >
          <AntesDespues antes={texto} despues={propuestaLista.texto} />
        </Confirmar>
      ) : null}
      {dialogo === 'ocultar' && elegida ? (
        <Confirmar
          titulo="¿Ocultar esta pregunta?"
          texto="Deja de verse en la ficha. Queda registrado que la ocultaste y Clover puede revisarlo."
          si="Ocultar"
          peligro
          ocupado={moviendo}
          alSi={() => void mover(elegida, 'ocultar')}
          alNo={soltar}
        />
      ) : null}
      {dialogo === 'reportar' && elegida ? (
        <DialogoReportar
          alias={elegida.alias}
          pregunta
          alEnviar={(motivo) => repo.reportarPregunta(elegida.id, motivo)}
          alCerrar={soltar}
          alListo={() => {
            soltar();
            mostrar('Recibimos tu reporte. Clover lo revisa.');
          }}
        />
      ) : null}
      {dialogo && typeof dialogo === 'object' ? (
        <Confirmar
          titulo="¿Descartar tu respuesta?"
          texto="Se borra lo que escribiste."
          si="Descartar"
          no="Seguir escribiendo"
          peligro
          alSi={() => {
            dialogo.salir();
            setDialogo(null);
          }}
          alNo={() => setDialogo(null)}
        />
      ) : null}
      {dialogo === 'filtro' && d ? (
        <ElegirRifa
          rifas={rifas}
          preguntas={d.preguntas}
          valor={rifa?.id ?? null}
          alCerrar={() => setDialogo(null)}
          alElegir={(nueva) => {
            setDialogo(null);
            if (nueva !== (rifa?.id ?? null))
              conCuidado(() => {
                setRifaId(nueva);
                setElegidaId('');
              });
          }}
        />
      ) : null}
      {dibujo}
    </Marco>
  );
}

function ElegirRifa({ rifas, preguntas, valor, alCerrar, alElegir }: { rifas: Rifa[]; preguntas: Pregunta[]; valor: string | null; alCerrar: () => void; alElegir: (id: string | null) => void }) {
  const [elegida, setElegida] = useState(valor ?? 'todas');
  const cerrar = useEstable(alCerrar);
  const faltan = useCallback((id: string) => preguntas.filter((p) => p.rifaId === id && !p.respuesta).length, [preguntas]);
  return (
    <Dialogo abierto alCerrar={cerrar} titulo="¿De qué rifa?" pie={<Boton onClick={() => alElegir(elegida === 'todas' ? null : elegida)}>Listo</Boton>}>
      <Radios
        etiqueta="De qué rifa"
        valor={elegida}
        alCambiar={setElegida}
        opciones={[
          { valor: 'todas', texto: 'Todas', apoyo: plural(preguntas.length, 'pregunta', 'preguntas') },
          ...rifas.map((r) => ({ valor: r.id, texto: r.titulo, apoyo: `${selloDe(r)} · ${faltan(r.id) ? plural(faltan(r.id), 'pendiente', 'pendientes') : 'Sin pendientes'}` })),
        ]}
      />
    </Dialogo>
  );
}
