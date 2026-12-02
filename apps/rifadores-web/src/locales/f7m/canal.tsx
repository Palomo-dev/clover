'use client';

/**
 * R24 · Canal de la rifa: novedades que reciben todos los compradores. Solo publica el rifador,
 * con confirmación; si la novedad lleva un teléfono o un enlace, «Publicar» se bloquea hasta corregir.
 */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  cifrasEnPalabras,
  cifrasGanadoras,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  loteria,
  ocultarContactos,
  tamanoDe,
  type Conversacion,
  type Mensaje,
  type ResumenVentas,
  type Rifa,
  type Rifador,
} from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { useVariante } from '@/locales/variante';
import { AvisoBreve, ConCifras, ContextoVacio, MenuOpciones, TarjetaRifaFija, inicialesNombre } from './comun';
import { esEnvio } from './compositor';
import { HiloCargando, VolverBandeja, useAlFinal } from './conversacion';
import { DialogoAntesDespues, DialogoConfirmar } from './dialogos';
import { InsigniaVerificado } from '@clover/ui-web';

const MAXIMO = 500;

export const ERROR_NOVEDAD = {
  telefono: 'Quita el número de teléfono. Las novedades no pueden llevar datos de contacto.',
  'enlace-pago': 'Quita el enlace. Los boletos solo se pagan dentro de Clover.',
} as const;

/** Frases que presionan a comprar (revisión previa del asistente, guionizada). */
const PRESION = /quedan pocos|se acaban/i;

/** Textos de ejemplo de las mesas de estado. */
const EJEMPLO = {
  revision: '¡Quedan pocos, compra ya que se acaban!',
  error: 'Llegó la moto. Si tienes dudas, llámanos al 300 000 0000.',
} as const;

interface DatosCanal {
  hoy: string;
  rifa: Rifa;
  ventas: ResumenVentas;
  rifador: Rifador;
  mensajes: Mensaje[];
  cifras: string;
}

interface Novedad {
  m: Mensaje;
  foto?: string;
  enviando?: boolean;
  nueva?: boolean;
}

/** Ideas del asistente: borradores con las cifras de la rifa (guionizados, no publican nada). */
function ideas(d: DatosCanal) {
  const fecha = formatearFecha(d.rifa.fechaSorteo);
  const lot = loteria(d.rifa.loteria).nombre;
  return [
    {
      titulo: 'Contar cuántos boletos quedan',
      texto: `Van ${d.ventas.vendidos} boletos vendidos de ${formatearCantidad(d.rifa.boletos)}. Quedan ${d.ventas.disponibles}. El sorteo es el ${fecha} a las ${d.rifa.horaSorteo} con la ${lot}.`,
    },
    { titulo: 'Recordar la fecha del sorteo', texto: `El sorteo es el ${fecha} a las ${d.rifa.horaSorteo} con la ${lot}.` },
    {
      titulo: 'Explicar cómo se elige al ganador',
      texto: `El ganador es el boleto cuyas últimas ${d.cifras} cifras coinciden con las del premio mayor de la ${lot} del ${fecha}.`,
    },
  ];
}

export function ChatCanal({ conv, alCambiar }: { conv: Conversacion; alCambiar: () => void }) {
  const variante = useVariante();
  const repo = useRepositorio();
  const router = useRouter();
  const datos = useDatos<DatosCanal | null>(
    async (r) => {
      if (!conv.rifaId) return null;
      const [rifa, ventas, rifador, mensajes, sesion, reglas] = await Promise.all([
        r.obtenerRifa(conv.rifaId),
        r.obtenerVentas(conv.rifaId),
        r.obtenerRifador(),
        r.listarMensajes(conv.id),
        r.obtenerSesion(),
        r.obtenerReglas(),
      ]);
      let cifras = '';
      try {
        cifras = cifrasEnPalabras(cifrasGanadoras(tamanoDe(rifa.boletos, reglas.tamanos)));
      } catch {
        cifras = '';
      }
      return { hoy: sesion?.hoy ?? new Date().toISOString().slice(0, 10), rifa, ventas, rifador, mensajes, cifras };
    },
    [conv.id, conv.rifaId],
  );
  const d = datos.estado === 'listo' ? datos.datos : null;
  const [texto, setTexto] = useState<string>(variante === 'revision' ? EJEMPLO.revision : variante === 'error' ? EJEMPLO.error : '');
  const [cargado, setCargado] = useState(variante === 'revision' || variante === 'error');
  const [ignorada, setIgnorada] = useState<string | null>(null);
  const [nuevas, setNuevas] = useState<Novedad[]>([]);
  const [foto, setFoto] = useState<{ url: string; nombre: string } | null>(null);
  const [dialogo, setDialogo] = useState<'confirmar' | 'cambiar' | null>(variante === 'confirmar' ? 'confirmar' : null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [avisoError, setAvisoError] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);
  const cerrarAviso = useCallback(() => setAviso(null), []);

  // Mesa principal: el borrador de la primera idea ya está en el campo (no se publica solo).
  const borrador = d ? (ideas(d)[0]?.texto ?? '') : '';
  useEffect(() => {
    if (!cargado && borrador) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTexto(borrador);
      setCargado(true);
    }
  }, [cargado, borrador]);

  const novedades: Novedad[] = [...(d?.mensajes ?? []).filter((m) => m.autor === 'rifador').map((m) => ({ m })), ...nuevas];
  const ref = useAlFinal(novedades.length);

  if (datos.estado === 'cargando') return <><HiloCargando /><ContextoVacio /></>;
  if (datos.estado === 'error' || !d) {
    return (
      <>
        <section className="w-chat__hilo" aria-label="Canal de la rifa" style={{ justifyContent: 'center' }}>
          <ErrorCarga titulo="No pudimos cargar el canal." reintentar={datos.recargar} />
        </section>
        <ContextoVacio />
      </>
    );
  }

  const compradores = d.ventas.compradoresDistintos;
  const avisos = texto.trim() ? ocultarContactos(texto).avisos : [];
  const error = avisos.includes('telefono') ? ERROR_NOVEDAD.telefono : avisos.includes('enlace-pago') ? ERROR_NOVEDAD['enlace-pago'] : null;
  const presion = PRESION.test(texto) && ignorada !== texto;
  const despues = `Quedan ${d.ventas.disponibles} boletos de ${formatearCantidad(d.rifa.boletos)}. El sorteo es el ${formatearFecha(d.rifa.fechaSorteo)}.`;
  const puedePublicar = Boolean(texto.trim()) && !error && !publicando;
  const ahora = new Date();
  const horaAhora = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;

  const publicar = async () => {
    setDialogo(null);
    setPublicando(true);
    try {
      const m = await repo.enviarMensaje(conv.id, texto);
      const nueva: Novedad = { m, enviando: true, nueva: true, ...(foto ? { foto: foto.url } : {}) };
      setNuevas((ns) => [...ns, nueva]);
      setTexto('');
      setFoto(null);
      setAvisoError(false);
      setAviso('Publicamos tu novedad.');
      alCambiar();
      setTimeout(() => setNuevas((ns) => ns.map((n) => (n.m.id === m.id ? { ...n, enviando: false } : n))), 1500);
    } catch {
      setAvisoError(true);
      setAviso('No se envió. Haz clic para reintentar.');
    } finally {
      setPublicando(false);
    }
  };

  return (
    <>
      <section className="w-chat__hilo" aria-label="Canal de la rifa">
        <div className="w7-hilo-barra">
          <VolverBandeja />
          <span className="cl-icono-caja w7-caja32">
            <Icono nombre="canal" tamano={20} />
          </span>
          <span className="w7-hilo-barra__texto">
            <span className="w7-fuerte">Canal de la rifa</span>
            <span className="w7-pie">{d.rifa.titulo}</span>
          </span>
          <MenuOpciones opciones={[{ texto: 'Ver la rifa', icono: 'rifas', alElegir: () => router.push(`/rifas/${d.rifa.id}`) }]} />
        </div>
        <TarjetaRifaFija rifa={d.rifa} />
        <p className="w7-aviso-chat" style={{ margin: '12px 24px 0', width: 'auto', alignSelf: 'stretch', flex: 'none' }}>
          <Icono nombre="info" tamano={20} />
          <span>Solo tú publicas aquí. Los {compradores} compradores de esta rifa lo leen y reciben una notificación. Para preguntas, usan el chat o las preguntas de la rifa.</span>
        </p>
        <div className="w7-mensajes r7m-hilo" aria-label="Novedades" ref={ref} tabIndex={0}>
          {novedades.length === 0 ? (
            <div className="cl-estado">
              <span className="cl-icono-caja cl-icono-caja--l">
                <Icono nombre="canal" tamano={48} />
              </span>
              <h2 className="cl-estado__titulo">Aún no publicas novedades</h2>
              <p className="cl-estado__texto">Cuenta cómo va la rifa: la llegada del premio, cuántos boletos van, la fecha del sorteo.</p>
            </div>
          ) : null}
          {novedades.map((n) => (
            <TarjetaNovedad key={n.m.id} rifador={d.rifador} cuando={`${formatearFecha(n.m.instante)} · ${formatearHora(n.m.instante)}`} texto={n.m.texto} {...(n.foto ? { foto: n.foto } : {})}>
              {n.nueva ? (
                <p className="w7-pie" aria-live="polite">
                  {n.enviando ? (
                    <>
                      Enviando a <span className="w7-mono">{compradores}</span> compradores…
                    </>
                  ) : (
                    <>
                      Lo vieron <span className="w7-mono">0</span> compradores
                    </>
                  )}
                </p>
              ) : null}
            </TarjetaNovedad>
          ))}
        </div>
        {presion ? (
          <div className="w7-revision-canal" aria-live="polite">
            <div className="cl-burbuja cl-burbuja--asistente">
              <span className="cl-burbuja__autor">
                <Icono nombre="asistente" tamano={16} />
                Asistente de Clover · Inteligencia artificial
              </span>
              <p>
                “Quedan pocos” y “se acaban” presionan a comprar. Quedan <span className="w7-d">{d.ventas.disponibles}</span> boletos: mejor di la cifra exacta.
              </p>
              <div className="cl-grupo-botones" style={{ marginTop: 12 }}>
                <button className="cl-btn cl-btn--secundario w7-btn-chico" type="button" onClick={() => setDialogo('cambiar')}>
                  <span>
                    Usar: “Quedan <span className="w7-d">{d.ventas.disponibles}</span> boletos de <span className="w7-d">{formatearCantidad(d.rifa.boletos)}</span>.”
                  </span>
                </button>
                <button className="cl-btn cl-btn--texto w7-btn-chico" type="button" onClick={() => setIgnorada(texto)}>
                  Ignorar
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="w7-sugeridas" aria-label="Ideas del asistente">
            <div className="w7-sugeridas__cabeza">
              <Icono nombre="asistente" tamano={16} />
              <span>Sugerida por el asistente · Inteligencia artificial</span>
            </div>
            <div className="w7-chips-ia">
              {ideas(d).map((i) => (
                <button key={i.titulo} className="w7-chip-ia w7-chip-ia--fila" type="button" onClick={() => setTexto(i.texto)}>
                  <Icono nombre="asistente" tamano={16} />
                  <span>{i.titulo}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <p className="w7-pie" style={{ padding: '12px 24px 0', borderTop: '1px solid var(--cl-linea)' }}>
          Llega a los <span className="w7-mono">{compradores}</span> compradores de esta rifa, con notificación.
        </p>
        {foto ? (
          <div className="r7m-foto-adjunta">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={foto.url} alt={`Foto elegida: ${foto.nombre}`} />
            <span className="w7-pie">Foto: sin menores, sin dinero en efectivo y sin datos de contacto.</span>
            <button className="cl-btn-icono" type="button" aria-label="Quitar la foto" onClick={() => setFoto(null)}>
              <Icono nombre="cerrar" tamano={20} />
            </button>
          </div>
        ) : null}
        <div className="w7-redactar-canal">
          <button className="cl-btn-icono" type="button" aria-label="Adjuntar foto" onClick={() => archivo.current?.click()}>
            <Icono nombre="imagen" />
          </button>
          <input
            ref={archivo}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setFoto({ url: URL.createObjectURL(f), nombre: f.name });
              e.target.value = '';
            }}
          />
          <label className={`cl-entrada${error ? ' w7-entrada-error' : ''}`}>
            <textarea
              style={{ height: 120 }}
              aria-label="Escribe una novedad para tus compradores"
              placeholder="Escribe una novedad para tus compradores"
              maxLength={MAXIMO}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (esEnvio(e)) {
                  e.preventDefault();
                  if (puedePublicar) setDialogo('confirmar');
                }
              }}
              {...(error ? { 'aria-invalid': true, 'aria-describedby': 'r7m-error-canal' } : {})}
            />
            <span className="w7-contador" aria-hidden="true">
              {texto.length} / {MAXIMO}
            </span>
          </label>
          <button className="cl-btn" type="button" disabled={!puedePublicar} onClick={() => setDialogo('confirmar')}>
            Publicar
          </button>
        </div>
        {error ? (
          <p className="cl-campo__error w7-error-canal" id="r7m-error-canal" role="alert">
            <Icono nombre="error-circulo" tamano={16} />
            {error}
          </p>
        ) : null}
      </section>
      <aside className="w-chat__contexto w7-contexto r7m-contexto" aria-label="Contexto del canal">
        <div className="w7-contexto__bloque">
          <span className="cl-rotulo">Quiénes la reciben</span>
          <span className="w7-cifra">{compradores}</span>
          <span className="w7-gris">compradores</span>
        </div>
        <div className="w7-contexto__bloque">
          <span className="cl-rotulo">Rifa</span>
          <span className="w7-fuerte">{d.rifa.titulo}</span>
          <div className="cl-progreso">
            <div className="cl-progreso__barra">
              <span style={{ ['--valor' as string]: `${Math.round((d.rifa.vendidos / d.rifa.boletos) * 100)}%` }} />
            </div>
            <div className="cl-progreso__texto">
              <span>
                {formatearCantidad(d.rifa.vendidos)} de {formatearCantidad(d.rifa.boletos)} vendidos
              </span>
            </div>
          </div>
          {d.rifa.autorizacion ? (
            <p className="w7-fila">
              <Icono nombre="autorizacion" tamano={20} />
              <span>
                Autorizada · <span className="w7-d">{d.rifa.autorizacion}</span>
              </span>
            </p>
          ) : null}
        </div>
      </aside>
      {dialogo === 'confirmar' ? (
        <DialogoConfirmar
          titulo="¿Publicar esta novedad?"
          texto={`La reciben los ${compradores} compradores de ${d.rifa.titulo}, con notificación. No se puede editar después; sí puedes borrarla.`}
          confirmar="Publicar"
          cancelar="Seguir editando"
          alConfirmar={publicar}
          alCerrar={() => setDialogo(null)}
        >
          <TarjetaNovedad rifador={d.rifador} cuando={`${formatearFecha(d.hoy)} · ${horaAhora}`} texto={texto} ancha {...(foto ? { foto: foto.url } : {})} />
        </DialogoConfirmar>
      ) : null}
      {dialogo === 'cambiar' ? (
        <DialogoAntesDespues
          titulo="¿Cambiar el texto de la novedad?"
          antes={texto}
          despues={despues}
          alCerrar={() => setDialogo(null)}
          alConfirmar={() => {
            setTexto(despues);
            setDialogo(null);
          }}
        />
      ) : null}
      {aviso ? <AvisoBreve texto={aviso} alCerrar={cerrarAviso} error={avisoError} /> : null}
    </>
  );
}

/** Tarjeta de novedad: autor verificado, fecha en Mono, texto y foto opcional. */
function TarjetaNovedad({ rifador, cuando, texto, foto, ancha, children }: { rifador: Rifador; cuando: string; texto: string; foto?: string; ancha?: boolean; children?: ReactNode }) {
  return (
    <article className="w7-novedad" style={ancha ? { maxWidth: 'none' } : undefined}>
      <div className="w7-separa">
        <span className="w7-fila" style={{ fontSize: 12, lineHeight: '17px', fontWeight: 600 }}>
          <span className="cl-avatar cl-avatar--rifador w7-av24" aria-hidden="true">
            {inicialesNombre(rifador.nombre)}
          </span>
          {rifador.nombre}
          {rifador.verificado ? <InsigniaVerificado tamano={16} /> : null}
        </span>
        <span className="w7-mono-pie">{cuando}</span>
      </div>
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="r7m-novedad-foto" src={foto} alt="Foto de la novedad" />
      ) : null}
      <p>
        <ConCifras texto={texto} />
      </p>
      {children}
    </article>
  );
}
