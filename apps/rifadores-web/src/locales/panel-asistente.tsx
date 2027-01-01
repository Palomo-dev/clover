'use client';

/**
 * Panel del Asistente de Clover que se abre desde el botón de la cabecera de cualquier pantalla: 400 px a la derecha y,
 * en celular, la pantalla completa. Trae lo que falta si se está creando una rifa, y propuestas según la pantalla.
 * Siempre dice que es una inteligencia artificial y nada cambia sin confirmación. Escape lo cierra.
 */
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BotonIcono } from '@clover/ui-web';
import { useCelular } from './kit';
import { PanelDerecho } from './dialogo';
import { AvatarIA, BarraHilo, ErrorPagina, useEstable } from './f7m/comun';
import {
  ChipsAsistente,
  ContextoAsistente,
  DialogosAsistente,
  InicioAsistente,
  MenuAsistente,
  PiezaHilo,
  Redactar,
  pasoDeRuta,
  useConversacion,
  useEscena,
  useSoltarArchivo,
  type Contexto,
  type Conversacion as Charla,
  type Escena,
  type NuevoItem,
} from './f7/asistente';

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
      return [{ k: 'propia', texto: '¿Qué me falta?', hora: '' }, { k: 'falta' }];
    case 'video':
    case 'chat':
    case 'pregunta':
      return [{ k: 'presentacion' }, { k: 'sugeridas', contexto }];
    default:
      return [];
  }
}

/** `ruta` permite abrirlo con el contexto de otra pantalla. */
export function PanelAsistente({ alCerrar, ruta }: { alCerrar: () => void; ruta?: string }) {
  const actual = usePathname();
  const escena = useEscena();
  if (escena.estado === 'listo') return <Conversacion alCerrar={alCerrar} ruta={ruta ?? actual} e={escena.datos} />;
  return (
    <PanelDerecho etiqueta="Asistente de Clover" alCerrar={alCerrar} className="rw-ia-panel">
      <Barra alCerrar={alCerrar} />
      {escena.estado === 'error' ? (
        <ErrorPagina nivel={2} titulo="No pudimos abrir el asistente" texto="Revisa tu conexión y vuelve a intentar." escritorio="Vuelve a intentar." alReintentar={escena.recargar} />
      ) : (
        <div className="rw-m-bloques" role="status">
          <span className="cl-solo-lector">Cargando el asistente…</span>
          <i className="cl-esqueleto" />
          <i className="cl-esqueleto" />
        </div>
      )}
    </PanelDerecho>
  );
}

function Barra({ alCerrar, c }: { alCerrar: () => void; c?: Charla }) {
  const celular = useCelular();
  if (celular) return <BarraHilo cierra alVolver={alCerrar} etiquetaVolver="Cerrar el asistente" nivel={2} inicio={<AvatarIA lado={44} />} titulo="Asistente de Clover" apoyo="Inteligencia artificial" acciones={c ? <MenuAsistente c={c} /> : null} />;
  return (
    <header className="rw-m-barra">
      <AvatarIA lado={44} />
      <div className="rw-m-barra__texto">
        <h2>Asistente de Clover</h2>
        <p>Inteligencia artificial</p>
      </div>
      <BotonIcono icono="cerrar" etiqueta="Cerrar el asistente" variante="relleno" onClick={alCerrar} />
    </header>
  );
}

function Conversacion({ alCerrar, ruta, e }: { alCerrar: () => void; ruta: string; e: Escena }) {
  const contexto = contextoDeRuta(ruta);
  const [inicial] = useState(() => inicialPanel(contexto));
  const juego = contexto === 'video' ? 'video' : 'crear';
  const c = useConversacion(e, inicial, { juego, ...(contexto === 'crear-rifa' ? { paso: pasoDeRuta(ruta) } : {}) });
  const salir = useEstable(() => {
    // «Crear» guarda la rifa entera desde lo que tiene en pantalla: se vuelve a leer para no pisar lo que se aplicó aquí.
    if (c.aplico && !e.ejemplo && contexto === 'crear-rifa') window.location.reload();
    else alCerrar();
  });
  const soltar = useSoltarArchivo(c);
  const hilo = useRef<HTMLDivElement>(null);
  const antes = useRef(c.items.length);
  useEffect(() => {
    // Al abrir se lee desde arriba; con cada mensaje nuevo, lo último.
    if (hilo.current && c.items.length !== antes.current) hilo.current.scrollTop = hilo.current.scrollHeight;
    antes.current = c.items.length;
  }, [c.items.length]);

  return (
    <>
      {/* Con un diálogo abierto, Escape cierra el diálogo y no el panel. */}
      <PanelDerecho etiqueta="Asistente de Clover" {...(c.dialogo ? {} : { alCerrar: salir })} className="rw-ia-panel">
        <Barra alCerrar={salir} c={c} />
        <div className={`rw-m-hilo rw-ia-hilo${soltar.soltando ? ' is-soltando' : ''}`} ref={hilo} tabIndex={0} role="region" aria-label="Mensajes con el asistente" {...soltar.props}>
          {contexto === 'crear-rifa' || contexto === 'video' ? <ContextoAsistente e={e} juego={juego} {...(contexto === 'crear-rifa' ? { paso: pasoDeRuta(ruta) } : {})} /> : null}
          {c.items.length ? (
            <div className="rw-ia-piezas" aria-live="polite">
              {c.items.map((it) => (
                <PiezaHilo key={it.id} item={it} e={e} c={c} />
              ))}
            </div>
          ) : (
            <InicioAsistente e={e} c={c} nivel={2} />
          )}
          {soltar.soltando ? <p className="rw-ia-soltar">Suelta el archivo para que el asistente lo lea</p> : null}
        </div>
        <ChipsAsistente e={e} c={c} />
        <Redactar c={c} />
        {c.avisos}
      </PanelDerecho>
      <DialogosAsistente c={c} />
    </>
  );
}
