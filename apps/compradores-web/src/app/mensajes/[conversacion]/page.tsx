'use client';

/**
 * C25 Conversación, C26 Grupo y C28 Canal de la rifa (`/mensajes/[conversacion]`).
 * `/mensajes/nueva?rifador=<id>` o `?comprador=<id>` abre una conversación nueva (C25, «Escribirle»).
 */
import { useParams, useSearchParams } from 'next/navigation';
import type { Conversacion } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { ErrorCarga } from '@/locales';
import { Canal } from '@/locales/f3/canal';
import { ChatGrupo } from '@/locales/f3/grupo';
import { ChatUnoAUno, EsqueletoHilo } from '@/locales/f3/uno-a-uno';

export default function PaginaConversacion() {
  const { conversacion } = useParams<{ conversacion: string }>();
  const id = decodeURIComponent(conversacion);
  const params = useSearchParams();
  const rifadorNuevo = params.get('rifador');
  const compradorNuevo = params.get('comprador');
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
      };
    },
    [id, rifadorNuevo, compradorNuevo],
  );

  if (c.estado === 'cargando') {
    return (
      <section className="cw-conversacion" aria-label="Conversación">
        <div className="cw-conversacion__cabeza" />
        <EsqueletoHilo />
      </section>
    );
  }
  if (c.estado === 'error') {
    return (
      <section className="cw-conversacion" aria-label="Conversación">
        <div className="cw-vacio-centro">
          <ErrorCarga titulo="No pudimos cargar la conversación." alReintentar={c.recargar} />
        </div>
      </section>
    );
  }
  const conv = c.datos;
  if (conv.tipo === 'grupo') return <ChatGrupo key={conv.id} conv={conv} />;
  if (conv.tipo === 'canal') return <Canal key={conv.id} conv={conv} />;
  return <ChatUnoAUno key={conv.id} conv={conv} nueva={nueva} />;
}
