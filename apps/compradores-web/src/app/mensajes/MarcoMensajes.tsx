'use client';

/**
 * Marco de Mensajes (C24 a C31): bandeja 360 · conversación · contexto 360.
 * La bandeja vive aquí para que no se vuelva a cargar al cambiar de conversación.
 * En celular se ve un panel a la vez (`data-panel`).
 */
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import type { Conversacion } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Marco } from '@/locales';
import { Avisos } from '@/locales/f3/comunes';
import { Bandeja } from '@/locales/f3/bandeja';
import { Contexto, usePanelContexto } from '@/locales/f3/chat';
import { DialogoReportar } from '@/locales/f3/reportar';
import { useExigirSesion } from '@/locales/f3/sesion';

export default function MarcoMensajes({ children }: { children: ReactNode }) {
  const { comprador } = useExigirSesion();
  const ruta = usePathname();
  const params = useSearchParams();
  const segmento = ruta.split('/')[2];
  const nuevoGrupo = segmento === 'nuevo-grupo';
  const abierta = segmento && !nuevoGrupo ? decodeURIComponent(segmento) : undefined;

  const [vuelta, setVuelta] = useState(0);
  const c = useConsulta((repo) => (comprador ? repo.conversaciones() : Promise.resolve([] as Conversacion[])), [comprador?.id, vuelta]);
  // Mientras se vuelve a leer, la bandeja muestra lo último que cargó (sin esqueleto).
  const [ultimo, setUltimo] = useState<Conversacion[] | null>(null);
  if (c.estado === 'listo' && c.datos !== ultimo) setUltimo(c.datos);
  const lista = useMemo(() => c.datos ?? ultimo ?? [], [c.datos, ultimo]);
  const estado = c.estado === 'cargando' && ultimo ? 'listo' : c.estado;

  const panel = usePanelContexto();
  // Al abrir otra conversación: la bandeja descuenta sus no leídos y la hoja lateral se cierra.
  const [previa, setPrevia] = useState(abierta);
  if (previa !== abierta) {
    setPrevia(abierta);
    if (abierta) setVuelta((v) => v + 1);
    panel.setHoja(false);
  }
  const refrescarBandeja = useCallback(() => setVuelta((v) => v + 1), []);
  const valor = useMemo(
    () => ({
      panel: panel.panel,
      hoja: panel.hoja,
      mostrarPanel: panel.mostrarPanel,
      cerrarPanel: panel.cerrarPanel,
      refrescarBandeja,
      conversaciones: lista,
    }),
    [panel.panel, panel.hoja, panel.mostrarPanel, panel.cerrarPanel, refrescarBandeja, lista],
  );

  const sinContexto = !abierta || !panel.panel;
  const nombre = abierta === 'asistente' ? 'Asistente de Clover' : lista.find((x) => x.id === abierta)?.nombre;

  return (
    <Contexto.Provider value={valor}>
      <Marco activa="mensajes" sinPestanas={Boolean(abierta)} celular={abierta ? { titulo: nombre ?? 'Mensajes', atras: '/mensajes' } : undefined}>
        <div
          className={`cw-mensajes cw-f3-mensajes${sinContexto ? ' cw-mensajes--sin-contexto' : ''}`}
          data-panel={abierta ? 'conversacion' : 'bandeja'}
        >
          <Bandeja
            estado={comprador ? estado : 'cargando'}
            conversaciones={lista}
            elegida={abierta}
            alReintentar={c.recargar}
            vacio={params.get('demo') === 'vacio'}
          />
          {children}
        </div>
        <DialogoReportar conversacionId={abierta} />
        <Avisos />
      </Marco>
    </Contexto.Provider>
  );
}
