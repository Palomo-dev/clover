'use client';

/** Historial · Soporte: asistente, casos, respuestas rápidas y tu cuenta; escribir un mensaje y ver un caso. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useState } from 'react';
import { ErrorRepositorio, formatearFecha, formatearHora, MAX_ADJUNTOS_CASO, MIN_DESCRIPCION_CASO, type CasoSoporte, type DetalleCaso } from '@clover/datos-rifadores';
import { AreaTexto, Boton, Burbuja, Campo, Chat, Chip, Chips, DiaChat, ElementoLista, Icono, Lista, Logo, Redactar, Selector } from '@clover/ui-web';
import { descargar } from '@/datos/descargas';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Cargando, Dialogo, EsqueletoLista, EstadoCentrado, EstadoErrorCarga, useCelular } from '@/locales/kit';
import { Confirmar, MenuMas, diaCorto, useAlFinal, useAvisos, type FilaMas } from '@/locales/f7m/comun';
import { DialogoCerrarSesion } from '@/locales/marco/cerrar-sesion';
import { DialogoDatosPersonales, DialogoTerminos } from '@/locales/marco/legales';
import { MarcoHistorial } from '../celular/historial';
import { CasoApp, EscribirApp } from '../celular/historial-soporte';
import { ErrorApp, EstadoApp, SiluetaApp } from '../celular/piezas';
import { ListaCapturas, useCapturas } from './capturas';
import { HORARIO, hoyIso, MAX_MENSAJE, RESPUESTAS, rutaVista, TEMAS, type DatosHistorial, type Respuesta } from './datos';

const VISIBLES = 3;

/** El motivo del servidor si lo dio; si no hubo red, el de la app. */
const porQue = (e: unknown, siNo: string) => (e instanceof ErrorRepositorio && e.codigo !== 'red' ? e.message : siNo);

function ListaCasos({ casos, activo }: { casos: readonly CasoSoporte[]; activo?: string }) {
  return (
    <ul className="rw-tarjeta rw-his-lista" aria-label="Tus casos">
      {casos.map((c) => (
        <li key={c.id}>
          <Link className="rw-his-fila rw-his-fila--doc" href={rutaVista('caso', { caso: c.id })} aria-current={activo === c.id ? 'page' : undefined}>
            <span className="cl-icono-caja">
              <Icono nombre="mensajes" />
            </span>
            <span>
              <b>{c.asunto}</b>
              <small>
                Caso {c.id} · {c.estado} · {formatearFecha(c.fecha)}
              </small>
            </span>
            <Icono nombre="adelante" tamano={20} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Asistente y casos: lo que va debajo de las pestañas. */
export function SeccionSoporte({ d }: { d: DatosHistorial }) {
  const [todos, setTodos] = useState(false);
  const { casos } = d;
  return (
    <>
      <p>Te respondemos {HORARIO}, hora de Bogotá.</p>
      <Link className="rw-tarjeta rw-his-fila rw-his-asistente" href="/asistente">
        <span className="rw-his-asistente__logo" aria-hidden>
          <Logo variante="simbolo_negativo_sinfondo" alto={28} alt="" />
        </span>
        <span>
          <b>Asistente de Clover</b>
          <small>Inteligencia artificial · responde al instante</small>
        </span>
        <Icono nombre="adelante" tamano={20} />
      </Link>
      <section aria-labelledby="his-casos">
        <h2 className="rw-his-titulo" id="his-casos">
          Tus casos
        </h2>
        {casos.length > 0 ? <ListaCasos casos={todos ? casos : casos.slice(0, VISIBLES)} /> : <p className="rw-his-nota">Aquí quedan las conversaciones con Soporte.</p>}
        {casos.length > VISIBLES && !todos && (
          <button type="button" className="cl-enlace rw-his-mas" onClick={() => setTodos(true)}>
            Ver todos los casos
          </button>
        )}
      </section>
      <Boton href={rutaVista('escribir')} comoEnlace={Link} className="rw-his-escribir">
        Escribir a Soporte
      </Boton>
    </>
  );
}

type Capa = 'terminos' | 'datos' | 'salir' | null;

/** Respuestas rápidas y la cuenta: la columna de la derecha. */
export function LadoSoporte({ d, abrirPrimera }: { d: DatosHistorial; abrirPrimera?: boolean }) {
  const [respuesta, setRespuesta] = useState<Respuesta | null>(abrirPrimera ? (RESPUESTAS[0] ?? null) : null);
  const [capa, setCapa] = useState<Capa>(null);
  const cerrar = () => setCapa(null);
  const banco = d.rifador.cuentaBancaria;
  return (
    <>
      <section aria-labelledby="his-respuestas">
        <h2 className="rw-his-titulo" id="his-respuestas">
          Respuestas rápidas
        </h2>
        <Lista sinLineaFinal className="rw-tarjeta rw-his-menu">
          {RESPUESTAS.map((r) => (
            <ElementoLista key={r.pregunta} icono={r.icono} titulo={r.pregunta} alPresionar={() => setRespuesta(r)} />
          ))}
          <ElementoLista icono="documento" titulo="Reglas de las rifas" href="/reglas" comoEnlace={Link} />
          <ElementoLista icono="tarjeta" titulo="Cómo se calcula tu liquidación" href="/asistente" comoEnlace={Link} />
          <ElementoLista icono="info" titulo="Preguntas frecuentes" href="/preguntas-frecuentes" comoEnlace={Link} />
        </Lista>
      </section>
      <section aria-labelledby="his-cuenta">
        <h2 className="rw-his-titulo" id="his-cuenta">
          Tu cuenta
        </h2>
        <Lista sinLineaFinal className="rw-tarjeta rw-his-menu">
          <ElementoLista icono="empresa" titulo="Datos de la empresa" href="/perfil" comoEnlace={Link} />
          <ElementoLista icono="banco" titulo="Datos bancarios" {...(banco ? { detalle: `Cuenta terminada en ${banco.terminaEn}` } : {})} href="/cuenta/banco" comoEnlace={Link} />
          <ElementoLista icono="notificaciones" titulo="Notificaciones" href="/perfil/notificaciones" comoEnlace={Link} />
          <ElementoLista icono="factura" titulo="Términos y condiciones" alPresionar={() => setCapa('terminos')} />
          <ElementoLista icono="candado" titulo="Tratamiento de datos personales" alPresionar={() => setCapa('datos')} />
          <ElementoLista icono="salir" titulo="Cerrar sesión" alPresionar={() => setCapa('salir')} />
        </Lista>
      </section>
      <Dialogo
        abierto={respuesta !== null}
        alCerrar={() => setRespuesta(null)}
        titulo={respuesta?.titulo ?? ''}
        ancho={600}
        pie={
          <>
            <Boton variante="secundario" href={rutaVista('escribir')} comoEnlace={Link}>
              Escribir a Soporte
            </Boton>
            <Boton onClick={() => setRespuesta(null)}>Entendido</Boton>
          </>
        }
      >
        <p>{respuesta?.texto}</p>
        <p className="rw-his-nota">{respuesta?.nota}</p>
      </Dialogo>
      <DialogoTerminos abierto={capa === 'terminos'} alCerrar={cerrar} />
      <DialogoDatosPersonales abierto={capa === 'datos'} alCerrar={cerrar} />
      <DialogoCerrarSesion abierto={capa === 'salir'} alCerrar={cerrar} />
    </>
  );
}

// ---------------------------------------------------------------- Escribir

const NINGUNA = 'Ninguna en especial';

export function EscribirSoporte({ d, muestra, pedido }: { d: DatosHistorial; muestra?: boolean; /** El tema con el que se abre. */ pedido?: string | null }) {
  const celular = useCelular();
  const repo = useRepositorio();
  const router = useRouter();
  const enVenta = d.rifas.filter((r) => r.estado === 'En venta').map((r) => r.titulo);
  const [tema, setTema] = useState<string>(TEMAS.find((t) => t === pedido) ?? 'Mi plata');
  const [rifa, setRifa] = useState(enVenta[0] ?? NINGUNA);
  const [texto, setTexto] = useState(muestra ? 'La comisión que aparece en la liquidación no coincide con lo que pagué.' : '');
  const capturas = useCapturas();
  const [error, setError] = useState<string | null>(null);
  const [corto, setCorto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const opciones = [...new Set([...enVenta, ...d.historial.map((r) => r.titulo), NINGUNA])].map((t) => ({ valor: t, etiqueta: t }));
  const largo = texto.trim().length;
  const sobra = texto.length - MAX_MENSAJE;
  const falta = corto && largo < MIN_DESCRIPCION_CASO;

  const enviar = async () => {
    if (!largo || sobra > 0 || enviando) return;
    if (largo < MIN_DESCRIPCION_CASO) {
      setCorto(true);
      return;
    }
    const rifaId = d.rifas.find((r) => r.titulo === rifa)?.id ?? d.historial.find((r) => r.titulo === rifa)?.id;
    setError(null);
    setEnviando(true);
    try {
      const caso = await repo.abrirCasoConCapturas({ tema, texto: texto.trim(), capturas: capturas.archivos, ...(rifaId ? { rifaId } : {}) });
      router.replace(rutaVista('enviado', { caso: caso.id }));
    } catch (e) {
      setError(porQue(e, 'No pudimos enviarlo. Lo que escribiste sigue en esta página.'));
      setEnviando(false);
    }
  };
  const problema = sobra > 0 ? `Te pasaste por ${sobra} letras.` : falta ? `Cuéntanos un poco más: mínimo ${MIN_DESCRIPCION_CASO} letras.` : undefined;
  if (celular) {
    // Como en la app: también las que están en revisión o ya sorteadas, no solo las que se venden.
    const todas = [...new Set([...d.rifas.filter((r) => r.estado !== 'Borrador').map((r) => r.titulo), ...d.historial.map((r) => r.titulo), NINGUNA])].map((t) => ({ valor: t, etiqueta: t }));
    return <EscribirApp tema={tema} alTema={setTema} rifas={todas} rifa={rifa} alRifa={setRifa} texto={texto} alTexto={setTexto} problema={problema} capturas={capturas} error={error} enviando={enviando} puede={largo > 0 && sobra <= 0} alEnviar={() => void enviar()} />;
  }
  return (
    <form
      className="rw-his-ancho rw-his-ancho--700 rw-his-form"
      onSubmit={(e) => {
        e.preventDefault();
        void enviar();
      }}
    >
      <div>
        <p className="cl-campo__etiqueta" id="his-tema">
          Sobre qué
        </p>
        <Chips etiqueta="Sobre qué">
          {TEMAS.map((t) => (
            <Chip key={t} seleccionado={tema === t} alPresionar={() => setTema(t)}>
              {t}
            </Chip>
          ))}
        </Chips>
      </div>
      <Campo etiqueta="Rifa">
        <Selector opciones={opciones} valor={rifa} alCambiar={setRifa} />
      </Campo>
      <div>
        <Campo etiqueta="Cuéntanos qué pasó" {...(problema ? { error: problema } : {})}>
          <AreaTexto filas={4} valor={texto} alCambiar={setTexto} />
        </Campo>
        <p className="rw-his-cuenta">{texto.length} de 1.000</p>
      </div>
      <ListaCapturas de={capturas} />
      {capturas.quedan > 0 ? (
        <Boton variante="secundario" compacto icono="imagen" type="button" onClick={capturas.elegir}>
          {capturas.archivos.length ? 'Agregar otra captura' : 'Agregar una captura'}
        </Boton>
      ) : (
        <p className="rw-his-nota">Puedes enviar hasta {MAX_ADJUNTOS_CASO} capturas.</p>
      )}
      {error && (
        <p className="cl-campo__error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          {error}
        </p>
      )}
      <Boton type="submit" cargando={enviando} deshabilitado={!largo || sobra > 0} className="rw-his-enviar">
        Enviar
      </Boton>
      <p className="rw-his-nota">Te respondemos {HORARIO}.</p>
    </form>
  );
}

export function MensajeEnviado({ caso, casos }: { caso: string; casos: readonly CasoSoporte[] }) {
  const antes = casos.find((c) => c.id === caso)?.respuestaAntesDe;
  return (
    <EstadoCentrado
      icono="check"
      titulo="Recibimos tu mensaje"
      texto={`Caso ${caso}. Te respondemos aquí y por correo, ${antes ? `máximo el ${formatearFecha(antes)} a las ${formatearHora(antes)}` : HORARIO}.`}
      acciones={
        <>
          <Boton href={rutaVista('caso', { caso })} comoEnlace={Link}>
            Ver el caso
          </Boton>
          <Boton variante="secundario" href="/historial?seccion=soporte" comoEnlace={Link}>
            Volver
          </Boton>
        </>
      }
    />
  );
}

// ---------------------------------------------------------------- Un caso

const conCapturas = (n: number) => (n === 1 ? 'Con 1 captura' : `Con ${n} capturas`);

export function CasoSoporteVista({ d, id }: { d: DatosHistorial; id: string }) {
  const celular = useCelular();
  const elegido = id || (d.casos[0]?.id ?? '');
  /** El caso abierto como está ahora: en la lista se ve igual que en la conversación. */
  const [leido, setLeido] = useState<DetalleCaso | null>(null);
  const carga = useDatos((r): Promise<DetalleCaso | null> => (elegido ? r.obtenerCaso(elegido).catch((e: unknown) => (e instanceof ErrorRepositorio && e.codigo === 'no-encontrado' ? null : Promise.reject(e))) : Promise.resolve(null)), [elegido]);
  if (celular) {
    if (carga.estado === 'listo' && carga.datos) return <Conversacion key={elegido} inicial={carga.datos} alLeer={setLeido} />;
    return (
      <MarcoHistorial soporte atras="/historial?seccion=soporte">
        {carga.estado === 'error' ? (
          <ErrorApp titulo="No pudimos cargar el caso" alReintentar={carga.recargar} />
        ) : carga.estado === 'listo' ? (
          <EstadoApp icono="mensajes" titulo="No encontramos ese caso" texto="Tus casos están en Soporte." acciones={<Boton href="/historial?seccion=soporte" comoEnlace={Link}>Ver mis casos</Boton>} />
        ) : (
          <SiluetaApp etiqueta="Cargando el caso" bloque={0} seguida filas={2} />
        )}
      </MarcoHistorial>
    );
  }
  if (carga.estado === 'listo' && !carga.datos)
    return (
      <EstadoCentrado
        nivel={2}
        icono="mensajes"
        titulo="No encontramos ese caso"
        texto="Tus casos están en Soporte."
        acciones={
          <Boton href="/historial?seccion=soporte" comoEnlace={Link}>
            Ver mis casos
          </Boton>
        }
      />
    );
  return (
    <div className="rw-his-caso">
      <div className="rw-his-caso__lista">
        <h2 className="rw-his-titulo">Tus casos</h2>
        <ListaCasos casos={d.casos.map((c) => (c.id === leido?.id ? leido : c))} activo={elegido} />
      </div>
      {carga.estado === 'listo' && carga.datos ? (
        <Conversacion key={elegido} inicial={carga.datos} alLeer={setLeido} />
      ) : (
        <section aria-label="Conversación con Soporte">
          {carga.estado === 'error' ? (
            <EstadoErrorCarga nivel={2} titulo="No pudimos cargar el caso" alReintentar={carga.recargar} />
          ) : (
            <Cargando etiqueta="Cargando el caso">
              <EsqueletoLista filas={4} />
            </Cargando>
          )}
        </section>
      )}
    </div>
  );
}

function Conversacion({ inicial, alLeer }: { inicial: DetalleCaso; alLeer: (c: DetalleCaso) => void }) {
  const celular = useCelular();
  const repo = useRepositorio();
  const { mostrar, dibujo } = useAvisos();
  const [caso, setCaso] = useState(inicial);
  const [borrador, setBorrador] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [cerrar, setCerrar] = useState(false);
  const capturas = useCapturas();
  const ref = useAlFinal(caso.mensajes.length);
  // Los casos no llegan por los eventos de mensajes: con el caso abierto se vuelve a leer cada tanto y al volver a la pestaña.
  useEffect(() => {
    if (repo.origen !== 'api' || !caso.abierto) return;
    let vivo = true;
    const mirar = () => {
      if (document.visibilityState === 'hidden') return;
      repo.obtenerCaso(caso.id).then((c) => vivo && setCaso((x) => (c.mensajes.length < x.mensajes.length ? x : c)), () => undefined);
    };
    const reloj = setInterval(mirar, 20_000);
    document.addEventListener('visibilitychange', mirar);
    return () => {
      vivo = false;
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', mirar);
    };
  }, [repo, caso.id, caso.abierto]);
  // El PDF es el de la respuesta final: el servidor lo da cuando el equipo cierra el caso con ella.
  const conRespuesta = repo.origen === 'ejemplo' ? caso.mensajes.some((m) => m.autor === 'equipo') : Boolean(caso.respuesta && caso.cerradoEn);
  useEffect(() => alLeer(caso), [alLeer, caso]);
  const ultimo = caso.mensajes[caso.mensajes.length - 1];

  const enviar = async (texto: string) => {
    setOcupado(true);
    try {
      setCaso(await repo.responderCaso(caso.id, texto, capturas.archivos));
      setBorrador('');
      capturas.vaciar();
    } catch (e) {
      mostrar(porQue(e, 'No pudimos enviarlo. Lo que escribiste sigue aquí.'), { icono: 'alerta' });
      // Mientras escribía, alguien lo cerró: se vuelve a leer para mostrarlo cerrado.
      if (e instanceof ErrorRepositorio && e.codigoApi === 'CASO_CERRADO') await repo.obtenerCaso(caso.id).then(setCaso, () => undefined);
    }
    setOcupado(false);
  };
  const cerrarlo = async () => {
    setOcupado(true);
    try {
      setCaso(await repo.cerrarCaso(caso.id));
      mostrar('Cerraste el caso.');
    } catch (e) {
      mostrar(porQue(e, 'No pudimos cerrar el caso. Inténtalo de nuevo.'), { icono: 'alerta' });
    }
    setOcupado(false);
    setCerrar(false);
  };
  const bajar = async () => {
    // Con el ejemplo no hay servidor que arme el PDF.
    const r = await descargar(repo, { clave: 'respuesta_soporte', caso: caso.id }, () => false);
    if (!r.ok) mostrar(repo.origen === 'ejemplo' ? 'Con los datos de ejemplo no hay PDF para descargar.' : r.mensaje, { icono: 'alerta' });
  };
  if (celular) return <CasoApp caso={caso} capturas={capturas} borrador={borrador} alBorrador={setBorrador} ocupado={ocupado} alEnviar={(t) => void enviar(t)} alCerrarCaso={() => void cerrarlo()} alDescargar={caso.respuesta && caso.cerradoEn ? () => void bajar() : undefined} avisos={dibujo} />;
  const filas: FilaMas[] = [
    ...(conRespuesta ? [{ icono: 'descargar' as const, texto: 'Descargar la respuesta', apoyo: 'En PDF', alElegir: () => void bajar() }] : []),
    ...(caso.abierto ? [{ icono: 'check' as const, texto: 'Cerrar el caso', apoyo: 'Si ya lo resolviste', alElegir: () => setCerrar(true) }] : []),
    { icono: 'editar', texto: 'Escribir otro caso', href: rutaVista('escribir') },
  ];
  return (
    <section aria-label="Conversación con Soporte">
      <header>
        <span className="cl-icono-caja">
          <Icono nombre="info" />
        </span>
        <div>
          <h2>Soporte de Clover</h2>
          <p>
            Caso {caso.id} · {caso.estadoTexto}
          </p>
        </div>
        <MenuMas etiqueta="Opciones del caso" titulo={`Caso ${caso.id}`} filas={filas} />
      </header>
      <div className="rw-at-caso" ref={ref} tabIndex={0} role="region" aria-label="Mensajes del caso">
        <Chat etiqueta="Conversación con Soporte de Clover">
          {caso.mensajes.map((m, i) => {
            const dia = m.instante.slice(0, 10);
            return (
              <Fragment key={m.id}>
                {i === 0 || caso.mensajes[i - 1]?.instante.slice(0, 10) !== dia ? <DiaChat>{diaCorto(dia, hoyIso())}</DiaChat> : null}
                {m.autor === 'sistema' ? (
                  <p className="rw-his-nota rw-his-nota--centro">{m.texto}</p>
                ) : (
                  <Burbuja tipo={m.autor === 'yo' ? 'propia' : 'ajena'} hora={formatearHora(m.instante)}>
                    {m.autor === 'equipo' ? <small>{m.nombre}</small> : null}
                    {m.texto}
                    {m.adjuntos ? <small>{conCapturas(m.adjuntos)}</small> : null}
                  </Burbuja>
                )}
              </Fragment>
            );
          })}
        </Chat>
        <p className="rw-his-nota rw-his-nota--centro">
          {!caso.abierto
            ? `Este caso está cerrado${caso.cerradoEn ? ` desde el ${formatearFecha(caso.cerradoEn)}` : ''}. Si necesitas algo más, escríbenos.`
            : caso.respuestaAntesDe && ultimo?.autor === 'yo'
              ? `Te respondemos aquí y por correo, máximo el ${formatearFecha(caso.respuestaAntesDe)} a las ${formatearHora(caso.respuestaAntesDe)}.`
              : `Te respondemos aquí, ${HORARIO}.`}
        </p>
      </div>
      <footer>
        {caso.abierto ? (
          <>
            <ListaCapturas de={capturas} />
            <Redactar valor={borrador} alCambiar={setBorrador} alEnviar={(t) => void enviar(t)} deshabilitado={ocupado} {...(capturas.quedan > 0 ? { alAdjuntar: capturas.elegir } : {})} />
          </>
        ) : (
          <Boton bloque href={rutaVista('escribir')} comoEnlace={Link}>
            Escribir a Soporte
          </Boton>
        )}
      </footer>
      {cerrar ? (
        <Confirmar titulo="¿Cerrar este caso?" texto="Ya no se puede escribir en él. Si vuelve a pasar, abres uno nuevo." si="Cerrar el caso" ocupado={ocupado} alSi={() => void cerrarlo()} alNo={() => setCerrar(false)} />
      ) : null}
      {dibujo}
    </section>
  );
}
