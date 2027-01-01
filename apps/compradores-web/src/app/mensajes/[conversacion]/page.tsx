'use client';

/**
 * C25 Conversación, C26 Grupo y C28 Canal de la rifa (`/mensajes/[conversacion]`).
 * `/mensajes/nueva?rifador=<id>` o `?comprador=<id>` abre una conversación nueva (C25, «Escribirle»).
 */
import Link from 'next/link';
import { useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import type { Conversacion } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Icono } from '@/locales';
import { Canal } from '@/locales/f3/canal';
import { ChatGrupo } from '@/locales/f3/grupo';
import { ChatUnoAUno, ErrorHilo, EsqueletoHilo } from '@/locales/f3/uno-a-uno';

export default function PaginaConversacion() {
  const { conversacion } = useParams<{ conversacion: string }>();
  const id = decodeURIComponent(conversacion);
  const params = useSearchParams();
  // Al nacer el chat cambia la dirección y ya no dice con quién era: se recuerda, para no volver a cargarlo.
  const [con, setCon] = useState({ rifador: params.get('rifador'), comprador: params.get('comprador') });
  const pedido = { rifador: params.get('rifador'), comprador: params.get('comprador') };
  if ((pedido.rifador || pedido.comprador) && (pedido.rifador !== con.rifador || pedido.comprador !== con.comprador)) setCon(pedido);
  const { rifador: rifadorNuevo, comprador: compradorNuevo } = con;
  const nueva = id === 'nueva';

  const c = useConsulta<Conversacion>(
    async (r) => {
      if (!nueva) return r.conversacion(id);
      if (rifadorNuevo) {
        const rifador = await r.rifador(rifadorNuevo);
        const activas = await r.rifasDeRifador(rifadorNuevo).catch(() => ({ activas: [] }));
        return {
          id: `nueva-${rifador.id}`,
          tipo: 'rifador',
          nombre: rifador.nombre,
          verificado: rifador.verificado,
          vistaPrevia: '',
          fecha: new Date().toISOString(),
          noLeidos: 0,
          contraparteId: rifador.id,
          rifaId: activas.activas[0]?.id,
        };
      }
      const perfil = await r.perfilComprador(compradorNuevo ?? '');
      return {
        id: `nueva-${perfil.id}`,
        tipo: 'comprador',
        nombre: perfil.alias,
        vistaPrevia: '',
        fecha: new Date().toISOString(),
        noLeidos: 0,
        contraparteId: perfil.id,
        // El primer mensaje a quien no la sigue llega como solicitud.
        ...(perfil.meSigue ? {} : { solicitud: 'enviada' as const }),
      };
    },
    [id, rifadorNuevo, compradorNuevo],
  );

  if (c.estado !== 'listo') {
    return (
      <section className="cw-m-chat" aria-label="Conversación">
        <div className="cw-m-cabeza cs-chat-cabeza">
          <Link className="cl-btn-icono cl-btn-icono--relleno cs-circulo cw-solo-celular" href="/mensajes" aria-label="Volver a Mensajes">
            <Icono nombre="atras" />
          </Link>
        </div>
        {c.estado === 'error' ? <ErrorHilo titulo="No cargó la conversación" alReintentar={c.recargar} /> : <EsqueletoHilo />}
      </section>
    );
  }
  const conv = c.datos;
  if (conv.tipo === 'grupo') return <ChatGrupo key={conv.id} conv={conv} />;
  if (conv.tipo === 'canal') return <Canal key={conv.id} conv={conv} />;
  return <ChatUnoAUno key={conv.id} conv={conv} />;
}
