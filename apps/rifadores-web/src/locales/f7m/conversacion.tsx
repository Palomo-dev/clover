'use client';

/**
 * R23 · `/mensajes/[id]`: la conversación al lado de la lista. Si es el canal de una rifa abre R24, y si es un grupo,
 * su conversación. El rifador ve el alias de quien compra, nunca su nombre ni sus datos.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AVISOS_CHAT,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  ocultarContactos,
  type AvisoOcultado,
  type Conversacion,
  type FotoMensaje,
  type Mensaje,
  type Rifa,
} from '@clover/datos-rifadores';
import { Boton, Chat, Icono } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { EstadoCentrado, useUltimos } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { Bandeja } from './bandeja';
import { PantallaCanal } from './canal';
import { Av, AvatarIA, BarraHilo, MenuMas, RifaCitada, TextoConOcultos, Trio, diaCorto, errorArchivo, plural, useAlFinal, useAvisos, useFoto } from './comun';
import { useMensajesNuevos } from './en-vivo';
import { Compositor, type RefCompositor } from './compositor';
import { DialogoBloquear, DialogoReportar } from './dialogos';
import { bandeja, conCambios, useAjustar, useBandeja } from './estado-bandeja';
import { ChatGrupo } from './grupo';

/** Mensaje de la conversación: los del repositorio y el eco de lo que se está enviando. */
export interface MensajeHilo extends Mensaje {
  estado?: 'enviando' | 'error';
  /** Lo acabas de enviar. */
  nuevo?: boolean;
  /** Foto propia mientras sale: su dirección en este equipo. */
  foto?: string;
}

const SOPORTE = '/historial?estado=soporte';

export function PantallaConversacion({ id }: { id: string }) {
  const [version, setVersion] = useState(0);
  const conv = useDatos(
    async (r) => {
      // Desde un aviso llega con otro identificador.
      const es = (c: Conversacion) => c.id === id || c.idAviso === id;
      return (await r.listarConversaciones()).find(es) ?? (await r.listarArchivadas().catch(() => [])).find(es) ?? null;
    },
    [id],
  );
  const alCambiar = useCallback(() => setVersion((v) => v + 1), []);
  const c = conv.estado === 'listo' ? conv.datos : null;
  useEffect(() => {
    if (c) bandeja.marcar(c, 0);
  }, [c]);

  if (c?.tipo === 'canal') return <PantallaCanal conv={c} />;
  const lista = <Bandeja abierta={c?.id ?? id} version={version} />;
  return (
    <Marco activo="mensajes" sinContenido>
      {c?.tipo === 'comprador' ? (
        <ChatComprador key={id} conv={c} alCambiar={alCambiar} lista={lista} />
      ) : c?.tipo === 'grupo' ? (
        <ChatGrupo key={id} conv={c} alCambiar={alCambiar} lista={lista} />
      ) : (
        <Trio
          panel="centro"
          etiquetaLista="Tus conversaciones"
          lista={lista}
          etiquetaCentro="Conversación"
          centro={
            conv.estado === 'cargando' ? (
              <HiloCargando />
            ) : (
              <>
                <BarraHilo volver="/mensajes" titulo="Conversación" />
                {conv.estado === 'error' ? (
                  <ErrorHilo alReintentar={conv.recargar} />
                ) : (
                  <EstadoCentrado
                    nivel={2}
                    icono="buscar"
                    titulo="No encontramos la conversación"
                    texto="Elige otra de la lista."
                    acciones={
                      <Boton href="/mensajes" comoEnlace={Link}>
                        Volver a Mensajes
                      </Boton>
                    }
                  />
                )}
              </>
            )
          }
        />
      )}
    </Marco>
  );
}

export function ErrorHilo({ alReintentar }: { alReintentar: () => void }) {
  return <EstadoCentrado tono="error" nivel={2} titulo="No pudimos cargar la conversación" texto="Tus mensajes siguen guardados. Vuelve a intentar." acciones={<Boton onClick={alReintentar}>Reintentar</Boton>} />;
}

export function HiloCargando({ barra }: { barra?: ReactNode }) {
  return (
    <>
      {barra ?? <BarraHilo volver="/mensajes" titulo="Conversación" />}
      <div className="rw-m-hilo rw-m-hilo--carga" role="status">
        <span className="cl-solo-lector">Cargando la conversación…</span>
        <i className="cl-esqueleto" />
        <i className="cl-esqueleto" />
        <i className="cl-esqueleto" />
        <i className="cl-esqueleto" />
        <i className="cl-esqueleto" />
      </div>
    </>
  );
}

/** Cómo se llama una burbuja: igual desde que sale hasta que el servidor la devuelve. Si cambiara, se volvería a pintar. */
const claveDe = (m: Mensaje): string => m.idCliente ?? m.id;

/**
 * Lo del servidor y, encima, lo que todavía va saliendo: el mismo mensaje no sale dos veces. El aviso de «llegó un
 * mensaje» puede ganarle a la respuesta del envío: entonces se reconocen por el nombre con que salió.
 */
export function juntar(servidor: readonly Mensaje[], locales: readonly MensajeHilo[]): MensajeHilo[] {
  const mios = new Map(locales.flatMap((l) => [[l.id, l] as const, [claveDe(l), l] as const]));
  const ya = new Set(servidor.flatMap((m) => [m.id, claveDe(m)]));
  return [
    ...servidor.map((m) => {
      const l = mios.get(m.id) ?? mios.get(claveDe(m));
      return l ? { ...m, idCliente: claveDe(l), nuevo: true, ...(l.foto ? { foto: l.foto } : {}) } : m;
    }),
    ...locales.filter((l) => !ya.has(l.id) && !ya.has(claveDe(l))),
  ];
}

const nombreNuevo = () => `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Envío con eco: el mensaje sale al instante ya filtrado y se reemplaza por el del repositorio. */
export function useEnvio(conversacionId: string, alCambiar: () => void) {
  const repo = useRepositorio();
  const [locales, setLocales] = useState<MensajeHilo[]>([]);
  /** Lo que va con cada mensaje, para poder reintentarlo. */
  const extras = useRef(new Map<string, { foto?: File; rifaId?: string }>());

  /** La hora de este equipo, mientras llega la del servidor: así la burbuja no crece al confirmarse. */
  const ahora = useCallback(() => (repo.origen === 'api' ? new Date(Date.now() - 5 * 3600_000).toISOString().replace('Z', '-05:00') : ''), [repo]);

  const intentar = useCallback(
    async (idLocal: string, texto: string) => {
      setLocales((ls) => ls.map((m) => (m.id === idLocal ? { ...m, estado: 'enviando' } : m)));
      try {
        const m = await repo.enviarMensaje(conversacionId, texto, { ...extras.current.get(idLocal), idCliente: idLocal });
        extras.current.delete(idLocal);
        // La foto recién enviada se sigue viendo desde este equipo: no hace falta bajarla.
        setLocales((ls) => ls.map((x) => (x.id === idLocal ? { ...m, idCliente: idLocal, nuevo: true, ...(x.foto ? { foto: x.foto } : {}) } : x)));
        alCambiar();
      } catch {
        setLocales((ls) => ls.map((x) => (x.id === idLocal ? { ...x, estado: 'error' } : x)));
      }
    },
    [repo, conversacionId, alCambiar],
  );
  const agregar = useCallback(
    (m: Partial<MensajeHilo>, extra: { foto?: File; rifaId?: string }) => {
      const idLocal = nombreNuevo();
      extras.current.set(idLocal, extra);
      setLocales((ls) => [...ls, { id: idLocal, conversacionId, autor: 'rifador', texto: '', instante: ahora(), estado: 'enviando', ...m }]);
      void intentar(idLocal, '');
    },
    [conversacionId, intentar, ahora],
  );
  const enviarFoto = useCallback((foto: File) => agregar({ foto: URL.createObjectURL(foto) }, { foto }), [agregar]);
  const enviarRifa = useCallback((rifa: Rifa) => agregar({ rifaId: rifa.id }, { rifaId: rifa.id }), [agregar]);
  const enviar = useCallback(
    (texto: string) => {
      const filtrado = ocultarContactos(texto);
      const idLocal = nombreNuevo();
      setLocales((ls) => [
        ...ls,
        { id: idLocal, conversacionId, autor: 'rifador', texto: filtrado.texto, instante: ahora(), estado: 'enviando', ...(filtrado.avisos.length ? { avisos: filtrado.avisos } : {}) },
      ]);
      void intentar(idLocal, texto);
      return idLocal;
    },
    [conversacionId, intentar, ahora],
  );
  // Reintentar usa el texto ya filtrado: lo original nunca se guarda en pantalla.
  const reintentar = useCallback((m: MensajeHilo) => void intentar(m.id, m.texto), [intentar]);
  return { locales, enviar, reintentar, enviarFoto, enviarRifa };
}

const YA_OCULTO: Record<AvisoOcultado, (alias: string) => string> = {
  telefono: (alias) => `Ocultamos el teléfono. ${alias} no lo ve.`,
  'enlace-pago': (alias) => `Ocultamos el enlace. ${alias} no lo ve.`,
};

/** Una foto del chat: se pide con la sesión, no es una dirección pública. */
function FotoChat({ foto, propia }: { foto: FotoMensaje; propia: boolean }) {
  const { url, fallo } = useFoto(foto.referencia, (r) => r.leerFotoMensaje(foto.referencia));
  return (
    <>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="rw-m-foto" src={url} alt={propia ? 'Foto que enviaste' : 'Foto que te enviaron'} />
      ) : (
        <span className="rw-m-foto rw-at-foto" role={fallo ? 'note' : 'status'}>
          {fallo ? 'No pudimos abrir la foto' : 'Abriendo la foto…'}
        </span>
      )}
      {propia && foto.estado !== 'publicada' ? <small className="rw-at-foto__nota">{foto.nota ?? (foto.estado === 'rechazada' ? 'No la publicamos.' : 'La estamos revisando. Por ahora solo la ves tú.')}</small> : null}
    </>
  );
}

/** Una rifa dentro del chat, por su código. */
function RifaDelChat({ id }: { id: string }) {
  const rifa = useDatos((r) => r.obtenerRifa(id), [id]);
  if (rifa.estado === 'listo') return <RifaCitada rifa={rifa.datos} className="rw-m-rifa--enviada" />;
  return (
    <p className="rw-m-nota" role="status">
      {rifa.estado === 'error' ? `Rifa ${id}` : 'Cargando la rifa…'}
    </p>
  );
}

/** El motivo es el del registro del asistente: no la entendió, es un pago por fuera… */
function PorQueTeToca({ pregunta }: { pregunta: string }) {
  const registro = useDatos((r) => r.listarRespuestasAutomaticas(), [pregunta]);
  const suya = registro.estado === 'listo' ? registro.datos.find((x) => x.pregunta === pregunta) : undefined;
  const repo = useRepositorio();
  return <>{suya?.porQue ?? (repo.origen === 'ejemplo' ? 'El asistente no contesta sobre pagos por fuera.' : 'El asistente no contestó esta pregunta.')} Te toca a ti.</>;
}

/** Los mensajes con sus días, lo oculto y por qué se ocultó. */
export function Burbujas({ mensajes, hoy, reintentar, conAutor, alias }: { mensajes: MensajeHilo[]; hoy: string; reintentar: (m: MensajeHilo) => void; conAutor?: boolean; alias: string }) {
  const dias = mensajes.map((m) => (m.instante ? m.instante.slice(0, 10) : hoy));
  return (
    <>
      {mensajes.map((m, i) => {
        const dia = dias[i] ?? hoy;
        const propia = m.autor === 'rifador';
        // «Leído»: la otra persona escribió después de este mensaje.
        const leido = propia && !m.estado && mensajes.slice(i + 1).some((x) => x.autor === 'comprador');
        const hora = m.instante ? (
          <span className="cl-burbuja__hora">
            {formatearHora(m.instante)}
            {leido ? ' · Leído' : ''}
          </span>
        ) : null;
        // En los grupos, el ejemplo guarda «alias: texto»; el servidor manda el alias aparte.
        const autor = conAutor && m.autor === 'comprador' ? (m.alias ? ['', m.alias, m.texto] : /^([\w.]+): ([\s\S]*)$/.exec(m.texto)) : null;
        const ultimo = i === mensajes.length - 1;
        return (
          <Fragment key={claveDe(m)}>
            {i === 0 || dias[i - 1] !== dia ? <span className="cl-chat__dia">{diaCorto(dia, hoy)}</span> : null}
            {m.autor === 'sistema' ? (
              <p className="rw-m-nota">{m.texto}</p>
            ) : m.autor === 'automatica' ? (
              <>
                <div className="cl-burbuja cl-burbuja--automatica rw-m-auto">
                  <span className="cl-burbuja__autor">
                    <AvatarIA lado={20} />
                    Respuesta automática · <abbr title="Inteligencia artificial">IA</abbr>
                  </span>
                  {m.texto}
                  {hora}
                </div>
                {conAutor ? null : (
                  <Link className="rw-m-corregir" href="/respuestas-automaticas">
                    Corregir esta respuesta
                  </Link>
                )}
                {/^Le pasé tu pregunta/.test(m.texto) && ultimo ? (
                  <p className="rw-m-tetoca">
                    <Icono nombre="info" tamano={24} />
                    <PorQueTeToca pregunta={mensajes.slice(0, i).findLast((x) => x.autor === 'comprador')?.texto ?? ''} />
                  </p>
                ) : null}
              </>
            ) : m.rifaId && !m.texto ? (
              <RifaDelChat id={m.rifaId} />
            ) : (
              <div className={autor ? 'rw-m-deotro' : 'rw-m-suelto'}>
                {autor ? <Av alias={autor[1] ?? ''} foto={m.fotoAutor} lado={32} /> : null}
                <div>
                  {autor ? <b>{autor[1]}</b> : null}
                  <div className={`cl-burbuja ${propia ? 'cl-burbuja--propia' : 'cl-burbuja--ajena'}`}>
                    {m.foto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="rw-m-foto" src={m.foto} alt="Foto que enviaste" />
                    ) : (
                      m.fotos?.map((f) => <FotoChat key={f.referencia} foto={f} propia={propia} />)
                    )}
                    <TextoConOcultos texto={autor ? (autor[2] ?? '') : m.texto} avisos={m.avisos} />
                    {hora}
                  </div>
                </div>
              </div>
            )}
            {m.estado === 'error' ? (
              <button className="rw-m-reintentar" type="button" onClick={() => reintentar(m)}>
                <Icono nombre="alerta" tamano={20} />
                No se envió. Elige para reintentar
              </button>
            ) : null}
            {(m.avisos ?? []).map((a) => (
              <p key={a} className={`rw-m-bloqueo${propia ? ' is-propia' : ''}`} role="note">
                <Icono nombre="candado" tamano={16} />
                {propia ? YA_OCULTO[a](alias) : AVISOS_CHAT[a]}
              </p>
            ))}
            {m.estado === 'enviando' ? <span className="rw-m-enviado">Enviando…</span> : m.nuevo && ultimo ? <span className="rw-m-enviado">Enviado</span> : null}
          </Fragment>
        );
      })}
    </>
  );
}

/** «+»: lo que se puede mandar además de texto. */
export function Adjuntar({ rifa, alFoto, alRifa, alFallar }: { rifa: Rifa | null; alFoto: (foto: File) => void; alRifa: (r: Rifa) => void; alFallar: (mensaje: string) => void }) {
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const elegir = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const mal = errorArchivo('adjunto_mensaje', f);
    if (mal) alFallar(mal);
    else alFoto(f);
  };
  return (
    <>
      <MenuMas
        etiqueta="Agregar"
        titulo="Agregar"
        icono="mas"
        variante="normal"
        lado="izquierda"
        ancho={340}
        filas={[
          { icono: 'camara', texto: 'Tomar una foto', alElegir: () => camara.current?.click() },
          { icono: 'imagen', texto: 'Elegir de la galería', alElegir: () => galeria.current?.click() },
          ...(rifa ? [{ icono: 'rifas' as const, texto: 'Enviar una rifa', alElegir: () => alRifa(rifa) }] : []),
        ]}
        nota="Sin dinero en efectivo, sin menores y sin datos de contacto."
      />
      <input ref={camara} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={elegir} />
      <input ref={galeria} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={elegir} />
    </>
  );
}

/** Mensajes de ejemplo de la variante `auto-no`: el asistente no supo y pasó la pregunta. */
const EJEMPLO_NO_SUPO: Mensaje[] = [
  { id: 'EJ-1', conversacionId: '', autor: 'comprador', texto: '¿Te puedo pagar por transferencia directa y me guardas el número?', instante: '2026-11-30T09:39:00-05:00' },
  { id: 'EJ-2', conversacionId: '', autor: 'automatica', texto: 'Le pasé tu pregunta a Motos del Valle S.A.S. Te responde por este chat.', instante: '2026-11-30T09:39:00-05:00' },
];
const TEXTO_EJEMPLO: Record<string, string> = {
  enlace: 'Si prefieres, paga aquí: pagos.ejemplo.co/mt03',
  telefono: 'Llámanos al 300 000 0000, de lunes a sábado.',
};

/** Lo que alguien ha comprado en una rifa: alias, boletos y total. */
export function useCompras(alias: string, rifaId?: string) {
  return useDatos(async (r) => (rifaId ? (await r.listarVentasRecientes(rifaId, 100)).filter((v) => v.comprador.alias === alias) : []), [alias, rifaId ?? '']);
}

/** R23 · Conversación con quien compró. */
export function ChatComprador({ conv, alCambiar, lista }: { conv: Conversacion; alCambiar: () => void; lista?: ReactNode }) {
  const variante = useVariante();
  const repo = useRepositorio();
  const router = useRouter();
  const alias = conv.titulo;
  const datos = useDatos(
    async (r) => {
      const [mensajes, rifa, sugerencias, sesion] = await Promise.all([
        r.listarMensajes(conv.id),
        conv.rifaId ? r.obtenerRifa(conv.rifaId) : Promise.resolve(null),
        r.sugerenciasAsistente('chat', conv.id).catch(() => []),
        r.obtenerSesion(),
      ]);
      return { hoy: sesion?.hoy ?? new Date().toISOString().slice(0, 10), mensajes, rifa, sugerencias: sugerencias.filter((s) => s.aplicable) };
    },
    [conv.id],
  );
  const compras = useCompras(alias, conv.rifaId);
  const { locales, enviar, reintentar, enviarFoto, enviarRifa } = useEnvio(conv.id, alCambiar);
  const [texto, setTexto] = useState(TEXTO_EJEMPLO[variante] ?? '');
  const [sugerido, setSugerido] = useState(false);
  const [sinSugerencias, setSinSugerencias] = useState(false);
  const [dialogo, setDialogo] = useState<'reportar' | 'bloquear' | null>(variante === 'reportar' ? 'reportar' : null);
  const [reportada, setReportada] = useState(variante === 'reportada');
  const [ocupado, setOcupado] = useState(false);
  const actual = conCambios(conv, useBandeja());
  const { mostrar, dibujo } = useAvisos();
  const ajustar = useAjustar(useCallback((m: string) => mostrar(m, { icono: 'alerta' }), [mostrar]));
  const compositor = useRef<RefCompositor>(null);

  const { datos: d } = useUltimos(datos);
  useMensajesNuevos(() => {
    datos.recargar();
    // La estás viendo: lo que llega ya queda leído.
    void repo.marcarLeida(conv.id).catch(() => undefined);
  });
  const primera = d?.sugerencias[0]?.texto;
  // Variante «sugerencia»: la primera ya puesta en la caja, sin enviarse.
  useEffect(() => {
    if (variante === 'sugerencia' && primera) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTexto(primera);
      setSugerido(true);
    }
  }, [variante, primera]);

  const hilo: MensajeHilo[] = d ? juntar(variante === 'auto-no' ? EJEMPLO_NO_SUPO : d.mensajes, locales) : locales;
  const ref = useAlFinal(reportada ? 0 : hilo.length + (d ? 1 : 0));

  const ventas = compras.estado === 'listo' ? compras.datos : [];
  const boletos = ventas.flatMap((v) => v.boletos).sort((a, b) => a - b);
  const primeraCompra = ventas.map((v) => v.instante).sort()[0];
  const silenciada = Boolean(actual.silenciada);
  const [ejemploBloqueada, setEjemploBloqueada] = useState(variante === 'bloqueada');
  const bloqueadaAhora = Boolean(actual.bloqueada) || ejemploBloqueada;
  const teBloqueo = variante === 'te-bloqueo';
  const perfil = `/mensajes/${conv.id}/perfil`;
  const pensando = variante === 'sugerencias-cargando';
  const conSugerencias = !texto && !locales.length && (pensando || Boolean(d?.sugerencias.length));

  const mandar = () => {
    enviar(texto);
    setTexto('');
    setSugerido(false);
  };
  const bloquear = async () => {
    setOcupado(true);
    try {
      await repo.bloquearConversacion(conv.id);
      bandeja.bloquear(conv.id, true);
      setReportada(false);
      alCambiar();
    } catch {
      mostrar(`No pudimos bloquear a ${alias}. Inténtalo de nuevo.`, { icono: 'alerta' });
    }
    setOcupado(false);
    setDialogo(null);
  };
  const desbloquear = async () => {
    try {
      await repo.desbloquearConversacion(conv.id);
    } catch {
      mostrar(`No pudimos desbloquear a ${alias}. Inténtalo de nuevo.`, { icono: 'alerta' });
      return;
    }
    bandeja.bloquear(conv.id, false);
    setEjemploBloqueada(false);
    mostrar(`Desbloqueaste a ${alias}.`);
  };

  const barra = (
    <BarraHilo
      volver="/mensajes"
      nivel={2}
      inicio={<Av alias={alias} foto={conv.foto} lado={44} />}
      titulo={alias}
      {...(boletos.length ? { apoyo: `Compró ${plural(boletos.length, 'boleto', 'boletos')}` } : {})}
      acciones={
        <MenuMas
          etiqueta="Más opciones"
          titulo={alias}
          filas={[
            { icono: 'perfil', texto: 'Ver su perfil', href: perfil },
            {
              icono: silenciada ? 'volumen' : 'silencio',
              texto: silenciada ? 'Volver a avisarme' : 'Silenciar',
              alElegir: () => {
                void ajustar(actual, { silenciada: !silenciada });
                mostrar(silenciada ? `Ya te avisamos de ${alias}.` : `Silenciaste a ${alias}.`, { icono: silenciada ? 'volumen' : 'silencio' });
              },
            },
            {
              icono: 'mensajes',
              texto: 'Marcar como no leída',
              alElegir: () => void ajustar(actual, { noLeida: true }).then((si) => si && router.push('/mensajes')),
            },
            {
              icono: 'archivar',
              texto: actual.archivada ? 'Volver a Mensajes' : 'Archivar',
              alElegir: () => void ajustar(actual, { archivada: !actual.archivada }).then((si) => si && router.push('/mensajes')),
            },
            { icono: 'automatica', texto: 'Respuestas automáticas', href: '/respuestas-automaticas' },
            { icono: 'reportar', texto: 'Reportar', alElegir: () => setDialogo('reportar') },
            ...(bloqueadaAhora ? [] : [{ icono: 'bloquear' as const, texto: 'Bloquear', alElegir: () => setDialogo('bloquear') }]),
          ]}
        />
      }
    />
  );

  const centro =
    (!d && datos.estado === 'cargando') || variante === 'cargando' ? (
      <HiloCargando barra={barra} />
    ) : !d ? (
      <>
        {barra}
        <ErrorHilo alReintentar={datos.recargar} />
      </>
    ) : reportada ? (
      <>
        {barra}
        <EstadoCentrado
          tono="exito"
          nivel={2}
          titulo="Recibimos tu reporte"
          texto="Una persona de Clover lo revisa y te contamos qué decidió."
          acciones={
            <>
              <Boton href="/mensajes" comoEnlace={Link}>
                Volver a Mensajes
              </Boton>
              {bloqueadaAhora ? null : (
                <Boton variante="secundario" onClick={() => setDialogo('bloquear')}>
                  Bloquear a {alias}
                </Boton>
              )}
            </>
          }
        />
      </>
    ) : (
      <>
        {barra}
        <div className="rw-m-hilo" ref={ref} tabIndex={0} role="region" aria-label={`Mensajes con ${alias}`}>
          {d.rifa ? <RifaCitada rifa={d.rifa} /> : null}
          <p className="rw-m-nota">Esta conversación es privada. Los teléfonos y los enlaces de pago se ocultan solos.</p>
          <Chat etiqueta={`Conversación con ${alias}`} className="rw-m-chat">
            {hilo.length ? <Burbujas mensajes={hilo} hoy={d.hoy} reintentar={reintentar} alias={alias} /> : <p className="rw-m-sin-mensajes">Aún no hay mensajes con {alias}</p>}
          </Chat>
        </div>
        {bloqueadaAhora || teBloqueo ? (
          <div className="rw-m-pie">
            <div className="rw-m-cerrada">
              <p>{teBloqueo ? 'Ya no puedes escribirle a esta persona. Si ganó y falta la entrega, habla con Soporte.' : `Bloqueaste a ${alias}`}</p>
              {teBloqueo ? (
                <Boton bloque href={SOPORTE} comoEnlace={Link}>
                  Escribir a Soporte
                </Boton>
              ) : (
                <Boton bloque onClick={desbloquear}>
                  Desbloquear
                </Boton>
              )}
            </div>
          </div>
        ) : (
          <>
            {conSugerencias ? (
              <Sugerencias
                oculta={sinSugerencias}
                alAlternar={() => setSinSugerencias((v) => !v)}
                pensando={pensando}
                textos={d.sugerencias.map((s) => s.texto)}
                alElegir={(t) => {
                  setTexto(t);
                  setSugerido(true);
                  requestAnimationFrame(() => compositor.current?.enfocar());
                }}
              />
            ) : null}
            <Compositor
              ref={compositor}
              alias={alias}
              valor={texto}
              revisando={variante === 'telefono' || variante === 'enlace'}
              alCambiar={(v) => {
                setTexto(v);
                if (!v) setSugerido(false);
              }}
              alEnviar={mandar}
              sugerido={sugerido}
              alQuitarSugerido={() => {
                setTexto('');
                setSugerido(false);
              }}
              adjuntar={<Adjuntar rifa={d.rifa} alFoto={enviarFoto} alRifa={enviarRifa} alFallar={(m) => mostrar(m, { icono: 'alerta' })} />}
            />
          </>
        )}
      </>
    );

  return (
    <>
      <Trio
        panel="centro"
        etiquetaLista="Tus conversaciones"
        lista={lista}
        etiquetaCentro={`Conversación con ${alias}`}
        centro={centro}
        etiquetaLado={`Quién es ${alias}`}
        lado={
          <div className="rw-m-persona">
            <Av alias={alias} foto={conv.foto} lado={72} />
            <h2>{alias}</h2>
            {d?.rifa ? <p>{boletos.length ? `Compró en ${d.rifa.titulo}` : 'Todavía no ha comprado en esta rifa'}</p> : null}
            {boletos.length && primeraCompra ? (
              <>
                <dl>
                  <div>
                    <dt>Boletos</dt>
                    <dd>{formatearCantidad(boletos.length)}</dd>
                  </div>
                  <div>
                    <dt>Pagó</dt>
                    <dd>{formatearPesos(ventas.reduce((n, v) => n + v.total, 0))}</dd>
                  </div>
                  <div>
                    <dt>Primera compra</dt>
                    <dd>
                      {formatearFecha(primeraCompra)}
                    </dd>
                  </div>
                </dl>
                <p className="rw-m-persona__numeros">{listaDeBoletos(boletos)}</p>
              </>
            ) : null}
            <Boton compacto variante="secundario" href={perfil} comoEnlace={Link}>
              Ver perfil
            </Boton>
            <p>No ves su teléfono ni su documento.</p>
          </div>
        }
      />
      {dialogo === 'reportar' ? (
        <DialogoReportar
          alias={alias}
          alEnviar={(motivo) => repo.reportarConversacion(conv.id, motivo)}
          alCerrar={() => setDialogo(null)}
          alListo={() => {
            setDialogo(null);
            setReportada(true);
          }}
        />
      ) : null}
      {dialogo === 'bloquear' ? <DialogoBloquear alias={alias} ocupado={ocupado} alCerrar={() => setDialogo(null)} alBloquear={bloquear} /> : null}
      {dibujo}
    </>
  );
}

/** Cuántos números se escriben antes de resumir el resto. */
const NUMEROS_A_LA_VISTA = 12;

/** «0427, 0428 y 0491»; con muchos, los primeros «y 1.488 más». */
export function listaDeBoletos(boletos: number[], cifras?: number, total = boletos.length): string {
  const t = boletos.slice(0, total > NUMEROS_A_LA_VISTA + 1 ? NUMEROS_A_LA_VISTA : undefined).map((b) => formatearBoleto(b, cifras));
  if (t.length < total) return `${t.join(', ')} y ${formatearCantidad(total - t.length)} más`;
  return t.length > 1 ? `${t.slice(0, -1).join(', ')} y ${t[t.length - 1]}` : (t[0] ?? '');
}

/** Respuestas que propone el asistente: elegir una solo la pone en la caja. */
function Sugerencias({ oculta, alAlternar, pensando, textos, alElegir }: { oculta: boolean; alAlternar: () => void; pensando: boolean; textos: string[]; alElegir: (t: string) => void }) {
  if (oculta)
    return (
      <div className="rw-m-sugerencias">
        <button type="button" className="rw-m-pildora" onClick={alAlternar}>
          <AvatarIA lado={22} />
          Sugerencias · Inteligencia artificial
        </button>
      </div>
    );
  return (
    <div className="rw-m-sugerencias" role="group" aria-label="Respuestas sugeridas">
      <p>
        <AvatarIA lado={22} />
        <span>Sugerencias · Inteligencia artificial</span>
        <button type="button" onClick={alAlternar}>
          Ocultar
        </button>
      </p>
      {pensando ? (
        <div className="rw-m-pensando" role="status">
          El asistente está pensando…
        </div>
      ) : (
        <div className="rw-m-sugerencias__filas">
          {textos.map((t) => (
            <button key={t} type="button" onClick={() => alElegir(t)}>
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
