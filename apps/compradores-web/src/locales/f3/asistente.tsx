'use client';

/**
 * C30 · Asistente y C31 · Compra guiada en el chat. Responde con el guion del repositorio y siempre
 * se identifica como inteligencia artificial. Reservar y pagar piden confirmación explícita: el
 * asistente solo propone; la persona elige «Sí, reservar» y luego «Confirmar y pagar».
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AVISO_TARJETA,
  ErrorDatos,
  fecha,
  fechaHora,
  hora,
  miles,
  nombreLoteria,
  pareceTarjeta,
  pesos,
  reservaPorVencer,
  segundosRestantes,
  temporizador,
  type AccionAsistente,
  type Boleto,
  type BoletoConRifa,
  type Comprador,
  type MedioPago,
  type Mensaje,
  type Reserva,
  type RespuestaAsistente,
  type Rifa,
  type Rifador,
} from '@clover/datos-compradores';
import { InsigniaVerificado } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Esqueleto, Icono, Progreso, Responsable } from '@/locales';
import { AvatarAsistente, compartir, copiar, Foto, Insignia, MenuMas, Modal, Sello, SelloRes } from './comunes';
import { AvisoBloqueo, BotonIcono, CabeceraChat, Hilo, PanelContexto, Redactar, textoDia, textoPlano } from './chat';
import { useReportar } from './reportar';
import { Pasarela, PasarelaPlegada } from './pasarela';
import { EsqueletoHilo } from './uno-a-uno';
import { ubicacionParaCompra } from '@/locales/registro/ubicacion';
import { TITULO_PAUSA, pausaDeError } from '@/locales/ventas-pausa';

/** Respuesta del asistente cuando las ventas están en pausa (A-14). [pendiente de comp/] */
function textoPausa(pausa: { motivo?: string }, conReserva: boolean): string {
  return `${TITULO_PAUSA}.${pausa.motivo ? ` ${pausa.motivo}` : ''}${conReserva ? ' Tu reserva no se cobró.' : ''} Mientras tanto no puedo reservar ni pagar.`;
}

const PRESENTACION =
  'Hola, Laura. Soy el Asistente de Clover, una inteligencia artificial. Te ayudo a buscar rifas, entender sus garantías y revisar tus boletos. Puedo equivocarme: antes de comprar, revisa los datos en la ficha de la rifa.';
const SUGERENCIAS = ['Rifas de tecnología', 'Menos de $ 50.000', '¿Cómo se elige al ganador?', 'Mis boletos'];
const SUGERENCIAS_INICIO = [
  'Busca rifas por premio o presupuesto',
  '¿Cómo sé que una rifa es legal?',
  '¿Cómo van mis boletos?',
  '¿Cómo se elige al ganador?',
];
const NO_HACE = [
  'No ve ni guarda los datos de tu tarjeta.',
  'No recomienda números por suerte ni predice resultados.',
  'No reserva ni paga sin que lo confirmes.',
];

/* --- Modelo del hilo ------------------------------------------------------- */

type Item =
  | { k: 'yo'; id: string; texto: string; fecha: string }
  | { k: 'ia'; id: string; r: RespuestaAsistente; fecha: string; compra?: boolean }
  | { k: 'pensando'; id: string; fecha: string }
  | { k: 'fallo'; id: string; pregunta: string; fecha: string }
  | { k: 'plegada'; id: string; texto: string; dato?: string; fecha: string }
  | { k: 'reservado'; id: string; fecha: string }
  | { k: 'pasarela'; id: string; fecha: string };

type EstadoCompra = 'confirmar' | 'reservando' | 'pago' | 'procesando' | 'rechazado' | 'aprobado' | 'vencida';
interface Compra {
  rifaId: string;
  numeros: string[];
  estado: EstadoCompra;
  reserva?: Reserva;
}

function desdeRepositorio(m: Mensaje): Item {
  if (m.autor === 'yo') return { k: 'yo', id: m.id, texto: m.texto, fecha: m.fecha };
  if (m.autor === 'sistema') {
    const [texto, ...resto] = m.texto.split(' · ');
    return { k: 'plegada', id: m.id, texto: texto ?? m.texto, dato: resto.join(' · ') || undefined, fecha: m.fecha };
  }
  return {
    k: 'ia',
    id: m.id,
    fecha: m.fecha,
    compra: m.tipo === 'compra',
    r: { texto: m.texto, ...(m.datosAsistente ?? {}), ...(m.tipo === 'rifa' && m.rifaId && !m.datosAsistente?.rifas ? { rifas: [m.rifaId] } : {}) },
  };
}

const ahoraIso = () => new Date().toISOString();

/* --- Pantalla --------------------------------------------------------------- */

export function Asistente() {
  const repo = useRepositorio();
  const router = useRouter();
  const reportar = useReportar();
  const { comprador } = useSesion();
  const historial = useConsulta((r) => r.mensajes('asistente'), []);
  const misBoletos = useConsulta((r) => r.boletos().catch(() => [] as BoletoConRifa[]), []);
  const [items, setItems] = useState<Item[] | null>(null);
  const [respondidas, setRespondidas] = useState<string[]>([]);
  const [compra, setCompra] = useState<Compra | null>(null);
  const [boletosNuevos, setBoletosNuevos] = useState<Boleto[]>([]);
  const [pagadoEn, setPagadoEn] = useState<string | null>(null);
  const [rechazo, setRechazo] = useState(false);
  const [tarjetaEnChat, setTarjetaEnChat] = useState(false);
  const [enLinea, setEnLinea] = useState(true);
  const [como, setComo] = useState(false);
  const n = useRef(0);
  const turno = useRef(0);
  const nuevoId = () => `ia-local-${++n.current}`;

  // El hilo empieza con lo que guarda el repositorio; las respuestas nuevas son eco local.
  if (historial.estado === 'listo' && items === null) {
    const inicial = historial.datos.map(desdeRepositorio);
    setItems(inicial);
    // Las confirmaciones viejas ya se respondieron.
    setRespondidas(inicial.filter((i) => i.k === 'ia' && i.r.confirmacion).map((i) => i.id));
  }

  useEffect(() => {
    const linea = () => setEnLinea(window.navigator.onLine);
    linea();
    window.addEventListener('online', linea);
    window.addEventListener('offline', linea);
    return () => {
      window.removeEventListener('online', linea);
      window.removeEventListener('offline', linea);
    };
  }, []);

  const agregar = useCallback((...nuevos: Item[]) => setItems((l) => [...(l ?? []), ...nuevos]), []);
  const quitar = useCallback((id: string) => setItems((l) => (l ?? []).filter((i) => i.id !== id)), []);

  const preguntar = useCallback(
    async (texto: string, reintento?: string) => {
      if (reintento) quitar(reintento);
      else agregar({ k: 'yo', id: nuevoId(), texto, fecha: ahoraIso() });
      const pensando = nuevoId();
      const mio = ++turno.current;
      agregar({ k: 'pensando', id: pensando, fecha: ahoraIso() });
      try {
        const r = await repo.preguntarAsistente(texto);
        if (mio !== turno.current) return;
        setItems((l) => (l ?? []).map((i) => (i.id === pensando ? { k: 'ia', id: pensando, r, fecha: ahoraIso() } : i)));
      } catch {
        if (mio !== turno.current) return;
        setItems((l) => (l ?? []).map((i) => (i.id === pensando ? { k: 'fallo', id: pensando, pregunta: texto, fecha: ahoraIso() } : i)));
      }
    },
    [agregar, quitar, repo],
  );

  const detener = () => {
    turno.current += 1;
    setItems((l) => (l ?? []).filter((i) => i.k !== 'pensando'));
  };

  const enviar = (texto: string) => {
    if (pareceTarjeta(texto)) {
      setTarjetaEnChat(true);
      return false;
    }
    setTarjetaEnChat(false);
    void preguntar(texto);
    return true;
  };

  /* --- Compra guiada ------------------------------------------------------- */

  const reservar = async (itemId: string, rifaId: string, numeros: string[]) => {
    setRespondidas((r) => [...r, itemId]);
    agregar({ k: 'yo', id: nuevoId(), texto: 'Sí, reservar', fecha: ahoraIso() });
    if (comprador && (!comprador.mayorDeEdad || !comprador.documentoTerminaEn)) {
      agregar({
        k: 'ia',
        id: nuevoId(),
        fecha: ahoraIso(),
        r: {
          texto: 'Para comprar necesito que completes tu cuenta: nombre, documento y declaración de mayoría de edad.',
          acciones: [{ texto: 'Completar mi cuenta', destino: 'completar_cuenta' }],
        },
      });
      return;
    }
    setCompra({ rifaId, numeros, estado: 'reservando' });
    setRechazo(false);
    try {
      // Ubicación de la compra (A-08), como en C4: solo si el permiso ya está dado; aquí no se pregunta.
      const { ubicacion } = await ubicacionParaCompra();
      const reserva = await repo.reservar(rifaId, numeros, ubicacion ? { ubicacion } : undefined);
      setAhora(new Date());
      setCompra({ rifaId, numeros: reserva.numeros, estado: 'pago', reserva });
      agregar({ k: 'reservado', id: nuevoId(), fecha: ahoraIso() }, { k: 'pasarela', id: nuevoId(), fecha: ahoraIso() });
    } catch (e) {
      setCompra(null);
      const enPausa = pausaDeError(e);
      if (enPausa) {
        agregar({ k: 'ia', id: nuevoId(), fecha: ahoraIso(), r: { texto: textoPausa(enPausa, false) } });
        return;
      }
      if (e instanceof ErrorDatos && e.codigo === 'no_disponible' && numeros[0]) {
        // El guion propone números libres cercanos.
        const r = await repo.preguntarAsistente(`¿Está libre el ${numeros[0]}?`).catch(() => null);
        agregar({ k: 'ia', id: nuevoId(), fecha: ahoraIso(), r: r ?? { texto: e.message } });
      } else {
        agregar({ k: 'fallo', id: nuevoId(), pregunta: `¿Está libre el ${numeros[0] ?? ''}?`, fecha: ahoraIso() });
      }
    }
  };

  const pagar = async (medio: MedioPago) => {
    if (!compra?.reserva) return;
    setCompra({ ...compra, estado: 'procesando' });
    setRechazo(false);
    try {
      const { ubicacion } = await ubicacionParaCompra();
      const r = await repo.pagar(compra.reserva.id, medio, ubicacion ? { ubicacion } : undefined);
      if (r.estado === 'aprobado') {
        const cuando = ahoraIso();
        setPagadoEn(cuando);
        setBoletosNuevos(r.boletos);
        setCompra({ ...compra, estado: 'aprobado' });
        agregar({
          k: 'ia',
          id: nuevoId(),
          fecha: cuando,
          compra: true,
          r: {
            texto: `Pago aprobado. Tu boleto ${r.boletos.map((b) => b.numero).join(', ')} ya está a tu nombre.`,
            boletos: r.boletos.map((b) => b.id),
            textoFinal: 'Te uniste al canal de la rifa.',
          },
        });
        misBoletos.recargar();
      } else if (r.estado === 'rechazado') {
        setCompra({ ...compra, estado: 'rechazado' });
        setRechazo(true);
      } else vencer();
    } catch (e) {
      const enPausa = pausaDeError(e);
      if (enPausa) {
        setCompra({ ...compra, estado: 'rechazado' });
        agregar({ k: 'ia', id: nuevoId(), fecha: ahoraIso(), r: { texto: textoPausa(enPausa, true) } });
        return;
      }
      setCompra({ ...compra, estado: 'rechazado' });
      setRechazo(true);
    }
  };

  const vencer = useCallback(() => {
    setCompra((c) => (c && c.estado !== 'aprobado' ? { ...c, estado: 'vencida' } : c));
    setItems((l) => [
      ...(l ?? []),
      {
        k: 'ia',
        id: `ia-vencida-${++n.current}`,
        fecha: ahoraIso(),
        r: { texto: '¿Lo reservo otra vez?' },
      },
    ]);
  }, []);

  // Temporizador de la reserva: vence sola cuando lo dice la reserva (`vence`, con los minutos de los parámetros).
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    if (!compra?.reserva || compra.estado === 'aprobado' || compra.estado === 'vencida') return;
    const t = window.setInterval(() => setAhora(new Date()), 1000);
    return () => window.clearInterval(t);
  }, [compra?.reserva, compra?.estado]);
  const segundos = compra?.reserva ? segundosRestantes(compra.reserva.vence, ahora) : 600;
  useEffect(() => {
    if (compra?.reserva && segundos === 0 && (compra.estado === 'pago' || compra.estado === 'rechazado')) vencer();
  }, [segundos, compra, vencer]);

  const nueva = () => {
    turno.current += 1;
    setItems([]);
    setCompra(null);
    setTarjetaEnChat(false);
  };

  /* --- Datos para pintar ---------------------------------------------------- */

  const boletos = misBoletos.datos ?? [];
  const lista = items ?? [];
  // Antes de reservar: la última respuesta propone una compra que aún no se respondió.
  const pendiente = [...lista].reverse().find((i) => i.k === 'ia' && i.r.confirmacion && !respondidas.includes(i.id));
  const propuesta: Compra | null =
    pendiente && pendiente.k === 'ia' && pendiente.r.confirmacion
      ? { rifaId: pendiente.r.confirmacion.rifaId, numeros: pendiente.r.confirmacion.numeros, estado: 'confirmar' }
      : null;
  const enPanel = compra && compra.estado !== 'vencida' ? compra : (propuesta ?? compra);
  const compraAbierta = propuesta !== null || (compra !== null && compra.estado !== 'aprobado' && compra.estado !== 'vencida');
  const inicio = items !== null && lista.length === 0;
  const ultimaIa = [...lista].reverse().find((i) => i.k === 'ia');

  return (
    <>
      <section className="cw-conversacion" aria-label="Asistente de Clover">
        <CabeceraChat
          avatar={<AvatarAsistente />}
          nombre="Asistente de Clover"
          subtitulo={<span className="cl-etiqueta">Inteligencia artificial</span>}
          acciones={
            <>
              <BotonIcono icono="editar" etiqueta="Conversación nueva" alElegir={nueva} />
              <MenuMas
                opciones={[
                  { texto: 'Reportar una respuesta', alElegir: () => ultimaIa && reportar('respuesta', ultimaIa.id) },
                  { texto: 'Cómo funciona el asistente', alElegir: () => setComo(true) },
                ]}
              />
            </>
          }
        />
        {historial.estado === 'cargando' || items === null ? (
          historial.estado === 'error' ? (
            <div className="cw-vacio-centro">
              <p className="cl-cuerpo">No pude responder ahora. Intenta de nuevo.</p>
            </div>
          ) : (
            <EsqueletoHilo />
          )
        ) : (
          <Hilo etiqueta="Conversación con el asistente" cuenta={lista.length}>
            <RespuestaIa id="presentacion" r={{ texto: PRESENTACION }} />
            {inicio && (
              <div className="cw-f3-inicio-ia" role="group" aria-label="Sugerencias">
                {SUGERENCIAS_INICIO.map((s) => (
                  <button key={s} type="button" className="cl-chip" onClick={() => void preguntar(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {conDiasItems(lista, (i) => {
              switch (i.k) {
                case 'yo':
                  return (
                    <div key={i.id} className="cw-f3-msj cw-f3-msj--propia">
                      <div className="cl-burbuja cl-burbuja--propia">{i.texto}</div>
                      <span className="cw-f3-hora">{hora(i.fecha)}</span>
                    </div>
                  );
                case 'pensando':
                  return (
                    <div key={i.id} className="cw-f3-msj">
                      <div className="cl-burbuja cl-burbuja--asistente cw-f3-pensando" role="status">
                        <span className="cw-f3-puntos" aria-hidden="true">
                          <i />
                          <i />
                          <i />
                        </span>
                        Pensando…
                      </div>
                    </div>
                  );
                case 'fallo':
                  return (
                    <div key={i.id} className="cw-f3-msj">
                      <div className="cl-burbuja cl-burbuja--asistente cw-f3-burbuja-error">No pude responder ahora. Intenta de nuevo.</div>
                      <button type="button" className="cl-btn cl-btn--texto cw-f3-plano" onClick={() => void preguntar(i.pregunta, i.id)}>
                        Reintentar
                      </button>
                    </div>
                  );
                case 'plegada':
                  return (
                    <div key={i.id} className="cw-f3-msj cw-f3-msj--ancha">
                      <PasarelaPlegada texto={i.texto} dato={i.dato} />
                    </div>
                  );
                case 'reservado':
                  return (
                    <div key={i.id} className="cw-f3-msj">
                      <div className="cl-burbuja cl-burbuja--asistente">
                        <span className="cl-oculto">Asistente de Clover, inteligencia artificial, dice: </span>
                        Listo, reservé el {compra?.numeros.join(', ')} a tu nombre. Paga en el formulario de la pasarela de pagos. Yo no veo los datos
                        de tu tarjeta.
                      </div>
                      {compra?.reserva && (compra.estado === 'pago' || compra.estado === 'procesando' || compra.estado === 'rechazado') && (
                        <TemporizadorReserva segundos={segundos} />
                      )}
                    </div>
                  );
                case 'pasarela':
                  return (
                    <PasoPasarela
                      key={i.id}
                      compra={compra}
                      segundos={segundos}
                      rechazo={rechazo}
                      enLinea={enLinea}
                      pagadoEn={pagadoEn}
                      alPagar={(m) => void pagar(m)}
                    />
                  );
                case 'ia': {
                  const vencida = i.r.texto === '¿Lo reservo otra vez?' && compra?.estado === 'vencida';
                  return (
                    <RespuestaIa
                      key={i.id}
                      id={i.id}
                      r={i.r}
                      compra={i.compra}
                      boletos={boletos}
                      boletosNuevos={boletosNuevos}
                      reserva={compra?.reserva}
                      comprador={comprador}
                      respondida={respondidas.includes(i.id)}
                      alPreguntar={(t) => void preguntar(t)}
                      alReservar={(rifaId, numeros) => void reservar(i.id, rifaId, numeros)}
                      alCambiarNumero={(rifaId) => router.push(`/rifas/${rifaId}/numeros`)}
                      extra={
                        vencida && compra ? (
                          <div className="cl-grupo-botones">
                            <button type="button" className="cl-btn" onClick={() => void reservar(i.id, compra.rifaId, compra.numeros)}>
                              Volver a reservar
                            </button>
                            <button type="button" className="cl-btn cl-btn--texto" onClick={() => router.push(`/rifas/${compra.rifaId}/numeros`)}>
                              Elegir otro número
                            </button>
                          </div>
                        ) : undefined
                      }
                    />
                  );
                }
              }
            })}
          </Hilo>
        )}
        {!compraAbierta && !inicio && enLinea && (
          <div className="cw-f3-sugerencias" role="group" aria-label="Sugerencias">
            {SUGERENCIAS.map((s) => (
              <button key={s} type="button" className="cl-chip" onClick={() => void preguntar(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        <Redactar
          marcador="Pregúntale al asistente"
          alEnviar={enviar}
          avisoTelefono={false}
          ocupado={lista.some((i) => i.k === 'pensando')}
          alDetener={detener}
          textoSinConexion="Sin conexión. Tu pregunta se enviará cuando vuelvas a tener internet."
          bloqueoExterno={tarjetaEnChat ? <AvisoBloqueo texto={AVISO_TARJETA} /> : undefined}
        />
        <p className="cw-f3-linea-ia">El asistente es una inteligencia artificial y puede equivocarse.</p>
      </section>

      {enPanel ? (
        <PanelCompra compra={enPanel} segundos={segundos} pagadoEn={pagadoEn} />
      ) : (
        <PanelContexto titulo="Lo que puede hacer el asistente">
          {!inicio && (
            <div className="cw-f3-sugerencia-bloque">
              {SUGERENCIAS_INICIO.map((s) => (
                <button key={s} type="button" className="cl-chip" onClick={() => void preguntar(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <div className="cw-f3-pila">
            <p className="cl-cuerpo-fuerte">Lo que no hace</p>
            {NO_HACE.map((t) => (
              <p key={t} className="cw-f3-fila" style={{ alignItems: 'flex-start', gap: 8 }}>
                <Icono nombre="candado" />
                <span className="cl-cuerpo">{t}</span>
              </p>
            ))}
          </div>
          <div className="cw-f3-pila">
            <h3 className="cl-h3">Tus boletos</h3>
            {misBoletos.estado === 'cargando' && <Esqueleto alto={56} />}
            {boletos.map((b) => (
              <BoletoCompacto key={b.boleto.id} b={b} />
            ))}
            <Link className="cl-btn cl-btn--texto cw-f3-plano" href="/boletos" style={{ alignSelf: 'flex-start' }}>
              Ver mis boletos
            </Link>
          </div>
        </PanelContexto>
      )}

      <Modal
        abierto={como}
        alCerrar={() => setComo(false)}
        titulo="Cómo funciona el asistente"
        pie={
          <button type="button" className="cl-btn" onClick={() => setComo(false)}>
            Entendido
          </button>
        }
      >
        <p className="cl-cuerpo">{PRESENTACION}</p>
        <div className="cw-f3-pila">
          <p className="cl-cuerpo-fuerte">Lo que no hace</p>
          {NO_HACE.map((t) => (
            <p key={t} className="cl-cuerpo">
              {t}
            </p>
          ))}
        </div>
      </Modal>
    </>
  );
}

/** Separador de día antes del primer mensaje de cada día (la presentación va antes, sin separador). */
function conDiasItems(lista: Item[], pintar: (i: Item) => ReactNode): ReactNode[] {
  const salida: ReactNode[] = [];
  let ultimo = '';
  lista.forEach((i, idx) => {
    if (idx === 0 && i.k === 'ia' && i.r.texto === PRESENTACION) return;
    const dia = fecha(i.fecha);
    if (dia !== ultimo) {
      salida.push(
        <p key={`dia-${i.id}`} className="cw-f3-dia">
          {textoDia(i.fecha)}
        </p>,
      );
      ultimo = dia;
    }
    salida.push(pintar(i));
  });
  return salida;
}

/* --- Piezas de la respuesta ------------------------------------------------- */

function AccionesIa({ id, texto }: { id: string; texto: string }) {
  const reportar = useReportar();
  return (
    <div className="cw-f3-acciones-ia">
      <button type="button" className="cl-btn-icono" aria-label="Copiar" data-tip="Copiar" onClick={() => void copiar(textoPlano(texto), 'Copiamos el mensaje.')}>
        <Icono nombre="copiar" />
      </button>
      {id !== 'presentacion' && (
        <button type="button" className="cl-btn-icono" aria-label="Reportar esta respuesta" data-tip="Reportar esta respuesta" onClick={() => reportar('respuesta', id)}>
          <Icono nombre="reportar" />
        </button>
      )}
    </div>
  );
}

function destino(a: AccionAsistente): string {
  switch (a.destino) {
    case 'rifa':
      return `/rifas/${a.id ?? ''}`;
    case 'comprobantes':
      return `/rifas/${a.id ?? ''}/garantias`;
    case 'boletos':
      return '/boletos';
    case 'boleto':
      return `/boletos/${a.id ?? ''}`;
    case 'premio':
      return `/boletos/${a.id ?? ''}/premio`;
    case 'completar_cuenta':
      return `/ingresar?volver=${encodeURIComponent('/mensajes/asistente')}`;
  }
}

function RespuestaIa({
  id,
  r,
  compra,
  boletos = [],
  boletosNuevos = [],
  reserva,
  comprador,
  respondida,
  alPreguntar,
  alReservar,
  alCambiarNumero,
  extra,
}: {
  id: string;
  r: RespuestaAsistente;
  compra?: boolean;
  boletos?: BoletoConRifa[];
  boletosNuevos?: Boleto[];
  reserva?: Reserva;
  comprador?: Comprador | null;
  respondida?: boolean;
  alPreguntar?: (t: string) => void;
  alReservar?: (rifaId: string, numeros: string[]) => void;
  alCambiarNumero?: (rifaId: string) => void;
  extra?: ReactNode;
}) {
  const ancha = Boolean(r.rifas?.length || r.boletos?.length || r.garantiasDe || r.confirmacion);
  const libres = /ya no está disponible/.test(r.texto) ? (r.texto.split('libres:')[1]?.match(/\b\d{4}\b/g) ?? []) : [];
  const principal = r.acciones?.find((a) => a.destino === 'completar_cuenta');
  return (
    <div className={`cw-f3-msj${ancha ? ' cw-f3-msj--ancha' : ''}`}>
      <div className="cl-burbuja cl-burbuja--asistente">
        <span className="cl-oculto">Asistente de Clover, inteligencia artificial, dice: </span>
        {r.texto}
      </div>
      {libres.length > 0 && (
        <div className="cw-f3-fila" role="group" aria-label="Números libres">
          {libres.map((nmr) => (
            <button key={nmr} type="button" className="cl-numero cw-f3-celda-libre" onClick={() => alPreguntar?.(`¿Está libre el ${nmr}?`)}>
              {nmr}
            </button>
          ))}
        </div>
      )}
      {r.rifas?.map((rid) => <TarjetaIa key={rid} rifaId={rid} alElegirNumeros={(nombre) => alPreguntar?.(`Quiero reservar un número de ${nombre}`)} />)}
      {r.rifas && r.rifas.length > 0 && <Responsable className="cw-f3-izq" />}
      {r.garantiasDe && <GarantiasCompletas rifaId={r.garantiasDe} />}
      {r.confirmacion && (
        <ResumenCompra
          rifaId={r.confirmacion.rifaId}
          numeros={r.confirmacion.numeros}
          pregunta={r.confirmacion.pregunta}
          comprador={comprador}
          respondida={respondida}
          alReservar={() => alReservar?.(r.confirmacion?.rifaId ?? '', r.confirmacion?.numeros ?? [])}
          alCambiar={() => alCambiarNumero?.(r.confirmacion?.rifaId ?? '')}
        />
      )}
      {r.boletos && compra
        ? r.boletos.map((bid) => {
            const b = boletos.find((x) => x.boleto.id === bid);
            const nuevo = boletosNuevos.find((x) => x.id === bid);
            return <BoletoGrande key={bid} b={b} nuevo={nuevo} reserva={reserva} />;
          })
        : r.boletos?.map((bid) => {
            const b = boletos.find((x) => x.boleto.id === bid);
            return b ? <BoletoCompacto key={bid} b={b} ancho /> : null;
          })}
      {r.textoFinal &&
        (compra ? (
          <p className="cl-pie cl-texto-2">{r.textoFinal}</p>
        ) : (
          <div className="cl-burbuja cl-burbuja--asistente">{r.textoFinal}</div>
        ))}
      {compra && r.boletos && <Responsable className="cw-f3-izq" />}
      {principal && (
        <Link className="cl-btn" href={destino(principal)}>
          {principal.texto}
        </Link>
      )}
      {r.acciones && !compra && r.acciones.some((a) => a.destino !== 'completar_cuenta') && (
        <div className="cl-grupo-botones" style={{ gap: 16 }}>
          {r.acciones
            .filter((a) => a.destino !== 'completar_cuenta')
            .map((a) => (
              <Link key={a.texto} className="cl-btn cl-btn--texto cw-f3-plano" href={destino(a)}>
                {a.texto}
              </Link>
            ))}
        </div>
      )}
      {r.sugerencias && r.sugerencias.length > 0 && (
        <div className="cw-f3-fila cw-f3-sugerencias-ia" role="group" aria-label="Sugerencias">
          {r.sugerencias.map((s) => (
            <button key={s} type="button" className="cl-chip" onClick={() => alPreguntar?.(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      {extra}
      <AccionesIa id={id} texto={r.texto} />
    </div>
  );
}

function useFicha(rifaId: string) {
  return useConsulta<{ rifa: Rifa; rifador: Rifador }>((r) => r.rifa(rifaId), [rifaId]);
}

function TarjetaIa({ rifaId, alElegirNumeros }: { rifaId: string; alElegirNumeros: (nombre: string) => void }) {
  const f = useFicha(rifaId);
  // Si la rifa no se puede leer, el mensaje sigue sin la tarjeta (no se queda cargando).
  if (f.estado === 'error') return null;
  if (!f.datos) return <Esqueleto alto={220} ancho={480} />;
  const { rifa, rifador } = f.datos;
  return (
    <div className="cw-f3-chat-rifa">
      <div className="cw-f3-chat-rifa__arriba">
        <Foto />
        <div className="cw-f3-pila" style={{ gap: 4 }}>
          <p className="cl-cuerpo-fuerte">{rifa.nombre}</p>
          <p className="cl-cuerpo">
            Premio de <span className="cw-f3-mono">{pesos(rifa.valorPremio)}</span>
          </p>
          <p className="cl-pie cw-f3-fila" style={{ gap: 4 }}>
            {rifador.nombre}
            {rifador.verificado && <Insignia />}
          </p>
          <div className="cw-f3-lineas">
            <span>
              {pesos(rifa.precioBoleto)} por boleto · {miles(rifa.cantidadBoletos)} boletos
            </span>
            <span>Sorteo {fechaHora(rifa.fechaSorteo)}</span>
            <span>{nombreLoteria(rifa.loteria)}</span>
          </div>
        </div>
      </div>
      <Progreso vendidos={rifa.vendidos} total={rifa.cantidadBoletos} />
      <div className="cw-f3-chat-rifa__abajo">
        <Sello garantias={rifa.garantias} />
        <span className="cw-f3-res">{rifa.garantias.autorizacion}</span>
        <div className="cw-f3-chat-rifa__botones">
          <Link className="cl-btn cl-btn--secundario" href={`/rifas/${rifa.id}`}>
            Ver la rifa
          </Link>
          {rifa.estado === 'en_venta' && (
            <button type="button" className="cl-btn cl-btn--texto" onClick={() => alElegirNumeros(rifa.nombre)}>
              Elegir números
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function GarantiasCompletas({ rifaId }: { rifaId: string }) {
  const f = useFicha(rifaId);
  if (!f.datos) return <Esqueleto alto={240} ancho={480} />;
  const g = f.datos.rifa.garantias;
  const filas: { icono: string; texto: string; ok: boolean }[] = [
    { icono: 'verificado', texto: 'Rifador verificado', ok: g.rifadorVerificado },
    { icono: 'premio', texto: 'Premio verificado', ok: g.premioVerificado },
    { icono: 'autorizacion', texto: `Autorizada · ${g.autorizacion}`, ok: Boolean(g.autorizacion) },
    { icono: 'poliza', texto: 'Póliza vigente', ok: g.polizaVigente },
    { icono: 'derechos-pagados', texto: 'Derechos pagados', ok: g.derechosPagados },
  ];
  return (
    <div className="cl-garantias cw-f3-garantias">
      {filas.map((f2) => (
        <div key={f2.texto} className={`cl-garantias__item${f2.ok ? '' : ' is-pendiente'}`}>
          <span className="cl-icono-caja">
            {f2.icono === 'verificado' ? <InsigniaVerificado tamano={24} decorativo /> : <Icono nombre={f2.icono} />}
          </span>
          <p className="cl-garantias__titulo">{f2.texto}</p>
          <span className="cl-garantias__estado">
            <Icono nombre={f2.ok ? 'check-circulo' : 'reloj'} tam={20} etiqueta={f2.ok ? 'Al día' : 'Pendiente'} />
          </span>
        </div>
      ))}
    </div>
  );
}

function ResumenCompra({
  rifaId,
  numeros,
  pregunta,
  comprador,
  respondida,
  alReservar,
  alCambiar,
}: {
  rifaId: string;
  numeros: string[];
  pregunta: string;
  comprador?: Comprador | null;
  respondida?: boolean;
  alReservar: () => void;
  alCambiar: () => void;
}) {
  const f = useFicha(rifaId);
  const [ocupado, setOcupado] = useState(false);
  if (!f.datos) return <Esqueleto alto={320} ancho={480} />;
  const { rifa, rifador } = f.datos;
  const [antes, despues] = pregunta.split('10:00');
  return (
    <div className="cw-f3-resumen">
      <div className="cw-f3-pila" style={{ gap: 0 }}>
        <p className="cl-cuerpo-fuerte">{rifa.nombre}</p>
        <p className="cl-cuerpo cl-texto-2">{rifador.nombre}</p>
      </div>
      <dl className="cw-f3-filas">
        <div>
          <dt>Número</dt>
          <dd>
            {numeros.map((nmr) => (
              <span key={nmr} className="cl-numero is-seleccionado cw-f3-celda">
                <Icono nombre="check" tam={16} />
                {nmr}
              </span>
            ))}
          </dd>
        </div>
        <div>
          <dt>Precio del boleto</dt>
          <dd>{pesos(rifa.precioBoleto)}</dd>
        </div>
        <div>
          <dt>Cantidad</dt>
          <dd>
            {numeros.length} {numeros.length === 1 ? 'boleto' : 'boletos'}
          </dd>
        </div>
        <div>
          <dt>Sorteo</dt>
          <dd>
            {fechaHora(rifa.fechaSorteo)} · {nombreLoteria(rifa.loteria)}
          </dd>
        </div>
        {comprador && (
          <div>
            <dt>A nombre de</dt>
            <dd>
              {comprador.nombre} {comprador.apellido} · C.C. terminada en {comprador.documentoTerminaEn}
            </dd>
          </div>
        )}
        <div className="cw-f3-filas__total">
          <dt>Total</dt>
          <dd>{pesos(rifa.precioBoleto * numeros.length)}</dd>
        </div>
      </dl>
      {!respondida && (
        <>
          <p className="cl-cuerpo">
            {antes}
            {despues !== undefined && <span className="cw-f3-mono">10:00</span>}
            {despues}
          </p>
          <div className="cl-grupo-botones">
            <button
              type="button"
              className="cl-btn"
              disabled={ocupado}
              onClick={() => {
                setOcupado(true);
                alReservar();
              }}
            >
              {ocupado ? 'Reservando…' : 'Sí, reservar'}
            </button>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={alCambiar}>
              Cambiar número
            </button>
          </div>
        </>
      )}
      <Responsable />
    </div>
  );
}

function TemporizadorReserva({ segundos }: { segundos: number }) {
  const alerta = reservaPorVencer(segundos);
  return (
    <span className={`cw-f3-temporizador${alerta ? ' is-por-vencer' : ''}`} role="timer" aria-live={alerta ? 'assertive' : 'off'}>
      <Icono nombre={alerta ? 'alerta' : 'reloj'} tam={20} />
      Tu reserva vence en <b>{temporizador(segundos)}</b>
    </span>
  );
}

function PasoPasarela({
  compra,
  segundos,
  rechazo,
  enLinea,
  pagadoEn,
  alPagar,
}: {
  compra: Compra | null;
  segundos: number;
  rechazo: boolean;
  enLinea: boolean;
  pagadoEn: string | null;
  alPagar: (m: MedioPago) => void;
}) {
  const f = useFicha(compra?.rifaId ?? '');
  if (!compra?.reserva || !f.datos) return null;
  const { reserva } = compra;
  const numero = reserva.numeros.join(', ');
  if (compra.estado === 'aprobado' && pagadoEn) {
    const ref = reserva.id.replace(/\D/g, '').padStart(6, '0');
    return (
      <div className="cw-f3-msj cw-f3-msj--ancha">
        <PasarelaPlegada texto="Pago aprobado" dato={`${pesos(reserva.total)} · ${fechaHora(pagadoEn)} · Ref. ${ref}`} />
      </div>
    );
  }
  if (compra.estado === 'vencida') {
    return (
      <div className="cw-f3-msj cw-f3-msj--ancha">
        <PasarelaPlegada texto={`Tu reserva venció y el ${numero} quedó libre. No se cobró nada.`} />
      </div>
    );
  }
  return (
    <div className="cw-f3-msj cw-f3-msj--ancha">
      <Pasarela
        rifa={f.datos.rifa}
        numero={numero}
        total={reserva.total}
        procesando={compra.estado === 'procesando'}
        sinConexion={!enLinea}
        alConfirmar={alPagar}
        rechazo={
          rechazo ? (
            <div className="cw-f3-pila" style={{ gap: 8 }}>
              <div className="cl-aviso cl-aviso--alerta" role="alert">
                <Icono nombre="alerta" />
                <p className="cl-cuerpo">La pasarela rechazó el pago. No se cobró nada. Tu reserva sigue activa.</p>
              </div>
              <TemporizadorReserva segundos={segundos} />
            </div>
          ) : undefined
        }
      />
      {compra.estado !== 'procesando' && <Responsable className="cw-f3-izq" />}
    </div>
  );
}

const ESTADO_BOLETO: Record<Boleto['estado'], { texto: string; clase: string }> = {
  en_venta: { texto: 'En venta', clase: 'cl-etiqueta--activa' },
  sorteo_pendiente: { texto: 'Sorteo pendiente', clase: 'cl-etiqueta--pendiente' },
  ganador: { texto: 'Ganador', clase: 'cl-etiqueta--ganador' },
  no_ganador: { texto: 'No ganador', clase: 'cl-etiqueta--neutra' },
};

function BoletoCompacto({ b, ancho }: { b: BoletoConRifa; ancho?: boolean }) {
  const e = ESTADO_BOLETO[b.boleto.estado];
  return (
    <Link className="cw-f3-boleto" href={`/boletos/${b.boleto.id}`} style={ancho ? { width: 480, maxWidth: '100%' } : undefined}>
      <span className="cw-f3-boleto__numero">{b.boleto.numero}</span>
      <span className="cw-f3-pila" style={{ gap: 0 }}>
        <span className="cl-cuerpo-fuerte cw-f3-corta">{b.rifa.nombre}</span>
        <span className="cl-pie cl-mono cl-texto-2">Sorteo {fecha(b.rifa.fechaSorteo)}</span>
      </span>
      <span className={`cl-etiqueta ${e.clase}`}>{e.texto}</span>
    </Link>
  );
}

function BoletoGrande({ b, nuevo, reserva }: { b?: BoletoConRifa; nuevo?: Boleto; reserva?: Reserva }) {
  const boleto = nuevo ?? b?.boleto;
  const f = useFicha(boleto?.rifaId ?? b?.rifa.id ?? '');
  if (!boleto || !f.datos) return <Esqueleto alto={160} ancho={480} />;
  const { rifa } = f.datos;
  const e = ESTADO_BOLETO[boleto.estado];
  const verMiBoleto = nuevo && reserva ? `/compra/${reserva.id}/boleto` : `/boletos/${boleto.id}`;
  return (
    <>
      <div className="cw-f3-boleto-grande">
        <div className="cw-f3-pila">
          <span className="cl-h2 cl-mono">{boleto.numero}</span>
          <p className="cl-cuerpo-fuerte">{rifa.nombre}</p>
          <p className="cl-dato">
            Sorteo {fechaHora(rifa.fechaSorteo)} · {nombreLoteria(rifa.loteria)}
          </p>
          <p className="cl-cuerpo">{boleto.titular}</p>
          <div className="cw-f3-fila">
            <span className={`cl-etiqueta ${e.clase}`}>{e.texto}</span>
            <span className="cw-f3-res">{boleto.codigoCorto ?? boleto.codigo}</span>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/qr-marcador.svg" alt="Código QR del boleto" />
      </div>
      <div className="cl-grupo-botones">
        <Link className="cl-btn" href={verMiBoleto}>
          Ver mi boleto
        </Link>
        <button type="button" className="cl-btn cl-btn--texto" onClick={() => void compartir(`/boletos/${boleto.id}`, `Boleto ${boleto.numero}`)}>
          Compartir
        </button>
      </div>
    </>
  );
}

function PanelCompra({ compra, segundos, pagadoEn }: { compra: Compra; segundos: number; pagadoEn: string | null }) {
  const f = useFicha(compra.rifaId);
  const rifa = f.datos?.rifa;
  const rifador = f.datos?.rifador;
  const total = useMemo(() => (rifa ? rifa.precioBoleto * compra.numeros.length : 0), [rifa, compra.numeros.length]);
  return (
    <PanelContexto titulo="Tu compra">
      {!rifa || !rifador ? (
        <Esqueleto alto={200} />
      ) : (
        <>
          <div className="cw-f3-fila" style={{ alignItems: 'flex-start' }}>
            <Foto className="cw-f3-foto-72" />
            <div className="cw-f3-pila" style={{ gap: 2 }}>
              <p className="cl-cuerpo-fuerte">{rifa.nombre}</p>
              <p className="cl-pie cw-f3-fila" style={{ gap: 4 }}>
                {rifador.nombre}
                {rifador.verificado && <Insignia />}
              </p>
            </div>
          </div>
          <dl className="cw-f3-filas">
            <div>
              <dt>Número</dt>
              <dd>{compra.numeros.join(', ')}</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd>{pesos(total)}</dd>
            </div>
            <div style={{ alignItems: 'flex-start' }}>
              <dt>Sorteo</dt>
              <dd>
                {fechaHora(rifa.fechaSorteo)}
                <br />
                {nombreLoteria(rifa.loteria)}
              </dd>
            </div>
          </dl>
          {compra.estado === 'aprobado' && pagadoEn ? (
            <p className="cw-f3-temporizador">
              <Icono nombre="check-circulo" tam={20} />
              Pago aprobado
            </p>
          ) : compra.reserva && compra.estado !== 'vencida' ? (
            <TemporizadorReserva segundos={segundos} />
          ) : (
            <p className="cw-f3-temporizador">
              <Icono nombre="reloj" tam={20} />
              Sin reservar todavía
            </p>
          )}
          <SelloRes rifa={rifa} />
          <p className="cw-f3-nota">
            <Icono nombre="candado" />
            El Asistente de Clover no ve ni guarda los datos de tu tarjeta.
          </p>
          <Responsable />
        </>
      )}
    </PanelContexto>
  );
}
