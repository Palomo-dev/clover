'use client';

/**
 * R28 · Respuestas automáticas (diseno/rweb/f7.md §R28): configuración por rifa a la izquierda
 * y el registro de lo respondido a la derecha. El asistente es guionizado; cada respuesta va
 * marcada «Respuesta automática · Inteligencia artificial».
 */
import Link from 'next/link';
import { useCallback, useState } from 'react';
import {
  formatearFecha,
  formatearHora,
  sumarDias,
  type ConfiguracionAutomatica,
  type RegistroAutomatico,
  type ReglasRifa,
  type Rifa,
  type Rifador,
  type TemaAutomatico,
} from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/dialogo';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { AutorAutomatica, AvisoBreve, DialogoConfirmar, MenuMas, useSalirSinGuardar, type DatosAviso } from './comun';
import { TEMAS_VISIBLES, ejemploTema, temaDeRegistro, unirConY } from './logica';
import { ConCifras } from './texto';

type Cuando = 'diez' | 'instante';

const TITULO = 'Respuestas automáticas';

export function PantallaAutomaticas() {
  const variante = useVariante();
  const carga = useDatos(async (r) => {
    const [rifas, reglas, rifador, sesion] = await Promise.all([r.listarRifas(), r.obtenerReglas(), r.obtenerRifador(), r.obtenerSesion()]);
    const rifa = rifas.find((x) => x.estado === 'En venta') ?? null;
    if (!rifa) return { rifa: null, reglas, rifador, hoy: sesion?.hoy ?? '', config: null, registro: [] as RegistroAutomatico[] };
    const [config, registro] = await Promise.all([r.obtenerAutomaticas(rifa.id), r.listarRegistroAutomatico(rifa.id)]);
    return { rifa, reglas, rifador, hoy: sesion?.hoy ?? '', config, registro };
  }, []);

  if (variante === 'cargando' || carga.estado === 'cargando') {
    return (
      <MarcoEscritorio activo="automaticas" migas={TITULO} titulo={TITULO}>
        <Cargando texto="Cargando tus respuestas automáticas…" filas={5} />
      </MarcoEscritorio>
    );
  }
  if (variante === 'error-carga' || carga.estado === 'error') {
    return (
      <MarcoEscritorio activo="automaticas" migas={TITULO} titulo={TITULO}>
        <ErrorCarga titulo="No pudimos cargar tus respuestas automáticas." reintentar={carga.recargar} />
      </MarcoEscritorio>
    );
  }
  const d = carga.datos;
  if (!d.rifa || !d.config || variante === 'sin-rifas') {
    return (
      <MarcoEscritorio activo="automaticas" migas={TITULO} titulo={TITULO} claseContenido="w7-contenido w7-vacio-centro">
        <div className="cl-estado w7-estado-ancho">
          <span className="cl-icono-caja cl-icono-caja--l">
            <Icono nombre="automatica" tamano={48} />
          </span>
          <h2 className="cl-estado__titulo">Las respuestas automáticas funcionan con rifas en venta</h2>
          <p className="cl-estado__texto">Ahora no tienes ninguna. Cuando una rifa esté en venta, podrás activarlas aquí.</p>
          <div className="cl-grupo-botones">
            <Link className="cl-btn cl-btn--secundario" href="/rifas">
              Ir a Mis rifas
            </Link>
          </div>
        </div>
      </MarcoEscritorio>
    );
  }
  return <FormularioAutomaticas variante={variante} rifa={d.rifa} reglas={d.reglas} rifador={d.rifador} hoy={d.hoy} config={d.config} registro={d.registro} />;
}

/** Estado inicial según la mesa que se revisa (`?estado=`). */
function semilla(variante: string, config: ConfiguracionAutomatica): { guardada: ConfiguracionAutomatica; editada: ConfiguracionAutomatica } {
  const copia = (c: ConfiguracionAutomatica): ConfiguracionAutomatica => ({ ...c, temas: { ...c.temas } });
  switch (variante) {
    case 'cambios':
      // Mesa principal: un tema recién marcado.
      return { guardada: copia(config), editada: { ...copia(config), temas: { ...config.temas, entrega: true } } };
    case 'activar':
      return { guardada: { ...copia(config), activa: false }, editada: { ...copia(config), activa: true } };
    case 'desactivado':
      return { guardada: { ...copia(config), activa: false }, editada: { ...copia(config), activa: false } };
    case 'error': {
      const sinTemas = { ...copia(config), temas: Object.fromEntries(Object.keys(config.temas).map((k) => [k, k === 'pago' ? config.temas.pago : false])) as Record<TemaAutomatico, boolean> };
      return { guardada: copia(config), editada: sinTemas };
    }
    default:
      return { guardada: copia(config), editada: copia(config) };
  }
}

function FormularioAutomaticas({
  variante,
  rifa,
  reglas,
  rifador,
  hoy,
  config,
  registro,
}: {
  variante: string;
  rifa: Rifa;
  reglas: ReglasRifa;
  rifador: Rifador;
  hoy: string;
  config: ConfiguracionAutomatica;
  registro: RegistroAutomatico[];
}) {
  const repo = useRepositorio();
  const inicial = semilla(variante, config);
  const [guardada, setGuardada] = useState(inicial.guardada);
  const [editada, setEditada] = useState(inicial.editada);
  const [cuando, setCuando] = useState<Cuando>('diez');
  const [cuandoGuardado, setCuandoGuardado] = useState<Cuando>('diez');
  const [activar, setActivar] = useState(variante === 'activar');
  const [aviso, setAviso] = useState<DatosAviso | null>(null);
  const [reportar, setReportar] = useState<RegistroAutomatico | null>(null);
  const [todos, setTodos] = useState(false);
  const cerrarAviso = useCallback(() => setAviso(null), []);

  const marcados = TEMAS_VISIBLES.filter((t) => editada.temas[t.id]);
  const sinTemas = editada.activa && marcados.length === 0;
  const conCambios = editada.activa !== guardada.activa || cuando !== cuandoGuardado || TEMAS_VISIBLES.some((t) => editada.temas[t.id] !== guardada.temas[t.id]);
  const puedeGuardar = conCambios && !sinTemas;
  const salir = useSalirSinGuardar(conCambios);

  const guardar = async () => {
    setActivar(false);
    const g = await repo.guardarAutomaticas(editada);
    setGuardada(g);
    setEditada({ ...g, temas: { ...g.temas } });
    setCuandoGuardado(cuando);
    setAviso({ texto: 'Guardamos tus respuestas automáticas.' });
  };
  const pedirGuardar = () => {
    if (!puedeGuardar) return;
    if (editada.activa && !guardada.activa) setActivar(true);
    else void guardar();
  };

  const recienMarcado = (t: TemaAutomatico) => editada.temas[t] && !guardada.temas[t];
  const apagada = !editada.activa;

  // Registro: últimos 7 días.
  const desde = hoy ? sumarDias(hoy, -6) : '';
  const recientes = registro.filter((r) => !desde || r.instante.slice(0, 10) >= desde);
  const filas = todos ? registro : registro.slice(0, 4);

  return (
    <MarcoEscritorio
      activo="automaticas"
      migas={TITULO}
      titulo={TITULO}
      claseContenido="w7-contenido w7-r28"
      acciones={
        <>
          {conCambios ? (
            <span className="w7-pie" style={{ marginRight: 8 }} role="status">
              Tienes cambios sin guardar.
            </span>
          ) : null}
          <button className="cl-btn" type="button" disabled={!puedeGuardar} onClick={pedirGuardar}>
            Guardar
          </button>
        </>
      }
      capas={
        <>
          {activar ? (
            <DialogoConfirmar titulo="¿Activar respuestas automáticas?" icono="automatica" confirmar="Activar" alCerrar={() => setActivar(false)} alConfirmar={() => void guardar()}>
              <p>
                El asistente contestará por ti, en {rifa.titulo}, estos temas: {unirConY(marcados.map((t) => t.enDialogo))}. Cada respuesta llevará la etiqueta “Respuesta
                automática”.
              </p>
            </DialogoConfirmar>
          ) : null}
          {reportar ? (
            <DialogoReportar
              alCerrar={() => setReportar(null)}
              alEnviar={() => {
                setReportar(null);
                setAviso({ texto: 'Gracias. El equipo de Clover la revisa.' });
              }}
            />
          ) : null}
          {salir.destino ? (
            <DialogoConfirmar titulo="¿Salir sin guardar?" cancelar="Seguir editando" confirmar="Salir sin guardar" principalCancela alCerrar={salir.quedarse} alConfirmar={salir.salir}>
              <p>Tus respuestas automáticas siguen como estaban.</p>
            </DialogoConfirmar>
          ) : null}
        </>
      }
    >
      <div className="w7-col w7-pila-6">
        <p className="w7-ayuda">
          Cuando no alcanzas a responder, el Asistente de Clover contesta preguntas frecuentes con los datos de tu rifa. Cada respuesta llega marcada como “Respuesta automática” y
          como inteligencia artificial.
        </p>
        <section className="w7-seccion" aria-labelledby="r28-por-rifa">
          <h2 className="cl-h3" id="r28-por-rifa">
            Por rifa
          </h2>
          <div className="w7-rifa-fila">
            <label htmlFor="r28-rifa" className="w7-pila-1">
              <span className="w7-fuerte">{rifa.titulo}</span>
              <span className="w7-mono-pie">
                {rifa.estado} · Sorteo {formatearFecha(rifa.fechaSorteo)}
              </span>
            </label>
            <input
              type="checkbox"
              role="switch"
              className="cl-interruptor"
              id="r28-rifa"
              checked={editada.activa}
              onChange={(e) => setEditada((c) => ({ ...c, activa: e.target.checked }))}
            />
          </div>
          <p className="w7-pie">Solo funciona en rifas en venta.</p>
          {apagada ? (
            <p className="w7-fila w7-pie w7-negro">
              <Icono nombre="info" tamano={16} />
              Activa el interruptor para elegir temas.
            </p>
          ) : null}
        </section>

        <section className={`w7-seccion${apagada ? ' is-apagada' : ''}`} aria-labelledby="r28-cuando">
          <h2 className="cl-h3" id="r28-cuando">
            Cuándo contesta
          </h2>
          <div className="cl-segmentado" role="radiogroup" aria-labelledby="r28-cuando" style={{ width: 600, maxWidth: '100%' }}>
            <button type="button" role="radio" aria-checked={cuando === 'diez'} disabled={apagada} onClick={() => setCuando('diez')}>
              Si no respondo en <span className="w7-d">10</span> minutos
            </button>
            <button type="button" role="radio" aria-checked={cuando === 'instante'} disabled={apagada} onClick={() => setCuando('instante')}>
              Al instante
            </button>
          </div>
          <p className="w7-pie">Si contestas tú antes, el asistente no responde.</p>
        </section>

        <section className={`w7-seccion${apagada ? ' is-apagada' : ''}`} aria-labelledby="r28-temas">
          <h2 className="cl-h3" id="r28-temas">
            Temas que puede contestar
          </h2>
          <div className="w7-pila-2" role="group" aria-labelledby="r28-temas" aria-describedby={sinTemas ? 'r28-temas-error' : undefined}>
            {TEMAS_VISIBLES.map((t) => (
              <label key={t.id} className={`cl-casilla w7-casilla${recienMarcado(t.id) ? ' is-nueva' : ''}${sinTemas ? ' is-error' : ''}`}>
                <input
                  type="checkbox"
                  checked={editada.temas[t.id]}
                  disabled={apagada}
                  aria-invalid={sinTemas || undefined}
                  onChange={(e) => setEditada((c) => ({ ...c, temas: { ...c.temas, [t.id]: e.target.checked } }))}
                />
                <span className="cl-casilla__texto">
                  {t.titulo}
                  <small>
                    <ConCifras texto={ejemploTema(t.id, rifa, reglas, rifador)} />
                  </small>
                </span>
              </label>
            ))}
          </div>
          <p className="w7-pie">Usa solo los datos de la rifa y de tu descripción. Si algo no está ahí, no lo inventa.</p>
          {sinTemas ? (
            <span className="cl-campo__error" id="r28-temas-error" role="alert">
              <Icono nombre="error-circulo" tamano={16} />
              Elige al menos un tema o apaga las respuestas automáticas.
            </span>
          ) : null}
        </section>

        <section className="w7-nunca" aria-label="Nunca contesta">
          <div className="w7-separa">
            <h2 className="cl-h3">Nunca contesta</h2>
            <Icono nombre="candado" tamano={20} etiqueta="No editable" />
          </div>
          <ul>
            {['Pagos por fuera de Clover', 'Promesas de ganar o “trucos” para ganar', 'Datos personales tuyos o de otros compradores', 'Quejas, reclamos y devoluciones'].map((t) => (
              <li key={t}>
                <Icono nombre="cerrar" tamano={16} />
                {t}
              </li>
            ))}
          </ul>
          <p className="w7-pie">
            Si le preguntan algo de esto o algo que no sabe, no contesta: le dice al comprador “Le pasé tu pregunta a {rifador.nombre}. Te responderá por este chat.” y te avisa.
          </p>
        </section>
      </div>

      <section className="w7-registro" aria-labelledby="r28-registro">
        <div className="w7-registro__cabeza">
          <h2 className="cl-h3" id="r28-registro">
            Registro de lo respondido
          </h2>
          <span className="w7-mono-pie">Últimos 7 días: {recientes.length} respondidas · 0 pasadas a ti</span>
        </div>
        <div className="w7-registro__cuerpo">
          {registro.length === 0 ? (
            <p className="w7-reg-pie w7-ayuda">Aún no hay respuestas automáticas. Cuando el asistente conteste algo, lo verás aquí con la hora.</p>
          ) : (
            filas.map((r) => <FilaRegistro key={r.id} registro={r} hoy={hoy} alReportar={() => setReportar(r)} />)
          )}
          <div className="w7-reg-pie">
            {registro.length > 4 && !todos ? (
              <button className="cl-btn cl-btn--texto" type="button" style={{ alignSelf: 'flex-start', padding: 0, minHeight: 32 }} onClick={() => setTodos(true)}>
                Ver más
              </button>
            ) : null}
            <p className="w7-pie">
              Si una respuesta automática está mal, escríbele al comprador desde la conversación. Puedes reportarla al equipo de Clover desde el menú de la respuesta.
            </p>
          </div>
        </div>
      </section>
      <AvisoBreve aviso={aviso} alCerrar={cerrarAviso} />
    </MarcoEscritorio>
  );
}

function FilaRegistro({ registro: r, hoy, alReportar }: { registro: RegistroAutomatico; hoy: string; alReportar: () => void }) {
  const tema = temaDeRegistro(r.pregunta, r.respuesta);
  const titulo = TEMAS_VISIBLES.find((t) => t.id === tema)?.titulo;
  const cuando = r.instante.slice(0, 10) === hoy ? formatearHora(r.instante) : `${formatearFecha(r.instante)} ${formatearHora(r.instante)}`;
  return (
    <article className="w7-reg-fila">
      <div className="w7-separa">
        <p>{r.pregunta}</p>
        <span className="w7-fila">
          <span className="w7-mono-pie">{cuando}</span>
          <MenuMas etiqueta="Más opciones de la respuesta" opciones={[{ texto: 'Reportar esta respuesta', alElegir: alReportar }]} />
        </span>
      </div>
      <div className="cl-burbuja cl-burbuja--automatica">
        <AutorAutomatica />
        <ConCifras texto={r.respuesta} />
      </div>
      <div className="w7-separa">
        {titulo ? <span className="cl-etiqueta">{titulo}</span> : <span />}
        <Link className="cl-btn cl-btn--texto" href="/mensajes">
          Ver conversación
        </Link>
      </div>
    </article>
  );
}

function DialogoReportar({ alCerrar, alEnviar }: { alCerrar: () => void; alEnviar: () => void }) {
  const [motivo, setMotivo] = useState('');
  const [detalle, setDetalle] = useState('');
  return (
    <Dialogo etiqueta="¿Qué tiene de malo?" alCerrar={alCerrar}>
      <h2 className="cl-h3">¿Qué tiene de malo?</h2>
      <fieldset className="w7-radios" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="cl-oculto">Motivo del reporte</legend>
        {['Dato equivocado', 'No debía contestar esto', 'Otro motivo'].map((m) => (
          <label key={m} className="cl-casilla w7-radio">
            <input type="radio" name="r28-motivo" checked={motivo === m} onChange={() => setMotivo(m)} />
            <span className="cl-casilla__texto">{m}</span>
          </label>
        ))}
      </fieldset>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="r28-detalle">
          Detalles (opcional)
        </label>
        <span className="cl-entrada w7-area">
          <textarea id="r28-detalle" style={{ height: 72 }} value={detalle} onChange={(e) => setDetalle(e.target.value)} />
        </span>
      </div>
      <div className="w-dialogo__botones">
        <button className="cl-btn cl-btn--secundario" type="button" onClick={alCerrar}>
          Cancelar
        </button>
        <button className="cl-btn" type="button" disabled={!motivo} onClick={alEnviar}>
          Enviar
        </button>
      </div>
    </Dialogo>
  );
}
