'use client';

/** R22 · Mensajes: la lista y, al lado, qué hacer mientras no hay una conversación abierta. */
import Link from 'next/link';
import { Boton } from '@clover/ui-web';
import { EstadoCentrado } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { EstadoErrorMensajes, EstadoSinMensajes, EstadoSinResultados, ListaMensajes, useLista, type Lista } from './bandeja';
import { Trio, plural } from './comun';
import { TarjetaNotificaciones, useNotificaciones } from './notificaciones';

export function PantallaMensajes() {
  const variante = useVariante();
  const n = useNotificaciones(variante === 'notificaciones' ? 'previa' : variante === 'notificaciones-negado' ? 'negado' : undefined);
  const l = useLista({ variante });
  return (
    <Marco activo="mensajes" sinContenido>
      <Trio
        panel="lista"
        etiquetaLista="Tus conversaciones"
        lista={<ListaMensajes l={l} centro aviso={n.paso === 'oculto' ? null : <TarjetaNotificaciones {...n} />} />}
        etiquetaCentro="Conversación"
        centro={<Centro l={l} />}
      />
    </Marco>
  );
}

function Centro({ l }: { l: Lista }) {
  if (l.estado === 'cargando')
    return (
      <div className="rw-m-bloques" aria-hidden="true">
        <span className="cl-esqueleto" />
        <span className="cl-esqueleto" />
        <span className="cl-esqueleto" />
      </div>
    );
  if (l.estado === 'error') return <EstadoErrorMensajes alReintentar={l.recargar} />;
  if (l.vacia) return <EstadoSinMensajes rifa={l.d?.enVenta ?? null} />;
  if (l.q && !l.visibles.length) return <EstadoSinResultados l={l} />;
  const preguntas = l.d?.pendientes ?? 0;
  const sinLeer = l.sinLeer ? `${plural(l.sinLeer, 'mensaje', 'mensajes')} sin leer` : '';
  const porResponder = preguntas ? `${plural(preguntas, 'pregunta', 'preguntas')} por responder` : '';
  return (
    <EstadoCentrado
      nivel={2}
      icono="mensajes"
      titulo="Elige una conversación"
      texto={sinLeer || porResponder ? `Tienes ${[sinLeer, porResponder].filter(Boolean).join(' y ')}.` : 'Estás al día. No tienes mensajes sin leer.'}
      {...(preguntas
        ? {
            acciones: (
              <Boton href="/preguntas" comoEnlace={Link}>
                Responder las preguntas
              </Boton>
            ),
          }
        : {})}
    />
  );
}
