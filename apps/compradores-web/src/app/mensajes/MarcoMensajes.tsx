'use client';

/**
 * Marco de Mensajes (C24 a C31): tres tarjetas a lo alto de la ventana (bandeja, conversación y lateral).
 * La bandeja vive aquí para que no se vuelva a cargar al cambiar de conversación.
 * En celular se ve una a la vez (`data-panel`) y la conversación tapa la cabecera y la barra de pestañas.
 */
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Conversacion } from '@clover/datos-compradores';
import { cadaTanto } from '@clover/tokens/red';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Marco } from '@/locales';
import { Avisos } from '@/locales/f3/comunes';
import { Bandeja } from '@/locales/f3/bandeja';
import { DialogoNuevo } from '@/locales/f3/centro';
import { Contexto, usePanelContexto, type Filtro } from '@/locales/f3/chat';
import { DialogoReportar } from '@/locales/f3/reportar';
import { InvitaAIngresar, useSesionDePagina } from '@/locales/f3/celular';

export default function MarcoMensajes({ children }: { children: ReactNode }) {
  const ruta = usePathname();
  const params = useSearchParams();
  const { comprador, celular, invitar } = useSesionDePagina(`${ruta}${params.toString() ? `?${params.toString()}` : ''}`);
  const segmento = ruta.split('/')[2];
  const nuevoGrupo = segmento === 'nuevo-grupo';
  const abierta = segmento && !nuevoGrupo ? decodeURIComponent(segmento) : undefined;
  const vacio = params.get('demo') === 'vacio';

  const [vuelta, setVuelta] = useState(0);
  const c = useConsulta((repo) => (comprador ? repo.conversaciones() : Promise.resolve([] as Conversacion[])), [comprador?.id, vuelta]);
  // Las solicitudes van aparte: si no cargan, la bandeja sigue igual.
  const s = useConsulta((repo) => (comprador ? repo.solicitudesMensajes().catch(() => []) : Promise.resolve([] as Conversacion[])), [comprador?.id, vuelta]);
  const [solicitudes, setSolicitudes] = useState<Conversacion[]>([]);
  if (s.estado === 'listo' && s.datos !== solicitudes) setSolicitudes(s.datos);
  // Mientras se vuelve a leer, la bandeja muestra lo último que cargó (sin esqueleto).
  const [ultimo, setUltimo] = useState<Conversacion[] | null>(null);
  if (c.estado === 'listo' && c.datos !== ultimo) setUltimo(c.datos);
  const lista = useMemo(() => c.datos ?? ultimo ?? [], [c.datos, ultimo]);
  const estado = !comprador ? 'cargando' : c.estado !== 'listo' && ultimo ? 'listo' : c.estado;

  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [nuevo, setNuevo] = useState(false);
  const abrirNuevo = useCallback(() => setNuevo(true), []);

  const panel = usePanelContexto();
  // Al abrir otra conversación: la bandeja descuenta sus no leídos y el lateral en diálogo se cierra.
  const [previa, setPrevia] = useState(abierta);
  if (previa !== abierta) {
    setPrevia(abierta);
    if (abierta) setVuelta((v) => v + 1);
    panel.setHoja(false);
  }
  const refrescarBandeja = useCallback(() => setVuelta((v) => v + 1), []);
  // Lo que llega a otras conversaciones, o un grupo en el que acaba de entrar, sale sin recargar la página.
  const conApi = useRepositorio().modo === 'api' && Boolean(comprador);
  useEffect(() => (conApi ? cadaTanto(refrescarBandeja, 15_000) : undefined), [conApi, refrescarBandeja]);
  const valor = useMemo(
    () => ({
      panel: panel.panel,
      hoja: panel.hoja,
      mostrarPanel: panel.mostrarPanel,
      cerrarPanel: panel.cerrarPanel,
      refrescarBandeja,
      conversaciones: lista,
      estado,
      filtro,
      busqueda,
      abrirNuevo,
    }),
    [panel.panel, panel.hoja, panel.mostrarPanel, panel.cerrarPanel, refrescarBandeja, lista, estado, filtro, busqueda, abrirNuevo],
  );

  const verSolicitudes = celular && !abierta && !nuevoGrupo && params.get('ver') === 'solicitudes';
  if (invitar) {
    return (
      <Marco activa="mensajes">
        <div className="cs-area">
          <div className="cw-contenedor">
            <InvitaAIngresar texto={verSolicitudes ? 'Ingresa para ver quién quiere escribirte.' : 'Ingresa para ver tus mensajes.'} volver={`${ruta}${params.toString() ? `?${params.toString()}` : ''}`} />
          </div>
        </div>
      </Marco>
    );
  }

  return (
    <Contexto.Provider value={valor}>
      <Marco activa="mensajes" {...(verSolicitudes ? { sinPestanas: true } : {})}>
        <div className="cw-m" data-panel={abierta || (celular && nuevoGrupo) ? 'conversacion' : 'bandeja'}>
          <Bandeja
            estado={estado}
            conversaciones={vacio ? [] : lista}
            solicitudes={vacio ? [] : solicitudes}
            elegida={abierta}
            filtro={filtro}
            alFiltrar={setFiltro}
            busqueda={busqueda}
            alBuscar={setBusqueda}
            alReintentar={c.recargar}
          />
          {children}
        </div>
        <DialogoNuevo abierto={nuevo} alCerrar={() => setNuevo(false)} />
        <DialogoReportar conversacionId={abierta} />
        <Avisos />
      </Marco>
    </Contexto.Provider>
  );
}
