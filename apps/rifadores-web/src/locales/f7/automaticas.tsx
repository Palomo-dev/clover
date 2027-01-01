'use client';

/**
 * R28 · Respuestas automáticas. Ajustes: en qué rifas, cuándo, qué puede contestar y qué nunca contesta. Registro: cada
 * pregunta con lo que respondió el asistente, siempre marcado como inteligencia artificial.
 * `?estado=` cambios, activar, desactivado, error, salir, registro, registro-vacio, reportar, reportada, cargando,
 * error-carga y sin-rifas.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ErrorRepositorio,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  loteria,
  MOTIVOS_REPORTE_AUTOMATICA,
  sumarDias,
  type ConfiguracionAutomatica,
  type MotivoReporteAutomatica,
  type RespuestaAutomatica,
  type ReglasRifa,
  type Rifa,
  type Rifador,
  type TemaAutomatico,
} from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { AreaTexto, Boton, Campo, Icono, Segmentado } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { BarraAccion, Dialogo, Encabezado, EsqueletoLista, EstadoCentrado, MiniaturaPremio, useCelular } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { AvatarIA, Caja, Confirmar, ErrorPagina, MenuMas, Radios, cuandoCorto, selloDe, useAvisos, useEstable } from '@/locales/f7m/comun';
import { useVariante } from '@/locales/variante';
import { useSalirSinGuardar } from './comun';
import { cifrasDelGanador, disponibles, temaDeRegistro, unirConY } from './logica';

type Cuando = 'diez' | 'instante';
type Tema = Exclude<TemaAutomatico, 'pago'>;
type Temas = Record<Tema, boolean>;

interface Datos {
  reglas: ReglasRifa;
  rifador: Rifador;
}

const CIFRAS = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete'];

/** Los temas que se eligen, con un ejemplo de lo que diría. El pago por fuera nunca se contesta. */
const TEMAS: { id: Tema; titulo: string; corto: string; ejemplo: (r: Rifa, d: Datos) => string }[] = [
  {
    id: 'precio',
    titulo: 'Precio y cómo comprar',
    corto: 'Precio',
    ejemplo: (r) => `Cada boleto cuesta ${formatearPesos(r.precio)}. Quedan ${formatearCantidad(disponibles(r))} de ${formatearCantidad(r.boletos)}.`,
  },
  {
    id: 'fecha',
    titulo: 'Fecha y forma del sorteo',
    corto: 'Sorteo',
    ejemplo: (r, d) => {
      const n = cifrasDelGanador(r, d.reglas);
      return `Es el ${formatearFecha(r.fechaSorteo)} a las ${r.horaSorteo} con la ${loteria(r.loteria).nombre}. Gana quien tenga las últimas ${CIFRAS[n] ?? n} cifras del premio mayor.`;
    },
  },
  { id: 'premio', titulo: 'El premio', corto: 'El premio', ejemplo: (r) => `El premio es ${r.titulo}, con factura.` },
  { id: 'entrega', titulo: 'La entrega', corto: 'La entrega', ejemplo: (_, d) => `Se entrega en nuestra sede de ${d.rifador.ciudad}, con matrícula y SOAT. Coordinamos la fecha con quien gane.` },
  {
    id: 'autorizacion',
    titulo: 'Garantías de la rifa',
    corto: 'Garantías',
    ejemplo: (r) =>
      r.autorizacion
        ? `Tiene las 5 garantías. El número de autorización es ${r.autorizacion}.`
        : 'No tiene todavía autorización de operador. Clover verificó al rifador, revisó el premio y respalda la entrega.',
  },
  { id: 'ganador', titulo: 'Cómo se elige a quien gana', corto: 'El ganador', ejemplo: () => 'Clover le avisa a quien gana por la app y por correo. Nadie paga por recibir el premio.' },
];

const NUNCA = ['Pagos por fuera de Clover', 'Promesas de ganar', 'Datos personales', 'Quejas y devoluciones', 'Cuándo tendrá autorización la rifa'];
const MOTIVOS = Object.entries(MOTIVOS_REPORTE_AUTOMATICA).map(([valor, texto]) => ({ valor: valor as MotivoReporteAutomatica, texto }));

const soloTemas = (c: ConfiguracionAutomatica['temas']): Temas => ({ precio: c.precio, fecha: c.fecha, premio: c.premio, entrega: c.entrega, autorizacion: c.autorizacion, ganador: !!c.ganador });
const SIN_TEMAS: Temas = { precio: false, fecha: false, premio: false, entrega: false, autorizacion: false, ganador: false };

/** Los temas que esta fuente sabe contestar. «Ganador» solo existe en el servidor; «El premio», solo en el ejemplo. */
const temasDe = (c: ConfiguracionAutomatica | undefined) => TEMAS.filter((t) => (c?.temasDisponibles ? c.temasDisponibles.includes(t.id) : t.id !== 'ganador'));

interface RifaConfig {
  rifa: Rifa;
  config: ConfiguracionAutomatica;
}

const TITULO = 'Respuestas automáticas';
const celular = { atras: '/mensajes' };

export function PantallaAutomaticas() {
  const variante = useVariante();
  const esCelular = useCelular();
  /** En celular el título va en la página, debajo del círculo de volver. */
  const titulo = esCelular ? <Encabezado titulo={TITULO} /> : null;
  const carga = useDatos(async (r) => {
    const [todas, reglas, rifador, sesion] = await Promise.all([r.listarRifas(), r.obtenerReglas(), r.obtenerRifador(), r.obtenerSesion()]);
    const enVenta = todas.filter((x) => x.estado === 'En venta');
    const [rifas, registro] = await Promise.all([
      Promise.all(
        enVenta.map(async (rifa): Promise<RifaConfig> => {
          const config = await r.obtenerAutomaticas(rifa.id);
          // La configuración de otra rifa sirve de punto de partida, pero apagada.
          return { rifa, config: config.rifaId === rifa.id ? config : { ...config, rifaId: rifa.id, activa: false } };
        }),
      ),
      r.listarRespuestasAutomaticas(),
    ]);
    return { titulos: Object.fromEntries(todas.map((x) => [x.id, x.titulo])), rifas, reglas, rifador, hoy: sesion?.hoy ?? '', registro };
  }, []);

  if (variante === 'cargando' || carga.estado === 'cargando') {
    return (
      <Marco activo="automaticas" {...(esCelular ? {} : { titulo: TITULO })} sinBarra="celular" claseContenido="rw-cta" celular={celular}>
        {titulo}
        <div className="rw-auto" role="status">
          <span className="cl-solo-lector">Cargando tus respuestas automáticas…</span>
          <div className="rw-auto__dos">
            <EsqueletoLista filas={3} />
            <EsqueletoLista filas={5} />
          </div>
        </div>
      </Marco>
    );
  }
  if (variante === 'error-carga' || carga.estado === 'error') {
    return (
      <Marco activo="automaticas" sinBarra="celular" claseContenido="rw-cta" celular={celular}>
        {titulo}
        <ErrorPagina
          titulo={esCelular ? 'No pudimos cargar tus respuestas' : 'No pudimos cargar tus respuestas automáticas'}
          texto="Siguen funcionando como las dejaste. Revisa tu conexión y vuelve a intentar."
          nivel={esCelular ? 2 : 1}
          alReintentar={carga.recargar}
        />
      </Marco>
    );
  }
  const d = carga.datos;
  if (!d.rifas.length || variante === 'sin-rifas') {
    return (
      <Marco activo="automaticas" sinBarra="celular" claseContenido="rw-cta" celular={celular}>
        {titulo}
        <EstadoCentrado
          icono={esCelular ? 'automatica' : 'mensajes'}
          nivel={esCelular ? 2 : 1}
          titulo="Todavía no hay nada que contestar"
          texto="Cuando tengas una rifa en venta, el asistente puede contestar las preguntas repetidas."
          acciones={
            <Boton href="/rifas" comoEnlace={Link}>
              Ver mis rifas
            </Boton>
          }
        />
      </Marco>
    );
  }
  return <Formulario key={variante} variante={variante} {...d} />;
}

/** Con qué abre cada variante. */
function semilla(variante: string, rifas: RifaConfig[]) {
  const principal = rifas.find((r) => r.config.activa) ?? rifas[0];
  const apagadas = variante === 'activar' || variante === 'desactivado';
  const base = {
    activas: apagadas ? [] : rifas.filter((r) => r.config.activa).map((r) => r.rifa.id),
    cuando: (principal?.config.modo === 'al_instante' ? 'instante' : 'diez') as Cuando,
    temas: principal ? soloTemas(principal.config.temas) : SIN_TEMAS,
  };
  const editada = { ...base };
  if (variante === 'cambios' || variante === 'salir') {
    editada.activas = rifas.map((r) => r.rifa.id);
    editada.cuando = 'instante';
    editada.temas = { ...base.temas, entrega: true };
  }
  if (variante === 'activar') editada.activas = rifas.slice(0, 1).map((r) => r.rifa.id);
  if (variante === 'error') editada.temas = SIN_TEMAS;
  return { base, editada };
}

function Formulario({ variante, rifas, reglas, rifador, hoy, registro, titulos }: { variante: string; rifas: RifaConfig[]; reglas: ReglasRifa; rifador: Rifador; hoy: string; registro: RespuestaAutomatica[]; titulos: Record<string, string> }) {
  const repo = useRepositorio();
  const esCelular = useCelular();
  const [inicial] = useState(() => semilla(variante, rifas));
  const [base, setBase] = useState(inicial.base);
  const [ahora, setAhora] = useState(inicial.editada);
  const [vista, setVista] = useState<'ajustes' | 'registro'>(/^(registro|report)/.test(variante) ? 'registro' : 'ajustes');
  const [encender, setEncender] = useState(variante === 'activar');
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const avisos = useAvisos();

  const temas = temasDe(rifas[0]?.config);
  const elegidos = temas.filter((t) => ahora.temas[t.id]);
  const sinTemas = ahora.activas.length > 0 && elegidos.length === 0;
  const conCambios =
    ahora.cuando !== base.cuando || temas.some((t) => ahora.temas[t.id] !== base.temas[t.id]) || rifas.some(({ rifa }) => ahora.activas.includes(rifa.id) !== base.activas.includes(rifa.id));
  const primeraVez = base.activas.length === 0 && ahora.activas.length > 0;
  const salir = useSalirSinGuardar(conCambios);
  const muestra = rifas.find((r) => ahora.activas.includes(r.rifa.id)) ?? rifas[0];
  /** Con la API, lo que de verdad contestaría; con el ejemplo, una frase armada con la rifa. */
  const dice = (t: (typeof temas)[number]) => (!muestra ? '' : repo.origen === 'api' ? (muestra.config.ejemplos?.[t.id] ?? '') : t.ejemplo(muestra.rifa, { reglas, rifador }));

  const guardar = async () => {
    setEncender(false);
    setGuardando(true);
    setFallo(false);
    try {
      // Las apagadas primero: la última que se guarda queda encendida.
      const orden = [...rifas].sort((a, b) => Number(ahora.activas.includes(a.rifa.id)) - Number(ahora.activas.includes(b.rifa.id)));
      for (const { rifa, config } of orden) {
        await repo.guardarAutomaticas({ ...config, rifaId: rifa.id, activa: ahora.activas.includes(rifa.id), modo: ahora.cuando === 'instante' ? 'al_instante' : 'espera', temas: { ...config.temas, ...ahora.temas } });
      }
      setBase(ahora);
      return true;
    } catch {
      setFallo(true);
      return false;
    } finally {
      setGuardando(false);
    }
  };
  const guardarYAvisar = async () => {
    if (await guardar()) avisos.mostrar('Guardamos los cambios.');
  };
  const pedirGuardar = () => {
    if (primeraVez) setEncender(true);
    else void guardarYAvisar();
  };

  return (
    <Marco
      activo="automaticas"
      {...(esCelular ? {} : { titulo: TITULO })}
      sinBarra="celular"
      claseContenido="rw-cta"
      celular={celular}
      capas={
        <>
          {encender ? <DialogoEncender cuando={ahora.cuando} rifas={rifas.filter((r) => ahora.activas.includes(r.rifa.id)).map((r) => r.rifa.titulo)} temas={elegidos.map((t) => t.titulo.toLowerCase())} alSi={() => void guardarYAvisar()} alNo={() => setEncender(false)} /> : null}
          {salir.destino !== null || variante === 'salir' ? (
            <SalirSinGuardar
              abiertoDeEntrada={salir.destino === null}
              puedeGuardar={!sinTemas && !primeraVez}
              ocupado={guardando}
              alGuardar={async () => {
                if (await guardar()) salir.salir();
                else salir.quedarse();
              }}
              alSalir={salir.salir}
              alQuedarse={salir.quedarse}
            />
          ) : null}
        </>
      }
    >
      {esCelular ? <Encabezado titulo={TITULO} /> : null}
      <div className="rw-auto">
        <p className="rw-auto__intro">
          <AvatarIA lado={32} />
          <span>El asistente contesta por ti las preguntas repetidas. Cada una llega marcada como «Respuesta automática» y como inteligencia artificial.</span>
        </p>
        <Segmentado
          className="rw-auto__vistas"
          etiqueta="Ajustes o registro"
          activa={vista}
          alCambiar={(v) => setVista(v as 'ajustes' | 'registro')}
          opciones={[
            { clave: 'ajustes', etiqueta: 'Ajustes' },
            { clave: 'registro', etiqueta: 'Registro' },
          ]}
        />
        {vista === 'ajustes' ? (
          <div className="rw-auto__dos">
            <div className="rw-auto__pila">
              <section aria-labelledby="r28-rifas">
                <h2 id="r28-rifas">En qué rifas</h2>
                <ul className="rw-m-lista">
                  {rifas.map(({ rifa }) => (
                    <li key={rifa.id}>
                      <label>
                        <MiniaturaPremio premio={rifa.premio} tono="pino" className="rw-auto__foto" />
                        <span>
                          <b>{rifa.titulo}</b>
                          <small>{esCelular && rifa.autorizacion ? `${selloDe(rifa)} · ${rifa.autorizacion}` : selloDe(rifa)}</small>
                        </span>
                        <input
                          type="checkbox"
                          role="switch"
                          className="cl-interruptor"
                          aria-label={`Respuestas automáticas en ${rifa.titulo}`}
                          checked={ahora.activas.includes(rifa.id)}
                          onChange={(e) => {
                            const si = e.target.checked;
                            setAhora((x) => ({ ...x, activas: si ? [...x.activas, rifa.id] : x.activas.filter((id) => id !== rifa.id) }));
                          }}
                        />
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
              <section aria-labelledby="r28-cuando">
                <h2 id="r28-cuando">Cuándo contesta</h2>
                <div className="rw-m-lista">
                  <Radios
                    etiqueta="Cuándo contesta"
                    valor={ahora.cuando}
                    alCambiar={(cuando) => setAhora((x) => ({ ...x, cuando }))}
                    opciones={[
                      { valor: 'diez', texto: 'A los 10 minutos', apoyo: 'Si contestas tú antes, el asistente no responde' },
                      { valor: 'instante', texto: 'Al instante', apoyo: 'Contesta apenas preguntan' },
                    ]}
                  />
                </div>
              </section>
              {(conCambios || fallo) && !esCelular ? (
                <div className="rw-auto__guardar">
                  {fallo ? (
                    <p className="rw-auto__fallo" role="alert">
                      <Icono nombre="alerta" tamano={20} />
                      No pudimos guardar. Tus respuestas siguen como estaban.
                    </p>
                  ) : (
                    <p className="rw-m-apoyo" role="status">
                      {sinTemas ? 'Elige al menos un tema para guardar.' : 'Tienes cambios sin guardar.'}
                    </p>
                  )}
                  <Boton onClick={pedirGuardar} deshabilitado={sinTemas} cargando={guardando}>
                    {fallo ? 'Reintentar' : 'Guardar'}
                  </Boton>
                </div>
              ) : null}
            </div>
            <div className="rw-auto__pila">
              <section aria-labelledby="r28-temas">
                <h2 id="r28-temas">Qué puede contestar</h2>
                {sinTemas ? (
                  <p className="rw-auto__fallo" id="r28-temas-error" role="alert">
                    <Icono nombre="alerta" tamano={16} />
                    Elige al menos un tema.
                  </p>
                ) : null}
                <ul className="rw-m-lista rw-m-lista--casillas" role="group" aria-labelledby="r28-temas" aria-describedby={sinTemas ? 'r28-temas-error' : undefined}>
                  {temas.map((t) => (
                    <li key={t.id}>
                      <label>
                        <span>
                          <b>{t.titulo}</b>
                          {dice(t) ? <small>«{dice(t)}»</small> : null}
                        </span>
                        <input
                          type="checkbox"
                          className="rw-casilla"
                          checked={ahora.temas[t.id]}
                          aria-invalid={sinTemas || undefined}
                          onChange={(e) => {
                            const si = e.target.checked;
                            setAhora((x) => ({ ...x, temas: { ...x.temas, [t.id]: si } }));
                          }}
                        />
                      </label>
                    </li>
                  ))}
                </ul>
                <p className="rw-m-apoyo">Usa solo los datos de la rifa. Si no los tiene, te pasa la pregunta.</p>
              </section>
              <section aria-labelledby="r28-nunca">
                <h2 id="r28-nunca">Nunca contesta</h2>
                <ul className="rw-m-lista">
                  {NUNCA.map((n) => (
                    <li key={n}>
                      <div>
                        <Caja icono="ojo-tachado" lado={44} />
                        <span>
                          <b>{n}</b>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="rw-m-apoyo">Si le preguntan algo de esto, le dice al comprador que te pasó la pregunta y te avisa.</p>
              </section>
            </div>
          </div>
        ) : (
          <Registro variante={variante} filas={variante === 'registro-vacio' ? [] : registro} titulos={titulos} hoy={hoy} avisar={(t) => avisos.mostrar(t)} />
        )}
      </div>
      {esCelular && (conCambios || fallo) && vista === 'ajustes' ? (
        <BarraAccion
          etiqueta="Guardar los cambios"
          accion={
            <Boton bloque onClick={pedirGuardar} deshabilitado={sinTemas} cargando={guardando}>
              {fallo ? 'Reintentar' : 'Guardar'}
            </Boton>
          }
        >
          <p className="rw-m-accion-nota" role="status">
            {fallo && !sinTemas ? (
              <span className="rw-auto__fallo" role="alert">
                No pudimos guardar. Tus respuestas siguen como estaban.
              </span>
            ) : sinTemas ? (
              'Elige al menos un tema para guardar.'
            ) : (
              'Tienes cambios sin guardar.'
            )}
          </p>
        </BarraAccion>
      ) : null}
      {avisos.dibujo}
    </Marco>
  );
}

// ---------------------------------------------------------------- Diálogos

function DialogoEncender({ cuando, rifas, temas, alSi, alNo }: { cuando: Cuando; rifas: string[]; temas: string[]; alSi: () => void; alNo: () => void }) {
  const filas: [NombreIcono, string, string][] = [
    ['mensajes', 'Tus compradores sabrán que es IA', 'Cada respuesta lo dice'],
    cuando === 'diez' ? ['reloj', 'Tú tienes 10 minutos primero', 'Si contestas antes, no responde'] : ['reloj', 'Contesta al instante', 'Puedes seguir tú la conversación'],
    ['ojo', 'Todo queda en el registro', 'Puedes corregir cualquier respuesta'],
  ];
  return (
    <Confirmar titulo="Antes de encenderlas" si="Encender" no="Ahora no" compra hoja alSi={alSi} alNo={alNo}>
      <ul className="rw-ia-como rw-auto__antes">
        {filas.map(([icono, titulo, texto]) => (
          <li key={titulo}>
            <Caja icono={icono} lado={44} />
            <div>
              <h3>{titulo}</h3>
              <p>{texto}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="rw-m-apoyo">
        Contesta en {unirConY(rifas)}: {unirConY(temas)}.
      </p>
    </Confirmar>
  );
}

function SalirSinGuardar({ abiertoDeEntrada, puedeGuardar, ocupado, alGuardar, alSalir, alQuedarse }: { abiertoDeEntrada: boolean; puedeGuardar: boolean; ocupado: boolean; alGuardar: () => void; alSalir: () => void; alQuedarse: () => void }) {
  const [abierto, setAbierto] = useState(true);
  const cerrar = useEstable(() => {
    if (abiertoDeEntrada) setAbierto(false);
    alQuedarse();
  });
  if (abiertoDeEntrada && !abierto) return null;
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      titulo="¿Salir sin guardar?"
      className="rw-cta-centro"
      pie={
        <>
          <Boton variante="destructivo" onClick={abiertoDeEntrada ? cerrar : alSalir}>
            Salir sin guardar
          </Boton>
          {puedeGuardar ? (
            <Boton onClick={alGuardar} cargando={ocupado}>
              Guardar y salir
            </Boton>
          ) : (
            <Boton onClick={cerrar}>Seguir editando</Boton>
          )}
        </>
      }
    >
      <p>Lo que cambiaste se pierde. Tus respuestas automáticas siguen como estaban.</p>
    </Dialogo>
  );
}

// ---------------------------------------------------------------- Registro

function Registro({ variante, filas, titulos, hoy, avisar }: { variante: string; filas: RespuestaAutomatica[]; titulos: Record<string, string>; hoy: string; avisar: (t: string) => void }) {
  const router = useRouter();
  const esCelular = useCelular();
  const repo = useRepositorio();
  const [enviando, setEnviando] = useState(false);
  const [falla, setFalla] = useState('');
  const [todas, setTodas] = useState(false);
  const [reportar, setReportar] = useState<RespuestaAutomatica | null>(variante === 'reportar' ? (filas[0] ?? null) : null);
  const [reportadas, setReportadas] = useState<string[]>(variante === 'reportada' && filas[0] ? [filas[0].id] : []);
  const [motivo, setMotivo] = useState<MotivoReporteAutomatica>('dato_equivocado');
  const [detalle, setDetalle] = useState('');
  const cerrar = useEstable(() => {
    setReportar(null);
    setFalla('');
  });
  const enviarReporte = async (r: RespuestaAutomatica) => {
    setEnviando(true);
    setFalla('');
    try {
      await repo.reportarRespuestaAutomatica(r.id, motivo, detalle);
      setReportadas((x) => [...x, r.id]);
      setReportar(null);
      setDetalle('');
      setMotivo('dato_equivocado');
      avisar('Gracias. Revisamos esa respuesta.');
    } catch (e) {
      setFalla(e instanceof ErrorRepositorio && e.codigoApi && e.codigo !== 'red' ? e.message : 'No pudimos enviar el reporte. Inténtalo de nuevo.');
    }
    setEnviando(false);
  };

  if (!filas.length) return <EstadoCentrado nivel={2} icono="mensajes" titulo="Aún no ha contestado nada" texto="Aquí verás cada pregunta y lo que respondió el asistente." />;

  const desde = hoy ? sumarDias(hoy, -6) : '';
  const recientes = filas.filter((r) => r.instante.slice(0, 10) >= desde);
  const sinRespuesta = recientes.filter((r) => !r.respuesta).length;
  const deEntrada = esCelular ? 10 : 4;
  const visibles = todas ? filas : filas.slice(0, deEntrada);
  return (
    <div className="rw-auto__registro">
      <dl className="rw-auto__cifras">
        <div>
          <dt>Contestó</dt>
          <dd>{recientes.length - sinRespuesta}</dd>
        </div>
        <div>
          <dt>Te pasó</dt>
          <dd>{sinRespuesta}</dd>
        </div>
        <div>
          <dt>Últimos</dt>
          <dd>7 días</dd>
        </div>
      </dl>
      <ul>
        {visibles.map((r) => {
          const tema = r.tema ?? TEMAS.find((t) => t.id === temaDeRegistro(r.pregunta, r.respuesta))?.corto;
          const rifa = titulos[r.rifaId];
          const chat = r.conversacionId ? `/mensajes/${encodeURIComponent(r.conversacionId)}` : '/mensajes';
          const reportada = r.reportada || reportadas.includes(r.id);
          const cuando = cuandoCorto(r.instante, hoy);
          const hora = formatearHora(r.instante);
          return (
            <li key={r.id}>
              <header>
                <span>{cuando === hora ? `Hoy, ${hora}` : `${cuando}, ${hora}`}</span>
                <MenuMas
                  etiqueta={`Opciones de la respuesta a «${r.pregunta}»`}
                  titulo={esCelular && !r.respuesta ? 'Esta pregunta' : 'Esta respuesta'}
                  variante="normal"
                  filas={[
                    { icono: 'mensajes', texto: 'Ver la conversación', href: chat },
                    { icono: 'editar', texto: 'Responder yo', href: chat },
                    ...(r.puedesReportarla && !reportada ? [{ icono: esCelular ? ('alerta' as const) : ('reportar' as const), texto: 'Reportar esta respuesta', alElegir: () => setReportar(r) }] : []),
                  ]}
                />
              </header>
              <h3>{r.pregunta}</h3>
              {r.respuesta ? (
                <p>
                  <AvatarIA lado={20} />
                  <span>
                    <span className="cl-solo-lector">Respuesta automática, inteligencia artificial: </span>
                    {r.respuesta}
                  </span>
                </p>
              ) : (
                <>
                  <span className="rw-m-pildora">
                    <Icono nombre="perfil" tamano={16} />
                    {r.estadoTexto}
                  </span>
                  {esCelular && r.porQue ? <span className="rw-auto__porque">{r.porQue}</span> : null}
                  <Boton compacto onClick={() => router.push(chat)}>
                    Responder
                  </Boton>
                </>
              )}
              <small>{reportada ? 'Reportada · la revisa el equipo de Clover' : [tema, rifa].filter(Boolean).join(' · ')}</small>
            </li>
          );
        })}
      </ul>
      {filas.length > deEntrada && !todas ? (
        <Boton variante="secundario" onClick={() => setTodas(true)}>
          Ver más
        </Boton>
      ) : null}
      {esCelular ? null : <p className="rw-m-apoyo">Si una respuesta está mal, escríbele al comprador desde la conversación y repórtala desde su menú.</p>}
      {reportar ? (
        <Dialogo
          abierto
          alCerrar={cerrar}
          titulo="¿Qué estuvo mal?"
          pie={
            <Boton cargando={enviando} onClick={() => void enviarReporte(reportar)}>
              Enviar el reporte
            </Boton>
          }
        >
          <Radios etiqueta="¿Qué estuvo mal?" valor={motivo} alCambiar={setMotivo} opciones={MOTIVOS} />
          {falla ? (
            <p className="cl-campo__error" role="alert">
              <Icono nombre="alerta" tamano={16} />
              {falla}
            </p>
          ) : null}
          <div className="rw-m-detalles">
            <Campo etiqueta="Cuéntanos más, si quieres">
              <AreaTexto valor={detalle} alCambiar={setDetalle} filas={3} placeholder="Por ejemplo: el SOAT sí está incluido" />
            </Campo>
          </div>
        </Dialogo>
      ) : null}
    </div>
  );
}
