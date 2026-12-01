'use client';

/**
 * `/mensajes/[id]`: abre la conversación al lado de la bandeja según su tipo.
 * Comprador → R23 · canal → R24 · grupo → chat del grupo como administrador (estilo R24/R25).
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import {
  formatearBoleto,
  formatearFecha,
  formatearHora,
  formatearPesos,
  loteria,
  ocultarContactos,
  type Conversacion,
  type Mensaje,
  type Rifa,
  type SugerenciaAsistente,
  type Venta,
} from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { Bandeja } from './bandeja';
import { ChatCanal } from './canal';
import { AvisoBloqueo, AvisoBreve, ConCifras, ContextoVacio, MenuOpciones, TarjetaRifaFija, TextoConOcultos, iniciales, inicialesNombre, nombreCorto } from './comun';
import { Compositor, type RefCompositor } from './compositor';
import { DialogoBloquear, DialogoReportar } from './dialogos';
import { ChatGrupo } from './grupo';

/** Mensaje mostrado en el hilo: los del repositorio y el eco local de lo que se está enviando. */
export interface MensajeHilo extends Mensaje {
  estado?: 'enviando' | 'error';
}

export function PantallaConversacion({ id }: { id: string }) {
  const [version, setVersion] = useState(0);
  const conv = useDatos((r) => r.listarConversaciones().then((cs) => cs.find((c) => c.id === id) ?? null), [id]);
  const alCambiar = useCallback(() => setVersion((v) => v + 1), []);
  const c = conv.estado === 'listo' ? conv.datos : null;
  const migas = c ? `Mensajes / ${c.tipo === 'canal' ? 'Canal de la rifa' : c.titulo}` : 'Mensajes';

  return (
    <MarcoEscritorio activo="mensajes" migas={migas} titulo="Mensajes" sinContenido>
      <div className="w-chat r-chat-con-hilo">
        <Bandeja abierta={id} version={version} />
        {conv.estado === 'cargando' ? <HiloCargando /> : null}
        {conv.estado === 'error' ? (
          <section className="w-chat__hilo" aria-label="Conversación" style={{ justifyContent: 'center' }}>
            <ErrorCarga titulo="No pudimos cargar tus mensajes." reintentar={conv.recargar} />
          </section>
        ) : null}
        {conv.estado === 'listo' && !c ? (
          <section className="w-chat__hilo" aria-label="Conversación" style={{ justifyContent: 'center' }}>
            <ErrorCarga titulo="No encontramos la conversación." texto="Elige otra de la lista." />
          </section>
        ) : null}
        {conv.estado !== 'listo' || !c ? <ContextoVacio /> : null}
        {c?.tipo === 'comprador' ? <ChatComprador conv={c} alCambiar={alCambiar} /> : null}
        {c?.tipo === 'canal' ? <ChatCanal conv={c} alCambiar={alCambiar} /> : null}
        {c?.tipo === 'grupo' ? <ChatGrupo conv={c} alCambiar={alCambiar} /> : null}
      </div>
    </MarcoEscritorio>
  );
}

export function HiloCargando() {
  return (
    <section className="w-chat__hilo" aria-label="Conversación" aria-busy="true">
      <div className="w7-mensajes r7m-hilo" role="status">
        <span className="r7m-oculto">Cargando la conversación…</span>
        <span className="cl-esqueleto r7m-esq-burbuja" />
        <span className="cl-esqueleto r7m-esq-burbuja r7m-esq-burbuja--propia" />
        <span className="cl-esqueleto r7m-esq-burbuja" />
      </div>
    </section>
  );
}

/** Enlace «Volver a Mensajes» para anchos angostos, donde la bandeja se oculta. */
export function VolverBandeja() {
  return (
    <Link className="cl-btn-icono r7m-volver" href="/mensajes" aria-label="Volver a Mensajes">
      <Icono nombre="atras" />
    </Link>
  );
}

/** Desplaza el hilo al final cuando llega un mensaje nuevo. */
export function useAlFinal(cuantos: number) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [cuantos]);
  return ref;
}

/** Envío con eco local: el mensaje sale al instante ya filtrado y se reemplaza por el del repositorio. */
export function useEnvio(conversacionId: string, alCambiar: () => void) {
  const repo = useRepositorio();
  const [locales, setLocales] = useState<MensajeHilo[]>([]);
  const secuencia = useRef(0);

  const intentar = useCallback(
    async (idLocal: string, texto: string) => {
      setLocales((ls) => ls.map((m) => (m.id === idLocal ? { ...m, estado: 'enviando' } : m)));
      try {
        const m = await repo.enviarMensaje(conversacionId, texto);
        setLocales((ls) => ls.map((x) => (x.id === idLocal ? m : x)));
        alCambiar();
      } catch {
        setLocales((ls) => ls.map((x) => (x.id === idLocal ? { ...x, estado: 'error' } : x)));
      }
    },
    [repo, conversacionId, alCambiar],
  );

  const enviar = useCallback(
    (texto: string) => {
      const filtrado = ocultarContactos(texto);
      const idLocal = `local-${++secuencia.current}`;
      setLocales((ls) => [
        ...ls,
        { id: idLocal, conversacionId, autor: 'rifador', texto: filtrado.texto, instante: '', estado: 'enviando', ...(filtrado.avisos.length ? { avisos: filtrado.avisos } : {}) },
      ]);
      void intentar(idLocal, texto);
      return idLocal;
    },
    [conversacionId, intentar],
  );

  // Reintentar usa el texto ya filtrado: lo original nunca se guarda en pantalla.
  const reintentar = useCallback((m: MensajeHilo) => void intentar(m.id, m.texto), [intentar]);
  return { locales, enviar, reintentar };
}

function separadorDia(dia: string, hoy: string): string {
  return dia === hoy ? `Hoy · ${formatearFecha(dia)}` : formatearFecha(dia);
}

/** Hilo de burbujas con separadores de día, fragmentos ocultos y avisos de bloqueo. */
export function Burbujas({ mensajes, hoy, reintentar, conAutor }: { mensajes: MensajeHilo[]; hoy: string; reintentar: (m: MensajeHilo) => void; conAutor?: boolean }) {
  const dias = mensajes.map((m) => (m.instante ? m.instante.slice(0, 10) : hoy));
  return (
    <>
      {mensajes.map((m, i) => {
        const diaM = dias[i] ?? hoy;
        const separador = i === 0 || dias[i - 1] !== diaM ? separadorDia(diaM, hoy) : null;
        const hora = m.instante ? <span className="cl-burbuja__hora">{formatearHora(m.instante)}</span> : null;
        // «Leído»: la otra persona escribió después de este mensaje.
        const leido = m.autor === 'rifador' && !m.estado && mensajes.slice(i + 1).some((x) => x.autor === 'comprador');
        // En los grupos el repositorio guarda «alias: texto».
        const autorGrupo = conAutor && m.autor === 'comprador' ? /^([\w.]+): ([\s\S]*)$/.exec(m.texto) : null;
        return (
          <Fragment key={m.id}>
            {separador ? <span className="cl-chat__dia">{separador}</span> : null}
            {m.autor === 'sistema' ? (
              <p className="cl-chat__bloqueo" role="note">
                <Icono nombre="info" tamano={20} />
                <span>{m.texto}</span>
              </p>
            ) : m.autor === 'automatica' ? (
              <div className="cl-burbuja cl-burbuja--automatica">
                <span className="cl-burbuja__autor">
                  <Icono nombre="automatica" tamano={16} />
                  Respuesta automática · Inteligencia artificial
                </span>
                <ConCifras texto={m.texto} />
                {hora}
              </div>
            ) : (
              <div className={`cl-burbuja ${m.autor === 'rifador' ? 'cl-burbuja--propia' : 'cl-burbuja--ajena'}`}>
                {autorGrupo ? <span className="cl-burbuja__autor">{autorGrupo[1]}</span> : null}
                <TextoConOcultos texto={autorGrupo ? (autorGrupo[2] ?? '') : m.texto} {...(m.avisos ? { avisos: m.avisos } : {})} />
                {hora}
              </div>
            )}
            {leido ? <span className="w7-leido">Leído</span> : null}
            {m.estado === 'error' ? (
              <button className="w7-leido r7m-reintentar" type="button" onClick={() => reintentar(m)}>
                <Icono nombre="alerta" tamano={16} />
                No se envió. Haz clic para reintentar.
              </button>
            ) : null}
            {m.estado === 'enviando' ? <span className="w7-leido r7m-oculto">Enviando…</span> : null}
            {(m.avisos ?? []).map((a) => (
              <AvisoBloqueo key={a} tipo={a} />
            ))}
          </Fragment>
        );
      })}
    </>
  );
}

interface DatosComprador {
  hoy: string;
  mensajes: Mensaje[];
  rifa: Rifa | null;
  sugerencias: SugerenciaAsistente[];
  compras: Venta[];
}

const TEXTO_ENLACE_EJEMPLO = 'Si prefieres, paga aquí: pagos.ejemplo.co/mt03';

/** R23 · Conversación con comprador. */
export function ChatComprador({ conv, alCambiar }: { conv: Conversacion; alCambiar: () => void }) {
  const variante = useVariante();
  const repo = useRepositorio();
  const router = useRouter();
  const datos = useDatos<DatosComprador>(
    async (r) => {
      const [mensajes, rifa, sugerencias, sesion] = await Promise.all([
        r.listarMensajes(conv.id),
        conv.rifaId ? r.obtenerRifa(conv.rifaId) : Promise.resolve(null),
        r.sugerenciasAsistente('chat', conv.id),
        r.obtenerSesion(),
      ]);
      const compras = rifa ? (await r.listarVentasRecientes(rifa.id, 100)).filter((v) => v.comprador.alias === conv.titulo) : [];
      return { hoy: sesion?.hoy ?? new Date().toISOString().slice(0, 10), mensajes, rifa, sugerencias, compras };
    },
    [conv.id],
  );
  const { locales, enviar, reintentar } = useEnvio(conv.id, alCambiar);
  const [texto, setTexto] = useState(variante === 'enlace' ? TEXTO_ENLACE_EJEMPLO : '');
  const [sugerido, setSugerido] = useState(false);
  const [sinSugerencias, setSinSugerencias] = useState(false);
  const [bloqueada, setBloqueada] = useState(Boolean(conv.bloqueada) || variante === 'bloqueada');
  const [silenciada, setSilenciada] = useState(false);
  const [dialogo, setDialogo] = useState<'reportar' | 'bloquear' | null>(variante === 'reportar' ? 'reportar' : null);
  const [aviso, setAviso] = useState<string | null>(null);
  const compositor = useRef<RefCompositor>(null);
  const cerrarAviso = useCallback(() => setAviso(null), []);

  const d = datos.estado === 'listo' ? datos.datos : null;
  // Mesa «Sugerencia en el campo»: el primer chip ya copiado al compositor.
  const primera = d?.sugerencias[0]?.texto;
  useEffect(() => {
    if (variante === 'sugerencia' && primera) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTexto(primera);
      setSugerido(true);
    }
  }, [variante, primera]);

  const hilo = d ? [...d.mensajes, ...locales] : locales;
  const ref = useAlFinal(hilo.length);

  if (datos.estado === 'cargando') return <><HiloCargando /><ContextoVacio /></>;
  if (datos.estado === 'error' || !d) {
    return (
      <>
        <section className="w-chat__hilo" aria-label={`Conversación con ${conv.titulo}`} style={{ justifyContent: 'center' }}>
          <ErrorCarga titulo="No pudimos cargar tus mensajes." reintentar={datos.recargar} />
        </section>
        <ContextoVacio />
      </>
    );
  }

  const boletos = d.compras.flatMap((v) => v.boletos).sort((a, b) => a - b);
  const compra = [...d.compras].sort((a, b) => a.instante.localeCompare(b.instante))[0];
  const nombre = compra?.comprador.nombre;
  const primerNombre = nombre?.split(/\s+/)[0] ?? '';
  const rol = primerNombre.toLowerCase().endsWith('a') ? 'Compradora' : 'Comprador';
  const mandar = () => {
    enviar(texto);
    setTexto('');
    setSugerido(false);
  };

  return (
    <>
      <section className="w-chat__hilo" aria-label={`Conversación con ${conv.titulo}`}>
        <div className="w7-hilo-barra">
          <VolverBandeja />
          <span className="cl-avatar cl-avatar--s" aria-hidden="true">
            {nombre ? inicialesNombre(nombre) : iniciales(conv.titulo)}
          </span>
          <span className="w7-hilo-barra__texto">
            <span className="w7-fuerte">{conv.titulo}</span>
            {boletos.length ? (
              <span className="w7-pie">
                {rol} · {boletos.length} {boletos.length === 1 ? 'boleto' : 'boletos'} de esta rifa
              </span>
            ) : null}
          </span>
          <MenuOpciones
            opciones={[
              { texto: silenciada ? 'Quitar silencio' : 'Silenciar', icono: 'silencio', alElegir: () => setSilenciada((v) => !v) },
              { texto: 'Respuestas automáticas', icono: 'automatica', alElegir: () => router.push('/respuestas-automaticas') },
              { texto: 'Reportar', icono: 'reportar', alElegir: () => setDialogo('reportar') },
              ...(bloqueada ? [] : [{ texto: 'Bloquear', icono: 'bloquear', alElegir: () => setDialogo('bloquear') }]),
            ]}
          />
        </div>
        {d.rifa ? <TarjetaRifaFija rifa={d.rifa} /> : null}
        <div className="w7-mensajes r7m-hilo" aria-label="Mensajes" ref={ref} tabIndex={0}>
          <p className="cl-chat__bloqueo">
            <Icono nombre="candado" tamano={20} />
            <span>Esta conversación es privada. Los teléfonos y los enlaces de pago se ocultan solos. Puedes reportar o bloquear desde el menú.</span>
          </p>
          <Burbujas mensajes={hilo} hoy={d.hoy} reintentar={reintentar} />
        </div>
        {bloqueada ? (
          <div className="w7-barra-bloqueo">
            <span className="w7-fila">
              <Icono nombre="bloquear" tamano={20} />
              Bloqueaste a {conv.titulo}. No puede escribirte.
            </span>
            <button className="cl-btn cl-btn--texto" type="button" onClick={() => setBloqueada(false)}>
              Desbloquear
            </button>
          </div>
        ) : (
          <>
            {!texto && !sinSugerencias && d.sugerencias.length ? (
              <div className="w7-sugeridas" aria-label="Respuestas sugeridas">
                <div className="w7-sugeridas__cabeza">
                  <Icono nombre="asistente" tamano={16} />
                  <span>Sugerida por el asistente · Inteligencia artificial</span>
                  <button className="cl-btn cl-btn--texto" type="button" onClick={() => setSinSugerencias(true)}>
                    Ocultar
                  </button>
                </div>
                {d.sugerencias.map((s) => (
                  <button
                    key={s.id}
                    className="w7-chip-ia"
                    type="button"
                    onClick={() => {
                      setTexto(s.texto);
                      setSugerido(true);
                      requestAnimationFrame(() => compositor.current?.enfocar());
                    }}
                  >
                    <Icono nombre="asistente" tamano={16} />
                    <span>{s.texto}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <Compositor
              ref={compositor}
              valor={texto}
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
            />
          </>
        )}
      </section>
      <aside className="w-chat__contexto w7-contexto r7m-contexto" aria-label="Contexto de la conversación">
        <div className="w7-contexto__bloque">
          <div className="w7-fila" style={{ gap: 12 }}>
            <span className="cl-avatar w7-av56" aria-hidden="true">
              {nombre ? inicialesNombre(nombre) : iniciales(conv.titulo)}
            </span>
            <div className="w7-pila-1">
              <span className="w7-fuerte">{conv.titulo}</span>
              {nombre ? <span className="w7-pie">{nombreCorto(nombre)}</span> : null}
            </div>
          </div>
          {compra ? (
            <p className="w7-pie">
              Compró el <span className="w7-mono">{`${formatearFecha(compra.instante)} · ${formatearHora(compra.instante)}`}</span>
            </p>
          ) : null}
          <button className="cl-btn cl-btn--texto" type="button" disabled style={{ alignSelf: 'flex-start', padding: 0, minHeight: 32 }}>
            Ver perfil
          </button>
        </div>
        {boletos.length && d.rifa ? (() => {
          const precio = d.rifa.precio;
          return (
          <div className="w7-contexto__bloque">
            <span className="cl-rotulo">Sus boletos en esta rifa</span>
            {boletos.map((b) => (
              <div key={b} className="w7-separa">
                <span className="cl-h3">
                  <span className="w7-mono" style={{ fontWeight: 500 }}>
                    {formatearBoleto(b)}
                  </span>
                </span>
                <span className="w7-dato">{formatearPesos(precio)}</span>
              </div>
            ))}
          </div>
          );
        })() : null}
        {d.rifa ? <BloqueRifa rifa={d.rifa} /> : null}
        <div className="w7-contexto__bloque" style={{ gap: 4 }}>
          <button className="w7-accion-ctx" type="button" onClick={() => setDialogo('reportar')}>
            <Icono nombre="reportar" tamano={20} />
            Reportar
          </button>
          {bloqueada ? (
            <button className="w7-accion-ctx" type="button" onClick={() => setBloqueada(false)}>
              <Icono nombre="bloquear" tamano={20} />
              Desbloquear
            </button>
          ) : (
            <button className="w7-accion-ctx" type="button" onClick={() => setDialogo('bloquear')}>
              <Icono nombre="bloquear" tamano={20} />
              Bloquear
            </button>
          )}
          <Link className="w7-accion-ctx" href="/respuestas-automaticas" style={{ textDecoration: 'none' }}>
            <Icono nombre="automatica" tamano={20} />
            Respuestas automáticas
          </Link>
        </div>
      </aside>
      {dialogo === 'reportar' ? (
        <DialogoReportar
          alias={conv.titulo}
          alEnviar={(motivo) => repo.reportarConversacion(conv.id, motivo)}
          alCerrar={() => setDialogo(null)}
          alBloquear={() => setDialogo('bloquear')}
        />
      ) : null}
      {dialogo === 'bloquear' ? (
        <DialogoBloquear
          alias={conv.titulo}
          alCerrar={() => setDialogo(null)}
          alBloquear={async () => {
            setDialogo(null);
            try {
              await repo.bloquearConversacion(conv.id);
              setBloqueada(true);
              alCambiar();
            } catch {
              setAviso('No pudimos cargar la información.');
            }
          }}
        />
      ) : null}
      {aviso ? <AvisoBreve texto={aviso} alCerrar={cerrarAviso} error /> : null}
    </>
  );
}

/** Bloque «Rifa» de la columna de contexto: sello, póliza y sorteo. */
export function BloqueRifa({ rifa }: { rifa: Rifa }) {
  const poliza = rifa.poliza?.numero?.replace(/^Póliza\s*/, '');
  return (
    <div className="w7-contexto__bloque">
      <span className="cl-rotulo">Rifa</span>
      {rifa.autorizacion ? (
        <p className="w7-fila">
          <Icono nombre="autorizacion" tamano={20} />
          <span>
            Autorizada · <span className="w7-d">{rifa.autorizacion}</span>
          </span>
        </p>
      ) : null}
      {poliza ? (
        <p className="w7-fila">
          <Icono nombre="poliza" tamano={20} />
          <span>
            Póliza <span className="w7-d">{poliza}</span>
          </span>
        </p>
      ) : null}
      <p className="w7-fila" style={{ alignItems: 'flex-start' }}>
        <Icono nombre="fecha" tamano={20} />
        <span>
          Sorteo <span className="w7-d">{`${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}`}</span>
          <br />
          <span className="w7-pie">{loteria(rifa.loteria).nombre}</span>
        </span>
      </p>
    </div>
  );
}
