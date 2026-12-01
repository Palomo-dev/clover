'use client';

/**
 * Panel del Asistente de Clover (400 px) que se abre desde el botón de la cabecera de cualquier
 * pantalla (diseno/rweb/base.md §5.6 y la mesa R27-1440-panel-r10). Escape lo cierra.
 * Guionizado (`sugerenciasAsistente`, `preguntarAsistente`); siempre dice «Inteligencia artificial»
 * y nada cambia sin confirmación. En crear rifa reemplaza al simulador y trae lo que falta.
 */
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Cargando, ErrorCarga } from './estados';
import { PanelDerecho } from './dialogo';
import { Icono } from './icono';
import {
  DialogosAsistente,
  PASOS_CREAR,
  PiezaHilo,
  Redactar,
  pasoDeRuta,
  useConversacion,
  useEscena,
  useSoltarArchivo,
  type Contexto,
  type Escena,
  type NuevoItem,
} from './f7/asistente';
import { AvisoBreve } from './f7/comun';

type ContextoPanel = Contexto | 'general';

export function contextoDeRuta(ruta: string): ContextoPanel {
  if (ruta.startsWith('/crear')) return 'crear-rifa';
  if (ruta.startsWith('/videos')) return 'video';
  if (ruta.startsWith('/preguntas')) return 'pregunta';
  if (ruta.startsWith('/mensajes')) return 'chat';
  return 'general';
}

function inicialPanel(contexto: ContextoPanel): NuevoItem[] {
  switch (contexto) {
    case 'crear-rifa':
      return [{ k: 'propia', texto: '¿Qué me falta?' }, { k: 'falta' }];
    case 'video':
      return [{ k: 'presentacion' }, { k: 'chips', juego: 'video' }, { k: 'sugeridas', contexto: 'video' }];
    case 'chat':
    case 'pregunta':
      return [{ k: 'presentacion' }, { k: 'sugeridas', contexto }];
    default:
      return [{ k: 'presentacion' }, { k: 'chips', juego: 'crear' }];
  }
}

/** `ruta` permite abrirlo con el contexto de otra pantalla (la mesa del panel sobre R10). */
export function PanelAsistente({ alCerrar, ruta }: { alCerrar: () => void; ruta?: string }) {
  const actual = usePathname();
  const r = ruta ?? actual;
  const escena = useEscena();
  return (
    <ContenidoPanel alCerrar={alCerrar} ruta={r} escena={escena.estado === 'listo' ? escena.datos : null} error={escena.estado === 'error'} recargar={escena.recargar} />
  );
}

function Barra({ alCerrar }: { alCerrar: () => void }) {
  return (
    <div className="w7-panel__barra">
      <Icono nombre="asistente" tamano={20} />
      <h2 className="w7-fuerte" style={{ whiteSpace: 'nowrap', fontSize: 16, lineHeight: '24px' }}>
        Asistente de Clover
      </h2>
      <span className="w7-etiqueta-ia">Inteligencia artificial</span>
      <span style={{ marginLeft: 'auto' }} />
      <button className="cl-btn-icono" type="button" aria-label="Cerrar el asistente" onClick={alCerrar}>
        <Icono nombre="cerrar" />
      </button>
    </div>
  );
}

function ContenidoPanel({ alCerrar, ruta, escena, error, recargar }: { alCerrar: () => void; ruta: string; escena: Escena | null; error: boolean; recargar: () => void }) {
  if (!escena) {
    return (
      <PanelDerecho etiqueta="Asistente de Clover" alCerrar={alCerrar} className="w7-panel">
        <Barra alCerrar={alCerrar} />
        <div className="w7-panel__hilo" style={{ justifyContent: 'flex-start' }}>
          {error ? <ErrorCarga reintentar={recargar} /> : <Cargando filas={3} />}
        </div>
      </PanelDerecho>
    );
  }
  return <Conversacion alCerrar={alCerrar} ruta={ruta} e={escena} />;
}

function Conversacion({ alCerrar, ruta, e }: { alCerrar: () => void; ruta: string; e: Escena }) {
  const contexto = contextoDeRuta(ruta);
  const [inicial] = useState(() => inicialPanel(contexto));
  const c = useConversacion(e, inicial);
  const soltar = useSoltarArchivo(c);
  const hilo = useRef<HTMLDivElement>(null);
  const cerrarAviso = useCallback(() => c.setAviso(null), [c]);
  useEffect(() => {
    if (hilo.current) hilo.current.scrollTop = hilo.current.scrollHeight;
  }, [c.items.length]);
  const paso = pasoDeRuta(ruta);

  return (
    <>
      {/* Con un diálogo abierto, Escape cierra el diálogo y no el panel. */}
      <PanelDerecho etiqueta="Asistente de Clover" alCerrar={c.dialogo ? undefined : alCerrar} className="w7-panel">
        <Barra alCerrar={alCerrar} />
        {contexto === 'crear-rifa' ? (
          <div className="w7-franja">
            <Icono nombre="premio" tamano={20} />
            <span className="w7-pila-1" style={{ flex: 1, minWidth: 0, gap: 0 }}>
              <span className="w7-fuerte w7-corta">Creando: {e.titulo}</span>
              <span className="w7-mono-pie">
                Paso {paso} de {PASOS_CREAR.length} · {PASOS_CREAR[paso - 1]}
              </span>
            </span>
          </div>
        ) : contexto === 'video' ? (
          <div className="w7-franja">
            <Icono nombre="video" tamano={20} />
            <span className="w7-fuerte w7-corta" style={{ flex: 1 }}>
              Nuevo video: {e.titulo}
            </span>
          </div>
        ) : null}
        <div className={`w7-panel__hilo r7-hilo${soltar.soltando ? ' is-soltando' : ''}`} ref={hilo} aria-live="polite" {...soltar.props}>
          {c.items.map((it) =>
            it.k === 'propia' ? (
              <div key={it.id} style={{ alignSelf: 'flex-end', maxWidth: '100%' }}>
                <PiezaHilo item={it} e={e} c={c} compacto />
              </div>
            ) : (
              <PiezaHilo key={it.id} item={it} e={e} c={c} compacto />
            ),
          )}
          {c.error ? (
            <p className="w7-fila w7-pie w7-negro" role="alert" style={{ alignSelf: 'flex-end' }}>
              <Icono nombre="alerta" tamano={16} />
              {c.error}
            </p>
          ) : null}
          {soltar.soltando ? <p className="r7-hilo__soltar">Suelta el archivo para que el asistente lo lea</p> : null}
        </div>
        <p className="w7-pie" style={{ padding: '8px 16px 0' }}>
          El asistente es una inteligencia artificial y puede equivocarse. No cambia nada sin tu confirmación.
        </p>
        <Redactar c={c} compacto />
        <AvisoBreve aviso={c.aviso} alCerrar={cerrarAviso} />
      </PanelDerecho>
      <DialogosAsistente c={c} e={e} />
    </>
  );
}
