'use client';

/**
 * R26 · Preguntas de sus rifas: lista de preguntas públicas a la izquierda y respuesta a la
 * derecha. La sugerencia del asistente se copia al campo, nunca se publica sola; una respuesta
 * con teléfono o enlace no se publica porque es pública.
 */
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ocultarContactos, type Pregunta, type Rifa, type SugerenciaAsistente } from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { AvisoBreve, ConCifras, MenuOpciones, cuandoCorto } from './comun';
import { DialogoAntesDespues, DialogoConfirmar } from './dialogos';

const MAXIMO = 500;

export const ERRORES_RESPUESTA = {
  vacia: 'Escribe tu respuesta.',
  telefono: 'Quita el número de teléfono. Las respuestas públicas no pueden tener datos de contacto.',
  enlace: 'Quita el enlace. Las respuestas públicas no pueden tener enlaces.',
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
const PROMESA = /ganar es f[aá]cil/i;

/** Texto de ejemplo de la mesa «Revisión del asistente». */
const EJEMPLO_PROMESA = 'Tranquila, ganar es fácil. La rifa se sortea igual el 15/01/2027 con la Lotería de Medellín, se vendan o no todos los boletos.';

type Sugerencia = { estado: 'cargando' } | { estado: 'lista'; s: SugerenciaAsistente } | null;

export function PantallaPreguntas() {
  const variante = useVariante();
  const repo = useRepositorio();
  const [version, setVersion] = useState(0);
  const datos = useDatos(async (r) => {
    const [preguntas, rifas, sesion] = await Promise.all([r.listarPreguntas(), r.listarRifas(), r.obtenerSesion()]);
    return { preguntas, rifas, hoy: sesion?.hoy ?? new Date().toISOString().slice(0, 10) };
  }, [version]);
  const [pestana, setPestana] = useState<'pendientes' | 'respondidas'>('pendientes');
  const [rifaId, setRifaId] = useState<string | null>(null);
  const [elegidaId, setElegidaId] = useState<string | null>(null);
  const [texto, setTexto] = useState(variante === 'revision' ? EJEMPLO_PROMESA : '');
  const [error, setError] = useState<string | null>(null);
  const [sugerencia, setSugerencia] = useState<Sugerencia>(null);
  const [ignorada, setIgnorada] = useState<string | null>(null);
  const [ocultas, setOcultas] = useState<string[]>([]);
  const [dialogo, setDialogo] = useState<'confirmar' | 'cambiar' | 'ocultar' | { descartar: string } | null>(variante === 'confirmar' ? 'confirmar' : null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [publicando, setPublicando] = useState(false);
  const [inicio, setInicio] = useState(false);
  const cerrarAviso = useCallback(() => setAviso(null), []);

  const d = datos.estado === 'listo' ? datos.datos : null;
  const rifasConPreguntas: Rifa[] = d ? d.rifas.filter((x) => d.preguntas.some((p) => p.rifaId === x.id)) : [];
  const rifa = rifasConPreguntas.find((x) => x.id === rifaId) ?? rifasConPreguntas[0];
  const deLaRifa = d ? d.preguntas.filter((p) => (!rifa || p.rifaId === rifa.id) && !ocultas.includes(p.id)) : [];
  const pendientes = variante === 'vacio' ? [] : deLaRifa.filter((p) => !p.respuesta);
  const respondidas = deLaRifa.filter((p) => p.respuesta);
  const lista = pestana === 'pendientes' ? pendientes : respondidas;
  const elegida = lista.find((p) => p.id === elegidaId) ?? lista[0];
  const [editando, setEditando] = useState(false);
  const verRespuesta = pestana === 'respondidas' && Boolean(elegida?.respuesta) && !editando;

  const pedirSugerencia = useCallback(
    async (p: Pregunta, copiar: boolean) => {
      setSugerencia({ estado: 'cargando' });
      try {
        const [s] = await repo.sugerenciasAsistente('pregunta', p.id);
        if (!s) {
          setSugerencia(null);
          return;
        }
        setSugerencia({ estado: 'lista', s });
        if (copiar) setTexto(s.texto);
      } catch {
        setSugerencia(null);
      }
    },
    [repo],
  );

  // Mesa principal: la primera pendiente elegida con la sugerencia ya copiada al campo.
  useEffect(() => {
    if (inicio || !elegida || variante === 'revision' || variante === 'vacio') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInicio(true);
    void pedirSugerencia(elegida, true);
  }, [inicio, elegida, variante, pedirSugerencia]);

  const elegir = (p: Pregunta, sugerir = false) => {
    if (p.id === elegida?.id) {
      if (sugerir) void pedirSugerencia(p, false);
      return;
    }
    if (texto.trim()) {
      setDialogo({ descartar: p.id });
      return;
    }
    setElegidaId(p.id);
    setEditando(false);
    setTexto('');
    setError(null);
    setSugerencia(null);
    if (sugerir) void pedirSugerencia(p, false);
  };

  const cambiarPestana = (t: 'pendientes' | 'respondidas') => {
    setPestana(t);
    setElegidaId(null);
    setEditando(false);
    setTexto('');
    setError(null);
    setSugerencia(null);
  };

  const responder = () => {
    const e = validarRespuesta(texto);
    setError(e);
    if (!e) setDialogo('confirmar');
  };

  const publicar = async () => {
    if (!elegida) return;
    setDialogo(null);
    setPublicando(true);
    try {
      await repo.responderPregunta(elegida.id, texto.trim());
      setAviso('Publicamos tu respuesta.');
      // Salta a la siguiente pendiente.
      const siguiente = pendientes.find((p) => p.id !== elegida.id);
      setElegidaId(siguiente?.id ?? null);
      setEditando(false);
      setTexto('');
      setSugerencia(null);
      setError(null);
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos cargar la información.');
    } finally {
      setPublicando(false);
    }
  };

  const promesa = PROMESA.test(texto) && ignorada !== texto;
  const textoSugerido = sugerencia?.estado === 'lista' ? sugerencia.s.texto : undefined;

  return (
    <MarcoEscritorio activo="preguntas" migas="Preguntas" titulo="Preguntas" sinContenido>
      <main className="w7-contenido w7-r26 r7m-r26">
        {datos.estado === 'cargando' ? <Cargando /> : null}
        {datos.estado === 'error' ? <ErrorCarga reintentar={datos.recargar} /> : null}
        {d ? (
          <>
            <div className="w7-col w7-pila-4 r7m-r26__lista">
              <div className="w7-fila" style={{ gap: 12 }}>
                <div className="cl-segmentado w7-seg-auto" role="tablist" aria-label="Preguntas">
                  <button role="tab" type="button" aria-selected={pestana === 'pendientes'} onClick={() => cambiarPestana('pendientes')}>
                    Pendientes <span className="w7-d">{pendientes.length}</span>
                  </button>
                  <button role="tab" type="button" aria-selected={pestana === 'respondidas'} onClick={() => cambiarPestana('respondidas')}>
                    Respondidas <span className="w7-d">{respondidas.length}</span>
                  </button>
                </div>
                {rifa ? (
                  <ChipRifa rifa={rifa} rifas={rifasConPreguntas} alElegir={(id) => setRifaId(id)} />
                ) : null}
              </div>
              <p className="cl-aviso">
                <Icono nombre="info" tamano={20} />
                <span>Las preguntas y tus respuestas son públicas: las ve cualquiera en la ficha de la rifa.</span>
              </p>
              {lista.length === 0 && pestana === 'pendientes' ? (
                <div className="cl-estado w7-estado-ancho" style={{ paddingTop: 96 }}>
                  <span className="cl-icono-caja cl-icono-caja--l">
                    <Icono nombre="preguntar" tamano={48} />
                  </span>
                  <h2 className="cl-estado__titulo">No tienes preguntas pendientes</h2>
                  <p className="cl-estado__texto">Las preguntas nuevas de tus rifas aparecen aquí.</p>
                </div>
              ) : null}
              {lista.map((p) => (
                <article key={p.id} className={`w7-pregunta${p.id === elegida?.id ? ' is-elegida' : ''}`} onClick={() => elegir(p)}>
                  <div className="w7-separa">
                    <span className="w7-fuerte">{p.alias}</span>
                    <span className="w7-mono-pie">{cuandoCorto(p.instante, d.hoy)}</span>
                  </div>
                  <button
                    className="r7m-pregunta__texto"
                    type="button"
                    aria-pressed={p.id === elegida?.id}
                    aria-label={`Responder a ${p.alias}: ${p.texto}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      elegir(p);
                    }}
                  >
                    {p.texto}
                  </button>
                  {pestana === 'pendientes' ? (
                    <button
                      className="cl-btn cl-btn--texto"
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        elegir(p, true);
                      }}
                    >
                      <Icono nombre="asistente" tamano={20} />
                      Sugerir respuesta
                    </button>
                  ) : (
                    <p className="w7-pie">{p.respuesta}</p>
                  )}
                </article>
              ))}
            </div>
            {elegida ? (
              <aside className="w7-detalle r7m-r26__panel" aria-label={`Responder a ${elegida.alias}`}>
                <div className="w7-separa" style={{ alignItems: 'flex-start' }}>
                  <div className="w7-pila-1">
                    <h2 className="cl-h3">{elegida.texto}</h2>
                    <p className="w7-pie">
                      {elegida.alias} · <span className="w7-mono">{cuandoCorto(elegida.instante, d.hoy)}</span>
                    </p>
                  </div>
                  <MenuOpciones opciones={[{ texto: 'Ocultar pregunta', icono: 'ojo-tachado', alElegir: () => setDialogo('ocultar') }]} />
                </div>
                {sugerencia?.estado === 'cargando' ? (
                  <div className="cl-burbuja cl-burbuja--asistente" style={{ maxWidth: 'none' }} role="status">
                    <span className="cl-burbuja__autor">
                      <Icono nombre="asistente" tamano={16} />
                      Asistente de Clover · Inteligencia artificial
                    </span>
                    <span className="cl-esqueleto r7m-esq-linea" />
                    <span className="cl-esqueleto r7m-esq-linea" />
                    <span className="cl-esqueleto r7m-esq-linea" style={{ width: '60%' }} />
                    <p className="w7-pie" style={{ marginTop: 8 }}>
                      Estoy escribiendo una propuesta…
                    </p>
                  </div>
                ) : null}
                {sugerencia?.estado === 'lista' && !promesa ? (
                  <div className="cl-burbuja cl-burbuja--asistente" style={{ maxWidth: 'none' }}>
                    <span className="cl-burbuja__autor">
                      <Icono nombre="asistente" tamano={16} />
                      Asistente de Clover · Inteligencia artificial
                    </span>
                    <p style={{ marginBottom: 12 }}>Te propongo esta respuesta con las reglas de tu rifa:</p>
                    <button
                      className="w7-sugerencia-bloque"
                      type="button"
                      aria-label={`Copiar al campo la sugerencia: ${sugerencia.s.texto}`}
                      onClick={() => {
                        setTexto(sugerencia.s.texto);
                        setError(null);
                      }}
                    >
                      <ConCifras texto={sugerencia.s.texto} />
                    </button>
                    <p className="w7-pie" style={{ marginTop: 8 }}>
                      Revísala antes de publicar. Puede equivocarse.
                    </p>
                  </div>
                ) : null}
                {verRespuesta ? (
                  <div className="w7-pila-2">
                    <div className="w7-antes">
                      <span className="cl-campo__etiqueta" style={{ display: 'block', marginBottom: 4 }}>
                        Respondida por ti
                      </span>
                      <span style={{ color: 'var(--cl-texto)' }}>{elegida.respuesta}</span>
                    </div>
                    <div className="w7-fila">
                      <button
                        className="cl-btn cl-btn--secundario w7-btn-chico"
                        type="button"
                        onClick={() => {
                          setTexto(elegida.respuesta ?? '');
                          setEditando(true);
                        }}
                      >
                        Editar
                      </button>
                      <Link className="cl-btn cl-btn--texto w7-btn-chico" href={`/rifas/${elegida.rifaId}`}>
                        Ver en la ficha
                      </Link>
                    </div>
                  </div>
                ) : (
                  <>
                    <label className="cl-campo">
                      <span className="w7-campo-cabeza">
                        <span className="cl-campo__etiqueta">Respuesta pública a {elegida.alias}</span>
                        <span className="w7-contador" aria-hidden="true">
                          {texto.length} / {MAXIMO}
                        </span>
                      </span>
                      <span className={`cl-entrada w7-area${error ? ' w7-entrada-error' : ''}`}>
                        <textarea
                          style={{ height: 160 }}
                          placeholder="Escribe tu respuesta"
                          maxLength={MAXIMO}
                          value={texto}
                          onChange={(e) => {
                            setTexto(e.target.value);
                            setError(null);
                          }}
                          aria-describedby={error ? 'r7m-error-respuesta' : 'r7m-ayuda-respuesta'}
                          {...(error ? { 'aria-invalid': true } : {})}
                        />
                      </span>
                      {error ? (
                        <span className="cl-campo__error" id="r7m-error-respuesta" role="alert">
                          <Icono nombre="error-circulo" tamano={16} />
                          {error}
                        </span>
                      ) : (
                        <span className="cl-campo__ayuda" id="r7m-ayuda-respuesta">
                          Se publica en la ficha de la rifa con tu nombre.
                        </span>
                      )}
                    </label>
                    {promesa ? (
                      <div className="cl-burbuja cl-burbuja--asistente" style={{ maxWidth: 'none' }} aria-live="polite">
                        <span className="cl-burbuja__autor">
                          <Icono nombre="asistente" tamano={16} />
                          Asistente de Clover · Inteligencia artificial
                        </span>
                        <p>“Ganar es fácil” es una promesa. Te sugiero explicar cómo se elige al ganador.</p>
                        <div className="cl-grupo-botones" style={{ marginTop: 12 }}>
                          <button
                            className="cl-btn cl-btn--secundario w7-btn-chico"
                            type="button"
                            onClick={async () => {
                              if (!textoSugerido) await pedirSugerencia(elegida, false);
                              setDialogo('cambiar');
                            }}
                          >
                            Usar sugerencia
                          </button>
                          <button className="cl-btn cl-btn--texto w7-btn-chico" type="button" onClick={() => setIgnorada(texto)}>
                            Ignorar
                          </button>
                        </div>
                      </div>
                    ) : null}
                    <button className="cl-btn cl-btn--bloque" type="button" onClick={responder} disabled={publicando}>
                      Responder
                    </button>
                  </>
                )}
              </aside>
            ) : (
              <aside className="w7-detalle w7-contexto--vacio" aria-label="Detalle" />
            )}
          </>
        ) : null}
      </main>
      {dialogo === 'confirmar' && elegida && rifa ? (
        <DialogoConfirmar
          titulo="¿Publicar tu respuesta?"
          texto={`Se verá en la ficha de ${rifa.titulo} y le avisamos a ${elegida.alias}.`}
          confirmar="Publicar"
          cancelar="Seguir editando"
          alConfirmar={publicar}
          alCerrar={() => setDialogo(null)}
        >
          <div className="w7-antes">
            <span className="cl-campo__etiqueta" style={{ display: 'block', marginBottom: 4 }}>
              Respuesta pública a {elegida.alias}
            </span>
            <span style={{ color: 'var(--cl-texto)' }}>
              <ConCifras texto={texto} />
            </span>
          </div>
        </DialogoConfirmar>
      ) : null}
      {dialogo === 'cambiar' && textoSugerido ? (
        <DialogoAntesDespues
          titulo="¿Cambiar tu respuesta?"
          antes={texto}
          despues={textoSugerido}
          alCerrar={() => setDialogo(null)}
          alConfirmar={() => {
            setTexto(textoSugerido);
            setDialogo(null);
          }}
        />
      ) : null}
      {dialogo === 'ocultar' && elegida ? (
        <DialogoConfirmar
          titulo="¿Ocultar esta pregunta?"
          texto="Deja de verse en la ficha. Úsalo solo si es ofensiva o no tiene que ver con la rifa. Queda registrado."
          confirmar="Ocultar"
          cancelar="Cancelar"
          alConfirmar={() => {
            setOcultas((o) => [...o, elegida.id]);
            setElegidaId(null);
            setTexto('');
            setSugerencia(null);
            setDialogo(null);
          }}
          alCerrar={() => setDialogo(null)}
        />
      ) : null}
      {dialogo && typeof dialogo === 'object' ? (
        <DialogoConfirmar
          titulo="¿Descartar tu respuesta?"
          texto="Se borra lo que escribiste."
          confirmar="Descartar"
          cancelar="Seguir escribiendo"
          alConfirmar={() => {
            setElegidaId(dialogo.descartar);
            setTexto('');
            setError(null);
            setSugerencia(null);
            setDialogo(null);
          }}
          alCerrar={() => setDialogo(null)}
        />
      ) : null}
      {aviso ? <AvisoBreve texto={aviso} alCerrar={cerrarAviso} /> : null}
    </MarcoEscritorio>
  );
}

function ChipRifa({ rifa, rifas, alElegir }: { rifa: Rifa; rifas: Rifa[]; alElegir: (id: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="r7m-menu">
      <button className="cl-chip" type="button" aria-haspopup="listbox" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
        {rifa.titulo}
        <Icono nombre="abajo" tamano={16} />
      </button>
      {abierto ? (
        <div className="r7m-menu__lista" role="listbox" aria-label="Rifa">
          {rifas.map((x) => (
            <button
              key={x.id}
              type="button"
              role="option"
              aria-selected={x.id === rifa.id}
              className="r7m-menu__item"
              onClick={() => {
                alElegir(x.id);
                setAbierto(false);
              }}
            >
              {x.titulo}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
