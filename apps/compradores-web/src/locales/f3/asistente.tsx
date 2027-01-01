'use client';

/**
 * C30 · Asistente y C31 · Compra guiada en el chat. Responde con el guion del repositorio y siempre
 * se identifica como inteligencia artificial. Reservar y pagar piden confirmación explícita: el
 * asistente solo propone; la persona elige «Sí, reservar» y luego «Confirmar y pagar».
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AVISO_TARJETA,
  ErrorDatos,
  fecha,
  fechaHora,
  hora,
  nombreLoteria,
  pareceTarjeta,
  pesos,
  reservaPorVencer,
  segundosRestantes,
  temporizador,
  MEDIOS_PAGO,
  nivelDe,
  type Boleto,
  type BoletoConRifa,
  type Comprador,
  type MedioPago,
  type Mensaje,
  type Reserva,
  type ResultadoPago,
  type RespuestaAsistente,
  type Rifa,
  frenoDe,
  type FrenoDeCompra,
} from '@clover/datos-compradores';
import { pegarPesos } from '@/locales/cuenta2026/regalo-piezas';
import { Boleto as BoletoPieza, Chip, FRASE_SIN_AUTORIZACION, Numero } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useConsulta } from '@/datos/consulta';
import { useControl } from '@/datos/control';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { AyudaDelAsistente } from '@/locales/control/asistente';
import { Esqueleto, Icono, Responsable } from '@/locales';
import { FotoRifa } from '@/locales/kit';
import { AvatarAsistente, compartir, copiar, Modal, Sello, sorteaEl } from './comunes';
import { AvisoBloqueo, AvisoCandado, CabeceraChat, FranjaSinRed, Hilo, PanelContexto, Redactar, textoDia, textoPlano, useMensajes } from './chat';
import { useReportar } from './reportar';
import { useCelular } from './celular';
import { BienvenidaCelular, ComoFunciona, destino, PresentacionCelular, RelojCelular, RespuestaCelular, SugerenciasCelular, useFicha } from './asistente-celular';
import { Pasarela, PasarelaPlegada, type PagoEnChat } from './pasarela';
import { usePasoCodigo, type PasoCodigo } from '@/locales/f1/cobro';
import { ErrorHilo, EsqueletoHilo } from './uno-a-uno';
import { BotonesPorLugar, PropuestaVarios } from '@/locales/compra2026/asistente-extra';
import { ubicacionParaCompra } from '@/locales/registro/ubicacion';
import { TITULO_PAUSA, pausaDeError } from '@/locales/ventas-pausa';

/** Respuesta del asistente cuando las ventas están en pausa (A-14). [pendiente de comp/] */
function textoPausa(pausa: { motivo?: string }, conReserva: boolean): string {
  return `${TITULO_PAUSA}.${pausa.motivo ? ` ${pausa.motivo}` : ''}${conReserva ? ' Tu reserva no se cobró.' : ''} Mientras tanto no puedo reservar ni pagar.`;
}

const LINEA_IA = 'Es una inteligencia artificial y puede equivocarse';
const SUGERENCIAS = ['Rifas de tecnología', 'Menos de $ 50.000', '¿Cómo se elige al ganador?', 'Mis boletos'];
const SUGERENCIAS_INICIO = ['Rifas de motos por menos de $ 100.000', '¿Cómo sé que una rifa es confiable?', '¿Cuándo juegan mis boletos?', '¿Cómo reclamo un premio?'];
const PUEDE: [NombreIcono, string][] = [
  ['buscar', 'Buscar rifas y números libres'],
  ['autorizacion', 'Explicar garantías y resultados'],
  ['boleto', 'Acompañarte a comprar'],
];
const NO_HACE = [
  'No ve ni guarda los datos de tu tarjeta.',
  'No recomienda números por suerte ni predice resultados.',
  'No reserva ni paga sin que lo confirmes.',
];
/** La bienvenida ya se presenta: el saludo guardado en el historial no se repite. */
const esPresentacion = (i: Item) => i.k === 'ia' && /Soy el Asistente de Clover/.test(i.r.texto);

const RESERVA_OTRA_VEZ = '¿Lo reservo otra vez?';

/* --- Modelo del hilo ------------------------------------------------------- */

type Item =
  | { k: 'yo'; id: string; texto: string; fecha: string }
  | { k: 'ia'; id: string; r: RespuestaAsistente; fecha: string; compra?: boolean }
  | { k: 'pensando'; id: string; fecha: string }
  | { k: 'fallo'; id: string; pregunta: string; fecha: string }
  | { k: 'plegada'; id: string; texto: string; dato?: string; fecha: string }
  | { k: 'reservado'; id: string; fecha: string }
  | { k: 'freno'; id: string; fecha: string; texto: string; ir: { texto: string; ruta: string }; otra?: { texto: string; rifaId: string; numeros: string[] } }
  | { k: 'pasarela'; id: string; fecha: string };

type EstadoCompra = 'confirmar' | 'reservando' | 'pago' | 'procesando' | 'sin_confirmar' | 'aprobado' | 'vencida';
interface Compra {
  rifaId: string;
  numeros: string[];
  /** `sin_confirmar`: falló la conexión al pagar y la reserva sigue. */
  estado: EstadoCompra;
  /** `vencida` porque la pasarela rechazó el pago, no por el tiempo. */
  porRechazo?: boolean;
  /** La del pago aprobado, para reclamos. */
  referencia?: string;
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

/** En celular, lo que pasó con la reserva va en la misma respuesta que ofrece volver a reservar. */
const textoLibres = (c: Compra | null) => `${c?.porRechazo ? 'El pago no pasó' : 'Se acabó el tiempo'} y ${(c?.numeros.length ?? 1) > 1 ? 'los números quedaron libres' : `el ${c?.numeros[0] ?? 'número'} quedó libre`}. No se cobró nada.`;

const ahoraIso = () => new Date().toISOString();

/* --- Pantalla --------------------------------------------------------------- */

export function Asistente() {
  const repo = useRepositorio();
  const router = useRouter();
  const reportar = useReportar();
  const celular = useCelular();
  const { cerrarPanel } = useMensajes();
  const { comprador } = useSesion();
  const { recargar: recargarControl } = useControl();
  // Lo de otro día: la pausa se toma desde «Tu control», no desde un mensaje viejo.
  const [viejos, setViejos] = useState<ReadonlySet<string>>(new Set());
  const historial = useConsulta((r) => r.mensajes('asistente'), []);
  const misBoletos = useConsulta((r) => r.boletos().catch(() => [] as BoletoConRifa[]), []);
  const [items, setItems] = useState<Item[] | null>(null);
  const [respondidas, setRespondidas] = useState<string[]>([]);
  const [compra, setCompra] = useState<Compra | null>(null);
  const [boletosNuevos, setBoletosNuevos] = useState<Boleto[]>([]);
  const [pagadoEn, setPagadoEn] = useState<string | null>(null);
  const [rechazo, setRechazo] = useState(false);
  const [errorCobro, setErrorCobro] = useState<string | null>(null);
  const [medioUsado, setMedioUsado] = useState<MedioPago>('tarjeta');
  const [tarjetaEnChat, setTarjetaEnChat] = useState(false);
  const [enLinea, setEnLinea] = useState(true);
  const [como, setComo] = useState(false);
  const n = useRef(0);
  const turno = useRef(0);
  const nuevoId = () => `ia-local-${++n.current}`;

  // El hilo empieza con lo que guarda el repositorio; las respuestas nuevas son eco local.
  if (historial.estado === 'listo' && items === null) {
    const inicial = historial.datos.map(desdeRepositorio).filter((i) => !esPresentacion(i));
    setItems(inicial);
    setViejos(new Set(inicial.map((i) => i.id)));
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

  /** Su límite o su pausa no dejan: se dice cuánto sí alcanza y dónde verlo. */
  const porControl = (f: FrenoDeCompra, rifaId: string, numeros: string[]) => {
    void recargarControl();
    const base = { k: 'freno' as const, id: nuevoId(), fecha: ahoraIso() };
    if (f.tipo !== 'limite') {
      const falta = f.tipo === 'falta_limite';
      return agregar({ ...base, texto: f.mensaje, ir: { texto: falta ? 'Poner un límite' : 'Ver tu control', ruta: falta ? '/perfil/control?abrir=limite' : '/perfil/control' } });
    }
    const cabe = f.alcanzan > 0 && f.alcanzan < numeros.length;
    agregar({
      ...base,
      texto: cabe ? `${f.mensaje} Te alcanza para ${f.alcanzan}.` : f.mensaje,
      ir: { texto: 'Ver mi límite', ruta: '/perfil/control' },
      ...(cabe ? { otra: { texto: `Reservar ${f.alcanzan} · ${pesos(f.alcanzan * f.precio, f.moneda)}`, rifaId, numeros: numeros.slice(0, f.alcanzan) } } : {}),
    });
  };

  const reservar = async (itemId: string, rifaId: string, numeros: string[]) => {
    setRespondidas((r) => [...r, itemId]);
    agregar({ k: 'yo', id: nuevoId(), texto: numeros.length > 1 ? `Sí, reservar los ${numeros.length}` : 'Sí, reservar', fecha: ahoraIso() });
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
      const freno = frenoDe(e);
      if (freno) return porControl(freno, rifaId, numeros);
      const enPausa = pausaDeError(e);
      if (enPausa) {
        agregar({ k: 'ia', id: nuevoId(), fecha: ahoraIso(), r: { texto: textoPausa(enPausa, false) } });
        return;
      }
      if (e instanceof ErrorDatos && e.codigo === 'no_disponible' && numeros[0]) {
        // El guion propone números libres cercanos.
        const r = await repo.preguntarAsistente(`¿Está libre el ${numeros[0]}?`).catch(() => null);
        agregar({ k: 'ia', id: nuevoId(), fecha: ahoraIso(), r: r ?? { texto: e.message } });
      } else if (e instanceof ErrorDatos && (e.codigo === 'compra_minima' || e.codigo === 'fuera_de_lugar')) {
        agregar({ k: 'ia', id: nuevoId(), fecha: ahoraIso(), r: { texto: e.message } });
      } else {
        agregar({ k: 'fallo', id: nuevoId(), pregunta: `¿Está libre el ${numeros[0] ?? ''}?`, fecha: ahoraIso() });
      }
    }
  };

  /** El pago ya tiene respuesta: el boleto en el hilo, o los números libres. */
  const acabar = async (compra: Compra, r: Exclude<ResultadoPago, { estado: 'codigo' }>) => {
    if (r.estado === 'aprobado') {
      const cuando = ahoraIso();
      setPagadoEn(cuando);
      setBoletosNuevos(r.boletos);
      setCompra({ ...compra, estado: 'aprobado', referencia: r.referencia });
      agregar({
        k: 'ia',
        id: nuevoId(),
        fecha: cuando,
        compra: true,
        r: {
          texto:
            r.boletos.length > 1
              ? `Pago aprobado. Tus ${r.boletos.length} boletos ya están a tu nombre.`
              : celular
                ? `Pago aprobado. El ${r.boletos[0]?.numero ?? ''} es tuyo.`
                : `Pago aprobado. Tu boleto ${r.boletos.map((b) => b.numero).join(', ')} ya está a tu nombre.`,
          boletos: r.boletos.map((b) => b.id),
          textoFinal: 'Te uniste al canal de la rifa.',
        },
      });
      misBoletos.recargar();
    } else {
      // Aquí se vuelve a reservar: los números de antes se sueltan.
      if (r.estado === 'rechazado' && compra.reserva) await repo.liberarReserva(compra.reserva.id).catch(() => undefined);
      vencer(r.estado === 'rechazado');
    }
  };

  const codigo = usePasoCodigo(compra?.reserva?.id ?? '', {
    esperaMs: 0,
    alEsperar: () => setCompra((c) => c && { ...c, estado: 'procesando' }),
    alVolver: () => setCompra((c) => c && { ...c, estado: 'pago' }),
    alTerminar: (pago) => {
      if (compra) void acabar(compra, pago);
    },
  });

  const pagar = async (medio: MedioPago, { rechaza, cobro }: PagoEnChat) => {
    if (!compra?.reserva) return;
    setErrorCobro(null);
    setMedioUsado(medio);
    setCompra({ ...compra, estado: 'procesando' });
    setRechazo(false);
    try {
      const { ubicacion } = await ubicacionParaCompra();
      const pago = await repo.pagar(compra.reserva.id, medio, { ...(rechaza ? { simularRechazo: true } : {}), ...(ubicacion ? { ubicacion } : {}), ...(cobro ? { cobro } : {}) });
      if (pago.estado === 'codigo') {
        setCompra({ ...compra, estado: 'pago' });
        return codigo.abrir();
      }
      await acabar(compra, pago);
    } catch (e) {
      const freno = frenoDe(e);
      if (freno) {
        // No se cobró: los números quedan libres.
        setCompra(null);
        await repo.liberarReserva(compra.reserva.id).catch(() => undefined);
        return porControl(freno, compra.rifaId, compra.numeros);
      }
      const enPausa = pausaDeError(e);
      if (enPausa) {
        setCompra({ ...compra, estado: 'sin_confirmar' });
        agregar({ k: 'ia', id: nuevoId(), fecha: ahoraIso(), r: { texto: textoPausa(enPausa, true) } });
        return;
      }
      setCompra({ ...compra, estado: 'sin_confirmar' });
      if (cobro && e instanceof ErrorDatos && e.codigo === 'datos_invalidos') return setErrorCobro(e.message);
      setRechazo(true);
    }
  };

  /** Se acabó el tiempo o la pasarela rechazó el pago: los números quedaron libres. */
  const vencer = useCallback((porRechazo = false) => {
    setCompra((c) => (c && c.estado !== 'aprobado' ? { ...c, estado: 'vencida', porRechazo } : c));
    setItems((l) => [
      ...(l ?? []),
      {
        k: 'ia',
        id: `ia-vencida-${++n.current}`,
        fecha: ahoraIso(),
        r: { texto: RESERVA_OTRA_VEZ },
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
    if (compra?.reserva && segundos === 0 && (compra.estado === 'pago' || compra.estado === 'sin_confirmar')) vencer();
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
  const ultima = lista[lista.length - 1];
  const ultimaIa = [...lista].reverse().find((i) => i.k === 'ia');

  const reservaViva = compra?.estado === 'pago' || compra?.estado === 'procesando' || compra?.estado === 'sin_confirmar';

  return (
    <>
      <section className={`cw-m-chat cw-ia${inicio ? ' cw-ia--inicio' : ''}`} aria-label="Asistente de Clover">
        <CabeceraChat
          avatar={<AvatarAsistente tam={42} />}
          nombre="Asistente de Clover"
          subtitulo="Inteligencia artificial"
          textoPanel={enPanel ? 'Ver tu compra' : 'Qué puede hacer'}
          tituloMenu="Tu asistente"
          enCelular={[
            { texto: 'Conversación nueva', icono: 'crear', alElegir: nueva },
            ...(ultimaIa ? [{ texto: 'Reportar una respuesta', icono: 'reportar' as const, alElegir: () => reportar('respuesta', ultimaIa.id) }] : []),
            { texto: 'Cómo funciona el asistente', icono: 'info', alElegir: () => setComo(true) },
          ]}
          opciones={[
            { texto: 'Conversación nueva', icono: 'editar', alElegir: nueva },
            ...(ultimaIa ? [{ texto: 'Reportar una respuesta', icono: 'reportar' as const, alElegir: () => reportar('respuesta', ultimaIa.id) }] : []),
            { texto: 'Lo que hace y lo que no', icono: 'info', alElegir: () => setComo(true) },
          ]}
        />
        <FranjaSinRed texto="Sin conexión. Tu pregunta se enviará cuando vuelvas a tener internet." />
        {historial.estado === 'error' ? (
          <ErrorHilo titulo="No pude responder ahora" alReintentar={historial.recargar} />
        ) : items === null ? (
          <EsqueletoHilo />
        ) : inicio && celular ? (
          <BienvenidaCelular nombre={comprador?.nombre} sugerencias={SUGERENCIAS_INICIO} alPreguntar={(t) => void preguntar(t)} />
        ) : inicio ? (
          <div className="cw-ia-bienvenida">
            <div className="cw-ia-bienvenida__bloque">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/marca/clover_simbolo_negativo_sinfondo.svg" alt="" width={36} height={36} />
              <h2>
                Hola{comprador?.nombre ? `, ${comprador.nombre}` : ''}.
                <br />
                ¿Qué buscas hoy?
              </h2>
            </div>
            <div className="cw-ia-bienvenida__opciones" role="group" aria-label="Sugerencias">
              {SUGERENCIAS_INICIO.map((s) => (
                <button key={s} type="button" onClick={() => void preguntar(s)}>
                  {s.replaceAll('$ ', '$\u00a0')}
                  <Icono nombre="adelante" tam={20} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <Hilo etiqueta="Conversación con el asistente" cuenta={lista.length}>
            {celular && (
              <Respuesta>
                <PresentacionCelular />
              </Respuesta>
            )}
            {conDiasItems(lista, (i) => {
              switch (i.k) {
                case 'yo':
                  return (
                    <div key={i.id} className="cw-m-msj is-propia">
                      <div className="cl-burbuja cl-burbuja--propia">
                        {i.texto}
                        {celular && <span className="cl-burbuja__hora">{hora(i.fecha)}</span>}
                      </div>
                    </div>
                  );
                case 'pensando':
                  return (
                    <Respuesta key={i.id}>
                      <p className="cw-ia-pensando" role="status">
                        <span aria-hidden="true">
                          <i />
                          <i />
                          <i />
                        </span>
                        Pensando…
                      </p>
                    </Respuesta>
                  );
                case 'fallo':
                  return (
                    <Respuesta key={i.id}>
                      <p>No pude responder ahora. Intenta de nuevo.</p>
                      <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => void preguntar(i.pregunta, i.id)}>
                        Reintentar
                      </button>
                    </Respuesta>
                  );
                case 'plegada':
                  return <PasarelaPlegada key={i.id} texto={i.texto} dato={i.dato} />;
                case 'reservado':
                  return (
                    <Respuesta key={i.id}>
                      <p>
                        {celular ? `Listo, ${(compra?.numeros.length ?? 0) > 1 ? `los ${compra?.numeros.length} números están reservados` : `el ${compra?.numeros[0] ?? 'número'} está reservado`} a tu nombre. Paga en el formulario de la pasarela: yo no veo los datos de tu tarjeta.` : <>
                        {(compra?.numeros.length ?? 0) > 1 ? `Listo, tus ${compra?.numeros.length} números están reservados` : `Listo, el ${compra?.numeros.join(', ')} está reservado`} a tu nombre. Paga en el formulario de la pasarela de pagos. Yo no veo los datos de
                        tu tarjeta.</>}
                      </p>
                      {compra?.reserva && reservaViva && (celular ? <RelojCelular numeros={compra.numeros} segundos={segundos} /> : <TemporizadorReserva segundos={segundos} />)}
                    </Respuesta>
                  );
                case 'freno':
                  return (
                    <Respuesta key={i.id}>
                      <p>{pegarPesos(i.texto)}</p>
                      <div className="cw-ia-botones">
                        {i.otra && !respondidas.includes(i.id) && (
                          <button type="button" className="cl-btn cl-btn--compra" onClick={() => i.otra && void reservar(i.id, i.otra.rifaId, i.otra.numeros)}>
                            {pegarPesos(i.otra.texto)}
                          </button>
                        )}
                        <Link className="cl-btn cl-btn--secundario" href={i.ir.ruta}>
                          {i.ir.texto}
                        </Link>
                      </div>
                    </Respuesta>
                  );
                case 'pasarela':
                  return (
                    <PasoPasarela
                      key={i.id}
                      compra={compra}
                      medio={medioUsado}
                      rechazo={rechazo}
                      enLinea={enLinea}
                      pagadoEn={pagadoEn}
                      errorCobro={errorCobro}
                      paso={codigo.paso}
                      alDejarCodigo={codigo.cerrar}
                      alPagar={(m, pago) => void pagar(m, pago)}
                    />
                  );
                case 'ia': {
                  const vencida = i.r.texto === RESERVA_OTRA_VEZ && compra?.estado === 'vencida';
                  return (
                    <RespuestaIa
                      key={i.id}
                      id={i.id}
                      r={vencida && celular ? { texto: textoLibres(compra) } : i.r}
                      compra={i.compra}
                      boletos={boletos}
                      boletosNuevos={boletosNuevos}
                      reserva={compra?.reserva}
                      comprador={comprador}
                      respondida={respondidas.includes(i.id)}
                      vieja={viejos.has(i.id)}
                      alPreguntar={(t) => void preguntar(t)}
                      alReservar={(rifaId, numeros) => void reservar(i.id, rifaId, numeros)}
                      alCambiarNumero={(rifaId) => router.push(`/rifas/${rifaId}/numeros`)}
                      extra={
                        vencida && compra ? (
                          <div className="cw-ia-botones">
                            <button type="button" className="cl-btn" onClick={() => void reservar(i.id, compra.rifaId, compra.numeros)}>
                              Volver a reservar
                            </button>
                            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => router.push(`/rifas/${compra.rifaId}/numeros`)}>
                              {celular && compra.numeros.length > 1 ? 'Elegir otros números' : 'Elegir otro número'}
                            </button>
                          </div>
                        ) : undefined
                      }
                    />
                  );
                }
              }
            })}
            {!celular && !compraAbierta && enLinea && ultima?.k === 'ia' && !ultima.r.sugerencias?.length && (
              <div className="cw-ia-chips" role="group" aria-label="Sugerencias">
                {SUGERENCIAS.map((s) => (
                  <Chip key={s} alPresionar={() => void preguntar(s)}>
                    {s.replaceAll('$ ', '$\u00a0')}
                  </Chip>
                ))}
              </div>
            )}
          </Hilo>
        )}
        <Redactar
          marcador="Pregúntale al asistente"
          sugerencias={celular && items !== null && !inicio && !reservaViva ? <SugerenciasCelular sugerencias={SUGERENCIAS} alPreguntar={(t) => void preguntar(t)} /> : undefined}
          ayuda="Pregunta lo que quieras"
          alEnviar={enviar}
          avisoTelefono={false}
          ocupado={lista.some((i) => i.k === 'pensando')}
          alDetener={detener}
          bloqueoExterno={tarjetaEnChat ? celular ? <AvisoCandado texto={AVISO_TARJETA} /> : <AvisoBloqueo texto={AVISO_TARJETA} /> : undefined}
          pie={LINEA_IA}
        />
      </section>

      {enPanel ? (
        <PanelCompra compra={enPanel} segundos={segundos} pagadoEn={pagadoEn} />
      ) : (
        <PanelContexto titulo="Qué puede hacer">
          <div className="cw-m-tarjeta cw-ia-puede">
            <h2>Qué puede hacer</h2>
            <ListaPuede />
            <button
              type="button"
              className="cl-btn cl-btn--secundario cl-btn--compacto cl-btn--bloque"
              onClick={() => {
                cerrarPanel();
                setComo(true);
              }}
            >
              Lo que hace y lo que no
            </button>
          </div>
          <p className="cw-m-letra">No ve ni guarda los datos de tu tarjeta. No recomienda números por suerte.</p>
        </PanelContexto>
      )}

      {celular && <ComoFunciona abierto={como} alCerrar={() => setComo(false)} />}
      <Modal
        abierto={como && !celular}
        alCerrar={() => setComo(false)}
        titulo="Lo que hace y lo que no"
        ancho={520}
        pie={
          <button type="button" className="cl-btn" onClick={() => setComo(false)}>
            Entendido
          </button>
        }
      >
        <h3 className="cw-m-subtitulo">Puede</h3>
        <ListaPuede />
        <h3 className="cw-m-subtitulo cw-ia-no">No hace</h3>
        <ul className="cw-ia-lista">
          {NO_HACE.map((t) => (
            <li key={t}>
              <span className="cw-ia-caja cw-ia-caja--gris">
                <Icono nombre="cerrar" tam={20} />
              </span>
              {t}
            </li>
          ))}
        </ul>
        <p className="cw-m-letra">{LINEA_IA}: antes de comprar, mira los datos en la ficha de la rifa.</p>
      </Modal>
    </>
  );
}

function ListaPuede() {
  return (
    <ul className="cw-ia-lista">
      {PUEDE.map(([icono, t]) => (
        <li key={t}>
          <span className="cw-ia-caja">
            <Icono nombre={icono} tam={20} />
          </span>
          {t}
        </li>
      ))}
    </ul>
  );
}

/** Separador de día antes del primer mensaje de cada día. */
function conDiasItems(lista: Item[], pintar: (i: Item) => ReactNode): ReactNode[] {
  const salida: ReactNode[] = [];
  let ultimo = '';
  lista.forEach((i) => {
    const dia = fecha(i.fecha);
    if (dia !== ultimo) {
      salida.push(
        <p key={`dia-${i.id}`} className="cw-m-dia">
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

/** Respuesta sin burbuja: el símbolo de Clover a la izquierda y el contenido al lado. */
function Respuesta({ children, sigue }: { children: ReactNode; /** En celular: lo mismo que la respuesta de arriba, sin repetir el símbolo. */ sigue?: boolean }) {
  return (
    <div className={`cw-ia-respuesta${sigue ? ' cs-sigue' : ''}`}>
      <AvatarAsistente tam={32} />
      <div className="cw-ia-respuesta__cuerpo">
        <span className="cl-oculto">Asistente de Clover, inteligencia artificial, dice: </span>
        {children}
      </div>
    </div>
  );
}

function AccionesIa({ id, texto }: { id: string; texto: string }) {
  const reportar = useReportar();
  return (
    <div className="cw-ia-acciones">
      <button type="button" className="cl-btn-icono" aria-label="Copiar" title="Copiar" onClick={() => void copiar(textoPlano(texto), 'Copiamos el mensaje.')}>
        <Icono nombre="copiar" tam={20} />
      </button>
      <button type="button" className="cl-btn-icono" aria-label="Reportar esta respuesta" title="Reportar esta respuesta" onClick={() => reportar('respuesta', id)}>
        <Icono nombre="reportar" tam={20} />
      </button>
    </div>
  );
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
  vieja,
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
  vieja?: boolean;
  alPreguntar?: (t: string) => void;
  alReservar?: (rifaId: string, numeros: string[]) => void;
  alCambiarNumero?: (rifaId: string) => void;
  extra?: ReactNode;
}) {
  const g = useFicha(r.garantiasDe);
  const celular = useCelular();
  const libres = /ya no está disponible/.test(r.texto) ? (r.texto.split('libres:')[1]?.match(/\b\d{4}\b/g) ?? []) : [];
  const principal = r.acciones?.find((a) => a.destino === 'completar_cuenta');
  const otras = compra ? [] : (r.acciones ?? []).filter((a) => a.destino !== 'completar_cuenta');
  // Lo que se dice de las garantías sale de los datos de la rifa, no del texto de la respuesta: nunca promete de más.
  const texto = r.garantiasDe && g.datos ? textoGarantias(g.datos.rifa) : libres.length > 0 ? 'Ese ya se vendió. Estos están libres y son parecidos:' : r.texto;
  const compactos = compra ? [] : (r.boletos ?? []).map((bid) => boletos.find((x) => x.boleto.id === bid)).filter((b): b is BoletoConRifa => b !== undefined);
  if (r.garantiasDe && g.estado === 'cargando') {
    return (
      <Respuesta>
        <Esqueleto alto={240} />
      </Respuesta>
    );
  }
  if (celular) {
    return (
      <Respuesta>
        <RespuestaCelular
          id={id}
          texto={libres.length > 0 ? r.texto : texto}
          r={r}
          garantias={g.datos ?? null}
          libres={libres}
          compra={compra ?? false}
          boletos={boletos}
          boletosNuevos={boletosNuevos}
          reserva={reserva}
          comprador={comprador ?? null}
          respondida={respondida ?? false}
          vieja={vieja ?? false}
          alPreguntar={(t) => alPreguntar?.(t)}
          alReservar={(rifaId, numeros) => alReservar?.(rifaId, numeros)}
          alCambiarNumero={(rifaId) => alCambiarNumero?.(rifaId)}
          extra={extra}
        />
      </Respuesta>
    );
  }
  return (
    <Respuesta>
      <p>{texto}</p>
      {libres.length > 0 && (
        <div className="cw-ia-libres" role="group" aria-label="Números libres">
          {libres.map((nmr) => (
            <Numero key={nmr} numero={nmr} estado="libre" onClick={() => alPreguntar?.(`¿Está libre el ${nmr}?`)} />
          ))}
        </div>
      )}
      {r.rifas?.map((rid) => <TarjetaIa key={rid} rifaId={rid} alComprar={(nombre) => alPreguntar?.(`Quiero reservar un número de ${nombre}`)} />)}
      {r.rifas && r.rifas.length > 0 && <Responsable />}
      {g.datos && <GarantiasIa rifa={g.datos.rifa} />}
      {r.confirmacion && (
        <Propuesta
          rifaId={r.confirmacion.rifaId}
          numeros={r.confirmacion.numeros}
          pregunta={r.confirmacion.pregunta}
          comprador={comprador}
          respondida={respondida}
          alReservar={() => alReservar?.(r.confirmacion?.rifaId ?? '', r.confirmacion?.numeros ?? [])}
          alCambiar={() => alCambiarNumero?.(r.confirmacion?.rifaId ?? '')}
        />
      )}
      {compra &&
        r.boletos?.map((bid) => (
          <BoletoPagado key={bid} b={boletos.find((x) => x.boleto.id === bid)} nuevo={boletosNuevos.find((x) => x.id === bid)} reserva={reserva} />
        ))}
      {compactos.length > 0 && <MisBoletos boletos={compactos} />}
      {r.textoFinal && <p className={compra ? 'cw-m-letra' : undefined}>{r.textoFinal}</p>}
      {compra && r.boletos && <Responsable />}
      {principal && (
        <Link className="cl-btn" href={destino(principal)}>
          {principal.texto}
        </Link>
      )}
      {otras.length > 0 && (
        <div className="cw-ia-botones">
          {otras.map((a, i) => (
            <Link key={`${a.destino}-${a.id ?? ''}`} className={`cl-btn${i > 0 || r.porLugar ? ' cl-btn--secundario' : ''}`} href={destino(a)}>
              {a.texto}
            </Link>
          ))}
        </div>
      )}
      {r.ayudaJuego && <AyudaDelAsistente linea={r.ayudaJuego.linea} {...(vieja ? { vieja } : {})} />}
      {r.porLugar && <BotonesPorLugar {...(r.porLugar.ciudad ? { ciudad: r.porLugar.ciudad } : {})} />}
      {extra}
      <AccionesIa id={id} texto={texto} />
      {r.sugerencias && r.sugerencias.length > 0 && (
        <div className="cw-ia-chips" role="group" aria-label="Sugerencias">
          {r.sugerencias.map((s) => (
            <Chip key={s} alPresionar={() => alPreguntar?.(s)}>
              {s.replaceAll('$ ', '$\u00a0')}
            </Chip>
          ))}
        </div>
      )}
    </Respuesta>
  );
}

function TarjetaIa({ rifaId, alComprar }: { rifaId: string; alComprar: (nombre: string) => void }) {
  const f = useFicha(rifaId);
  // Si la rifa no se puede leer, el mensaje sigue sin la tarjeta (no se queda cargando).
  if (f.estado === 'error') return null;
  if (!f.datos) return <Esqueleto alto={300} />;
  const { rifa } = f.datos;
  return (
    <div className="cw-ia-tarjeta cw-ia-rifa">
      <div className="cw-ia-rifa__foto">
        <FotoRifa rifa={rifa} />
      </div>
      <b>{rifa.nombre}</b>
      <small>{sorteaEl(rifa)}</small>
      <p className="cw-ia-rifa__precio">
        <strong>{pesos(rifa.precioBoleto, rifa.moneda)}</strong>
        <Sello rifa={rifa} />
      </p>
      <div className="cw-ia-pares">
        <Link className="cl-btn cl-btn--secundario" href={`/rifas/${rifa.id}`}>
          Ver la rifa
        </Link>
        {rifa.estado === 'en_venta' && (
          <button type="button" className="cl-btn" onClick={() => alComprar(rifa.nombre)}>
            Comprar
          </button>
        )}
      </div>
    </div>
  );
}

const textoGarantias = (rifa: Rifa) =>
  nivelDe(rifa) === 'cinco'
    ? 'Esta rifa tiene las cinco garantías. Cada una tiene su comprobante en la ficha.'
    : 'Clover revisó a quien rifa y el premio. Todavía no tiene autorización de operador.';

function GarantiasIa({ rifa }: { rifa: Rifa }) {
  const g = rifa.garantias;
  const cinco = nivelDe(rifa) === 'cinco';
  const filas: { icono: NombreIcono; texto: string; ok: boolean; apoyo?: string }[] = [
    { icono: 'autorizacion', texto: 'Rifador verificado', ok: g.rifadorVerificado },
    { icono: 'premio', texto: 'Premio verificado', ok: g.premioVerificado },
    ...(cinco
      ? [
          { icono: 'verificado' as const, texto: 'Autorización', ok: true, apoyo: g.autorizacion },
          { icono: 'poliza' as const, texto: g.respaldo ? 'Entrega respaldada' : 'Póliza vigente', ok: g.polizaVigente },
          { icono: 'derechos-pagados' as const, texto: 'Derechos pagados', ok: g.derechosPagados },
        ]
      : [{ icono: 'reloj' as const, texto: 'Autorización', ok: false, apoyo: 'Todavía no la tiene' }]),
  ];
  return (
    <ul className="cw-ia-tarjeta cw-ia-filas">
      {filas.map((f) => (
        <li key={f.texto}>
          <span className={`cw-ia-caja${f.ok ? '' : ' cw-ia-caja--gris'}`}>
            <Icono nombre={f.icono} tam={20} />
          </span>
          <span className="cw-m-fila__texto">
            <b>{f.texto}</b>
            {f.apoyo && <small>{f.apoyo}</small>}
          </span>
          {f.ok ? <Icono nombre="check" tam={20} etiqueta="Al día" /> : !f.apoyo && <small>Pendiente</small>}
        </li>
      ))}
    </ul>
  );
}

/** La compra propuesta: nada se reserva sin tocar «Sí, reservar». */
function Propuesta({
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
  if (!f.datos) return <Esqueleto alto={280} />;
  const { rifa, rifador } = f.datos;
  if (numeros.length > 1)
    return (
      <>
        <PropuestaVarios
          rifa={rifa}
          numeros={numeros}
          respondida={respondida ?? false}
          ocupado={ocupado}
          alReservar={() => {
            setOcupado(true);
            alReservar();
          }}
          alCambiar={alCambiar}
        />
        <Responsable />
      </>
    );
  return (
    <>
      <div className="cw-ia-propuesta">
        <p className="cw-ia-propuesta__rifa">
          {rifa.nombre}
          <span className="cl-oculto"> · {rifador.nombre}</span>
        </p>
        <div className="cw-ia-propuesta__numero">
          <strong className={numeros.length > 1 ? 'is-varios' : undefined}>
            <span className="cl-oculto">{numeros.length === 1 ? 'Boleto ' : 'Boletos '}</span>
            {numeros.join(' · ')}
          </strong>
          <span>
            Total
            <b>{pesos(rifa.precioBoleto * numeros.length, rifa.moneda)}</b>
          </span>
        </div>
        <p>
          {fechaHora(rifa.fechaSorteo)} · {nombreLoteria(rifa.loteria)}
          {comprador && (
            <>
              <br />A nombre de {comprador.nombre} {comprador.apellido}
              {comprador.documentoTerminaEn && `, C.C. *${comprador.documentoTerminaEn}`}
            </>
          )}
        </p>
        <Sello rifa={rifa} />
        {!respondida && (
          <>
            <p>{pregunta}</p>
            <button
              type="button"
              className="cl-btn cl-btn--compra cl-btn--bloque"
              disabled={ocupado}
              onClick={() => {
                setOcupado(true);
                alReservar();
              }}
            >
              {ocupado ? 'Reservando…' : 'Sí, reservar'}
            </button>
          </>
        )}
      </div>
      {!respondida && (
        <button type="button" className="cl-enlace cw-ia-cambiar" onClick={alCambiar}>
          Cambiar número
        </button>
      )}
      <Responsable />
    </>
  );
}

function TemporizadorReserva({ segundos }: { segundos: number }) {
  const alerta = reservaPorVencer(segundos);
  return (
    <span className={`cw-ia-reloj${alerta ? ' is-por-vencer' : ''}`} role="timer" aria-live={alerta ? 'assertive' : 'off'}>
      Tu reserva vence en <b data-duracion>{temporizador(segundos)}</b>
    </span>
  );
}

function PasoPasarela({
  compra,
  medio,
  rechazo,
  enLinea,
  pagadoEn,
  errorCobro,
  paso,
  alDejarCodigo,
  alPagar,
}: {
  compra: Compra | null;
  medio: MedioPago;
  rechazo: boolean;
  enLinea: boolean;
  pagadoEn: string | null;
  errorCobro: string | null;
  paso: PasoCodigo | null;
  alDejarCodigo: () => void;
  alPagar: (m: MedioPago, pago: PagoEnChat) => void;
}) {
  const f = useFicha(compra?.rifaId);
  const celular = useCelular();
  if (!compra?.reserva || !f.datos) return null;
  const { reserva } = compra;
  const numero = reserva.numeros.join(', ');
  if (compra.estado === 'aprobado' && pagadoEn) {
    return <PasarelaPlegada texto="Pago aprobado" dato={`${pesos(reserva.total, reserva.moneda)} · ${fechaHora(pagadoEn)}${compra.referencia ? ` · Ref. ${compra.referencia}` : ''}`} />;
  }
  if (compra.estado === 'vencida' && celular) {
    const libre = reserva.numeros.length > 1 ? 'los números quedaron libres' : `el ${numero} quedó libre`;
    return <PasarelaPlegada texto={compra.porRechazo ? 'La pasarela rechazó el pago. No se hizo ningún cobro.' : `Tu reserva venció y ${libre}. No se cobró nada.`} />;
  }
  if (compra.estado === 'vencida') {
    return (
      <Respuesta>
        <p role="status">{compra.porRechazo ? 'El pago no pasó' : 'Se acabó el tiempo'} y {reserva.numeros.length > 1 ? 'tus números quedaron libres' : `el ${numero} quedó libre`}. No se cobró nada.</p>
      </Respuesta>
    );
  }
  const procesando = compra.estado === 'procesando';
  const enCelular = medio === 'nequi';
  return (
    <Respuesta {...(celular ? { sigue: true } : {})}>
      {procesando && !celular && (
        <>
          <p>{enCelular ? `Estamos esperando la confirmación de ${MEDIOS_PAGO[medio]}.` : 'Estamos confirmando tu pago.'}</p>
          <div className="cw-ia-aprueba" role="status">
            <b>{enCelular ? `Aprueba el pago en ${MEDIOS_PAGO[medio]}` : 'Procesando pago…'}</b>
            {pesos(reserva.total, reserva.moneda)} · No cierres esta pantalla
          </div>
          {!enLinea && (
            <p className="cw-m-letra">
              Sin conexión. Si ya elegiste «Confirmar y pagar», no lo elijas otra vez: te confirmamos el resultado apenas vuelva la conexión.
            </p>
          )}
        </>
      )}
      {/* El formulario sigue montado mientras el pago se confirma: si lo rechazan, conserva el medio elegido. */}
      <div className="cw-ia-pago" hidden={procesando && !celular}>
        <Pasarela
          reservaId={reserva.id}
          error={errorCobro}
          paso={paso}
          alDejarCodigo={alDejarCodigo}
          rifa={f.datos.rifa}
          numero={numero}
          total={reserva.total}
          {...(reserva.moneda ? { moneda: reserva.moneda } : {})}
          procesando={procesando}
          sinConexion={!enLinea}
          sinConfirmar={rechazo}
          alConfirmar={alPagar}
          rechazo={rechazo && !celular ? <p role="alert">No pudimos confirmar el pago. Revisa tu conexión e inténtalo otra vez: {reserva.numeros.length > 1 ? 'tus números siguen reservados' : `el ${numero} sigue reservado`}.</p> : undefined}
        />
        <Responsable />
      </div>
    </Respuesta>
  );
}

const ESTADO_BOLETO: Record<Boleto['estado'], string> = {
  en_venta: '',
  sorteo_pendiente: 'por confirmar',
  ganador: 'ganó',
  no_ganador: 'no ganó',
};

function MisBoletos({ boletos }: { boletos: BoletoConRifa[] }) {
  return (
    <ul className="cw-ia-tarjeta cw-ia-filas">
      {boletos.map(({ boleto, rifa }) => (
        <li key={boleto.id}>
          <Link href={`/boletos/${boleto.id}`}>
            <span className="cw-m-fila__texto">
              <b>{boleto.numero}</b>
              <small>
                {rifa.nombre} · {ESTADO_BOLETO[boleto.estado] || fecha(rifa.fechaSorteo)}
              </small>
            </span>
            {boleto.estado === 'ganador' ? <span className="cl-etiqueta cl-etiqueta--ganador">Ganador</span> : <Icono nombre="adelante" tam={20} />}
          </Link>
        </li>
      ))}
    </ul>
  );
}

const ESTADO_PIEZA = { en_venta: 'vigente', sorteo_pendiente: 'por-confirmar', ganador: 'ganador', no_ganador: 'no-ganador' } as const;

/** El boleto recién pagado, con la misma pieza de Boletos. */
function BoletoPagado({ b, nuevo, reserva }: { b?: BoletoConRifa; nuevo?: Boleto; reserva?: Reserva }) {
  const boleto = nuevo ?? b?.boleto;
  const f = useFicha(boleto?.rifaId ?? b?.rifa.id);
  if (!boleto || !f.datos) return <Esqueleto alto={400} />;
  const { rifa, rifador } = f.datos;
  const codigo = boleto.codigoCorto ?? boleto.codigo;
  return (
    <>
      <BoletoPieza
        numero={boleto.numero}
        rifa={rifa.nombre}
        rifador={rifador.nombre}
        sorteo={fecha(rifa.fechaSorteo)}
        valor={pesos(boleto.valor, boleto.moneda)}
        titular={boleto.titular}
        loteria={nombreLoteria(rifa.loteria)}
        nivel={nivelDe(rifa)}
        estado={ESTADO_PIEZA[boleto.estado]}
        codigo={codigo}
        alCopiar={() => void copiar(codigo, 'Copiamos el código.')}
      />
      <div className="cw-ia-pares">
        <button type="button" className="cl-btn cl-btn--secundario" onClick={() => void compartir(`/boletos/${boleto.id}`, `Boleto ${boleto.numero}`)}>
          <Icono nombre="compartir" tam={20} />
          Compartir
        </button>
        <Link className="cl-btn" href={nuevo && reserva ? `/compra/${reserva.id}/boleto` : `/boletos/${boleto.id}`}>
          Ver mi boleto
        </Link>
      </div>
    </>
  );
}

function PanelCompra({ compra, segundos, pagadoEn }: { compra: Compra; segundos: number; pagadoEn: string | null }) {
  const f = useFicha(compra.rifaId);
  if (!f.datos) {
    return (
      <PanelContexto titulo="Tu compra">
        <Esqueleto alto={320} />
      </PanelContexto>
    );
  }
  const { rifa, rifador } = f.datos;
  return (
    <PanelContexto titulo="Tu compra">
      <div className="cw-m-tarjeta">
        <div className="cw-m-tarjeta__foto">
          <FotoRifa rifa={rifa} />
        </div>
        <b>{rifa.nombre}</b>
        <small>{rifador.nombre}</small>
        <dl className="cw-ia-datos">
          <div>
            <dt>{compra.numeros.length === 1 ? 'Boleto' : 'Boletos'}</dt>
            <dd>{compra.numeros.join(', ')}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>{pesos(rifa.precioBoleto * compra.numeros.length, rifa.moneda)}</dd>
          </div>
          <div>
            <dt>Sorteo</dt>
            <dd>{fecha(rifa.fechaSorteo)}</dd>
          </div>
        </dl>
        {compra.estado === 'aprobado' && pagadoEn ? (
          <p className="cw-ia-reloj">
            Pago aprobado
            <Icono nombre="check" tam={20} />
          </p>
        ) : (
          compra.reserva && compra.estado !== 'vencida' && <TemporizadorReserva segundos={segundos} />
        )}
        <Sello rifa={rifa} />
        {nivelDe(rifa) !== 'cinco' && <small>{FRASE_SIN_AUTORIZACION}</small>}
      </div>
      <p className="cw-m-letra">El asistente no ve ni guarda los datos de tu tarjeta.</p>
    </PanelContexto>
  );
}
