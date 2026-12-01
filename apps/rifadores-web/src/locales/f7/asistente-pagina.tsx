'use client';

/**
 * R27 · Asistente del rifador, página `/asistente` (diseno/rweb/f7.md §R27): conversación a la
 * izquierda y columna de 400 con lo que falta y las sugerencias (o «Para tu video»).
 * `?estado=videos` muestra la variante B; `?estado=panel-r10`, el panel de 400 abierto sobre R10.
 */
import Link from 'next/link';
import { useCallback, useEffect, useRef } from 'react';
import { HOY, HOY_CREACION, formatearFecha } from '@clover/datos-rifadores';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { PanelAsistente } from '@/locales/panel-asistente';
import { useVariante } from '@/locales/variante';
import {
  BloqueGuion,
  BloqueSubtitulos,
  DialogosAsistente,
  ListaFalta,
  ListaRevision,
  PASOS_CREAR,
  PieAdelanto,
  PiezaHilo,
  Redactar,
  rutaPaso,
  textoDescripcion,
  tituloRevision,
  useConversacion,
  useEscena,
  useSoltarArchivo,
  type Aplicable,
  type Conversacion,
  type Escena,
  type NuevoItem,
} from './asistente';
import { AvisoBreve, MenuMas } from './comun';
import { ConCifras } from './texto';

const TITULO = (
  <>
    Asistente de Clover <span className="w7-etiqueta-ia r7-etiqueta-titulo">Inteligencia artificial</span>
  </>
);

export function PantallaAsistente() {
  const variante = useVariante();
  const escena = useEscena();
  if (variante === 'panel-r10') return <PanelSobreR10 />;
  if (escena.estado === 'cargando') {
    return (
      <MarcoEscritorio activo="asistente" migas="Asistente de Clover" titulo={TITULO}>
        <Cargando filas={5} />
      </MarcoEscritorio>
    );
  }
  if (escena.estado === 'error') {
    return (
      <MarcoEscritorio activo="asistente" migas="Asistente de Clover" titulo={TITULO}>
        <ErrorCarga reintentar={escena.recargar} />
      </MarcoEscritorio>
    );
  }
  return <Asistente e={escena.datos} variante={variante} />;
}

function inicialPagina(e: Escena, videos: boolean): NuevoItem[] {
  if (videos) {
    return [
      { k: 'dia', texto: `Hoy · ${formatearFecha(HOY)}` },
      { k: 'propia', texto: 'Hazme un guion de 30 segundos para un video de la moto.' },
      { k: 'guion' },
      { k: 'propia', texto: 'Hazle subtítulos.', adjunto: { tipo: 'video', texto: `prueba-manejo.mp4 · ${e.video?.duracion ?? '00:28'}` } },
      { k: 'subtitulos' },
    ];
  }
  return [
    { k: 'dia', texto: `Hoy · ${formatearFecha(HOY_CREACION)}` },
    { k: 'presentacion' },
    { k: 'chips', juego: 'crear' },
    { k: 'propia', texto: 'Redacta la descripción.' },
    { k: 'descripcion', texto: textoDescripcion(e) },
    { k: 'propia', texto: 'Lee mi factura.', adjunto: { tipo: 'factura', texto: e.factura } },
    { k: 'factura', archivo: e.factura },
  ];
}

function Asistente({ e, variante }: { e: Escena; variante: string }) {
  const videos = variante === 'videos';
  const inicial = inicialPagina(e, videos);
  const c = useConversacion(e, inicial, variante === 'descripcion' ? 'descripcion' : variante === 'factura' ? 'factura' : null);
  const soltar = useSoltarArchivo(c);
  const hilo = useRef<HTMLDivElement>(null);
  const cerrarAviso = useCallback(() => c.setAviso(null), [c]);
  useEffect(() => {
    const h = hilo.current;
    // Como en un chat: se ve lo último.
    if (h) h.scrollTop = h.scrollHeight;
  }, [c.items.length]);

  return (
    <MarcoEscritorio
      activo="asistente"
      migas="Asistente de Clover"
      titulo={TITULO}
      sinContenido
      acciones={
        <MenuMas
          etiqueta="Más opciones"
          opciones={[
            { texto: 'Borrar conversación', alElegir: () => c.setDialogo('borrar') },
            { texto: 'Cómo funciona el asistente', alElegir: () => c.setDialogo('como') },
          ]}
        />
      }
      capas={<DialogosAsistente c={c} e={e} />}
    >
      <div className="w7-r27">
        <section className="w7-r27__conv" aria-label="Conversación con el asistente">
          {videos ? (
            <div className="w7-franja">
              <Icono nombre="video" tamano={20} />
              <span className="w7-franja__texto">
                <span className="w7-fuerte w7-corta">Nuevo video: {e.titulo}</span>
              </span>
              <Link className="cl-btn-icono" href="/videos/nuevo" aria-label="Ir al video">
                <Icono nombre="adelante" />
              </Link>
            </div>
          ) : (
            <div className="w7-franja">
              <Icono nombre="premio" tamano={20} />
              <span className="w7-franja__texto">
                <span className="w7-fuerte w7-corta">Creando: {e.titulo}</span>
                <span className="w7-mono-pie">Paso 4 de 6 · {PASOS_CREAR[3]}</span>
              </span>
              <Link className="cl-btn cl-btn--secundario" href={rutaPaso(4)}>
                Ir al paso
              </Link>
            </div>
          )}
          <div className={`w7-r27__hilo r7-hilo${soltar.soltando ? ' is-soltando' : ''}`} ref={hilo} {...soltar.props}>
            <div className="w7-r27__ancho" aria-live="polite">
              {c.items.map((it) => (
                <PiezaHilo key={it.id} item={it} e={e} c={c} />
              ))}
              {c.error ? (
                <p className="w7-fila w7-pie w7-negro" role="alert" style={{ alignSelf: 'flex-end' }}>
                  <Icono nombre="alerta" tamano={16} />
                  {c.error}
                </p>
              ) : null}
            </div>
            {soltar.soltando ? <p className="r7-hilo__soltar">Suelta el archivo para que el asistente lo lea</p> : null}
          </div>
          <p className="w7-r27__pie w7-pie">El asistente es una inteligencia artificial y puede equivocarse. No cambia nada sin tu confirmación.</p>
          <div className="w7-r27__redactar">
            <Redactar c={c} />
          </div>
        </section>
        {videos ? <LadoVideo e={e} c={c} /> : <LadoCrear e={e} c={c} />}
      </div>
      <AvisoBreve aviso={c.aviso} alCerrar={cerrarAviso} />
    </MarcoEscritorio>
  );
}

function BotonAplicar({ c, que, texto }: { c: Conversacion; que: Aplicable; texto: string }) {
  if (c.aplicadas.includes(que)) {
    return (
      <div className="w7-fila">
        <span className="cl-etiqueta cl-etiqueta--exito">
          <Icono nombre="check" tamano={16} />
          Aplicada
        </span>
        <button className="cl-btn cl-btn--texto w7-btn-chico" type="button" onClick={() => c.deshacer(que)}>
          Deshacer
        </button>
      </div>
    );
  }
  return (
    <button className="cl-btn w7-btn-chico" type="button" style={{ alignSelf: 'flex-start' }} onClick={() => c.setDialogo(que)}>
      {texto}
    </button>
  );
}

function LadoCrear({ e, c }: { e: Escena; c: Conversacion }) {
  // Sugerencias que produjo el hilo, la más nueva arriba.
  const sugerencias = [...c.items].reverse().filter((x, i, arr) => (x.k === 'factura' || x.k === 'descripcion') && arr.findIndex((y) => y.k === x.k) === i);
  return (
    <aside className="w7-r27__lado" aria-label="Lo que falta y sugerencias">
      <section className="w7-falta" aria-label="Lo que falta">
        <h2 className="cl-h3">Lo que falta</h2>
        <p>Llevas 4 de 7. Esto es lo que falta para enviar la rifa a revisión:</p>
        <ListaFalta e={e} sinMargen />
        <PieAdelanto e={e} />
      </section>
      {sugerencias.length ? (
        <section className="w7-pila-3" aria-label="Sugerencias">
          <h2 className="cl-h3">Sugerencias</h2>
          {sugerencias.map((s) =>
            s.k === 'factura' ? (
              <div key="factura" className="w7-sug-lado">
                <span className="cl-campo__etiqueta w7-fuerte">
                  Datos de la factura · <span className="w7-mono">{s.archivo}</span>
                </span>
                <p className="w7-sug-lado__texto">Vendedor, a nombre de, producto, estado, fecha y valor. Serial y número de motor por revisar.</p>
                <BotonAplicar c={c} que="factura" texto="Usar estos datos" />
              </div>
            ) : (
              <div key="descripcion" className="w7-sug-lado">
                <span className="cl-campo__etiqueta w7-fuerte">Sugerencia · Descripción del premio</span>
                <p className="w7-sug-lado__texto">
                  <ConCifras texto={c.propuesta} />
                </p>
                <BotonAplicar c={c} que="descripcion" texto="Aplicar a la descripción" />
              </div>
            ),
          )}
        </section>
      ) : null}
    </aside>
  );
}

function LadoVideo({ e, c }: { e: Escena; c: Conversacion }) {
  return (
    <aside className="w7-r27__lado" aria-label="Para tu video">
      <h2 className="cl-h3">Para tu video</h2>
      <section className="w7-falta" aria-label="Guion">
        <div className="w7-separa">
          <span className="w7-fuerte">Guion</span>
          <span className="w7-mono-pie">00:00–00:30</span>
        </div>
        <BloqueGuion e={e} compacto />
        <BotonAplicar c={c} que="guion" texto="Usar este guion en un video" />
      </section>
      <section className="w7-falta" aria-label="Subtítulos">
        <div className="w7-separa">
          <span className="w7-fuerte">Subtítulos</span>
          <span className="w7-mono-pie">prueba-manejo.mp4 · {e.video?.duracion ?? '00:28'}</span>
        </div>
        <BloqueSubtitulos e={e} />
        <BotonAplicar c={c} que="subtitulos" texto="Agregar subtítulos al video" />
      </section>
      <section className="w7-falta" aria-label="Revisión previa">
        <span className="w7-fuerte">{tituloRevision(2)}</span>
        <ListaRevision e={e} lado />
        <p className="w7-pie">Esta revisión es una ayuda y puede equivocarse. La decisión final la toma una persona del equipo de Clover.</p>
      </section>
    </aside>
  );
}

// ---------------------------------------------------------------- Panel sobre R10 (mesa R27-1440-panel-r10)

/**
 * Fondo de referencia: el paso 4 de crear rifa (R10 es del flujo 5) con el panel del asistente
 * abierto en lugar del simulador. En la app real el panel se abre con el botón de la cabecera.
 */
function PanelSobreR10() {
  return (
    <MarcoEscritorio
      activo="crear"
      enfoque
      migas="Mis rifas"
      titulo="Crear rifa"
      sinContenido
      acciones={
        <Link className="cl-btn cl-btn--texto" href="/inicio">
          Guardar y salir
        </Link>
      }
      capas={<PanelAsistente alCerrar={() => window.history.back()} ruta="/crear/evidencias" />}
    >
      <div className="w-crear">
        <aside className="w-crear__pasos" aria-label="Pasos de la rifa">
          <ol className="w5-pasos">
            {PASOS_CREAR.map((p, i) => (
              <li key={p}>
                <span className={`w5-paso${i < 3 ? ' is-hecho' : i === 3 ? ' is-actual' : ''}`} {...(i === 3 ? { 'aria-current': 'step' as const } : {})}>
                  <span className="w5-paso__m">{i < 3 ? <Icono nombre="check" /> : i + 1}</span>
                  {p}
                </span>
              </li>
            ))}
          </ol>
        </aside>
        <div className="w-crear__form w5-form-ancho">
          <div className="w5-form w5-form--696">
            <div className="w5-encabezado">
              <h2>Pruebas del premio</h2>
              <p>Con estos documentos verificamos que el premio es nuevo y es tuyo.</p>
            </div>
          </div>
        </div>
        <div className="w-crear__sim" aria-hidden="true" />
      </div>
    </MarcoEscritorio>
  );
}
