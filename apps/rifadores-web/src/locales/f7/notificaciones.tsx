'use client';

/**
 * Perfil → Notificaciones: qué avisos recibir. Tableros: Notificaciones y NotificacionesNo. `?estado=`: sin-permiso, pedir.
 * Valen para la cuenta, no solo para este navegador. Si el servidor no guarda un cambio, el interruptor vuelve atrás.
 */
import { useCallback, useState, useSyncExternalStore } from 'react';
import type { PreferenciasAvisos } from '@clover/datos-rifadores';
import { Boton, Icono, Interruptor } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { AvisoFlotante, Cargando, Dialogo, Encabezado, EsqueletoLista, EstadoErrorCarga, Migas, useUltimos } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';

const AVISOS: { id: keyof PreferenciasAvisos; titulo: string; detalle: string; icono: NombreIcono }[] = [
  { id: 'mensajes', titulo: 'Mensajes', detalle: 'Compradores, canales y grupos', icono: 'mensajes' },
  { id: 'preguntas', titulo: 'Preguntas', detalle: 'En la ficha de tus rifas', icono: 'preguntar' },
  { id: 'revisiones', titulo: 'Revisiones', detalle: 'Tus rifas, videos y documentos', icono: 'ojo' },
  { id: 'resumenVentas', titulo: 'Resumen de ventas', detalle: 'Cada día a las 20:00', icono: 'finanzas' },
  { id: 'sorteoEntrega', titulo: 'Sorteo y entrega', detalle: 'Fechas, ganador y entrega', icono: 'premio' },
];

/** El permiso del navegador. Se vuelve a mirar al regresar a la pestaña, por si lo cambiaron en los ajustes. */
function usePermisoAvisos(): NotificationPermission {
  const oir = useCallback((avisar: () => void) => {
    window.addEventListener('focus', avisar);
    window.addEventListener('clover-permiso', avisar);
    return () => {
      window.removeEventListener('focus', avisar);
      window.removeEventListener('clover-permiso', avisar);
    };
  }, []);
  return useSyncExternalStore(
    oir,
    () => (typeof Notification === 'undefined' ? 'denied' : Notification.permission),
    () => 'granted',
  );
}

export function PantallaNotificaciones() {
  const variante = useVariante();
  const real = usePermisoAvisos();
  const permiso = variante === 'sin-permiso' ? 'denied' : variante === 'pedir' ? 'default' : variante === 'con-permiso' ? 'granted' : real;
  const negado = permiso === 'denied';
  const repo = useRepositorio();
  const carga = useDatos((r) => r.obtenerPreferenciasAvisos(), []);
  const { datos: leidas } = useUltimos(carga);
  /** Lo que se acaba de tocar, encima de lo leído. */
  const [cambios, setCambios] = useState<Partial<PreferenciasAvisos>>({});
  const [como, setComo] = useState(false);
  const [aviso, setAviso] = useState('');
  const cerrar = useCallback(() => setComo(false), []);
  const activos = leidas ? { ...leidas, ...cambios } : null;

  const cambiar = async (id: keyof PreferenciasAvisos, titulo: string, v: boolean) => {
    setCambios((c) => ({ ...c, [id]: v }));
    try {
      await repo.guardarPreferenciasAvisos({ [id]: v });
      setAviso(v ? `Activamos «${titulo}».` : `Desactivamos «${titulo}».`);
    } catch {
      setCambios((c) => ({ ...c, [id]: !v }));
      setAviso(`No pudimos guardar «${titulo}». Inténtalo de nuevo.`);
    }
  };

  return (
    <Marco
      activo="perfil"
      celular={{ titulo: 'Notificaciones', atras: '/perfil' }}
      capas={
        <>
          <Dialogo abierto={como} alCerrar={cerrar} titulo="Cómo activar los avisos" ancho={520} pie={<Boton onClick={cerrar}>Entendido</Boton>}>
            <ol className="rw-pasos-numero">
              <li>Toca el ícono que está a la izquierda de la dirección de esta página.</li>
              <li>Busca «Notificaciones» y elige «Permitir».</li>
              <li>Vuelve aquí. Las opciones se activan solas.</li>
            </ol>
          </Dialogo>
          {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null}
        </>
      }
    >
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Perfil', href: '/perfil' }, { texto: 'Notificaciones' }]} />
      </div>
      <Encabezado titulo="Notificaciones" apoyo={negado ? 'Los avisos de seguridad y de pagos siempre llegan por correo.' : 'Los avisos de seguridad y de pagos siempre llegan.'} soloEscritorio />
      <p className="rw-nota rw-solo-celular">{negado ? 'Los avisos de seguridad y de pagos siempre llegan por correo.' : 'Los avisos de seguridad y de pagos siempre llegan.'}</p>
      <div className="rw-avisos">
        {negado ? (
          <div className="rw-apagada">
            <h2>Tu navegador tiene apagados los avisos</h2>
            <p>Actívalos en los permisos del navegador para usar estas opciones.</p>
            <Boton bloque onClick={() => setComo(true)}>
              Cómo activarlos
            </Boton>
          </div>
        ) : permiso === 'default' ? (
          <div className="rw-apagada">
            <h2>Entérate a tiempo</h2>
            <p>Te avisamos de mensajes, preguntas y revisiones. Nada de publicidad.</p>
            <Boton bloque onClick={() => void Notification.requestPermission().then(() => window.dispatchEvent(new Event('clover-permiso')))}>
              Activar notificaciones
            </Boton>
          </div>
        ) : null}
        {!activos ? (
          carga.estado === 'error' ? (
            <EstadoErrorCarga nivel={2} titulo="No pudimos cargar tus preferencias" alReintentar={carga.recargar} />
          ) : (
            <Cargando etiqueta="Cargando tus preferencias">
              <EsqueletoLista filas={5} />
            </Cargando>
          )
        ) : (
          <div className={`rw-filas${negado ? ' is-apagadas' : ''}`}>
            {AVISOS.map((a) => (
              <div key={a.id} className="rw-renglon">
                <span className="cl-icono-caja">
                  <Icono nombre={a.icono} tamano={20} />
                </span>
                <span className="rw-renglon__texto">
                  <b>{a.titulo}</b>
                  <small>{a.detalle}</small>
                </span>
                <Interruptor etiqueta={`${a.titulo}: ${a.detalle}`} activo={activos[a.id] && !negado} deshabilitado={negado} alCambiar={(v) => void cambiar(a.id, a.titulo, v)} />
              </div>
            ))}
          </div>
        )}
        {negado ? <p className="rw-nota rw-aire-12">Se activan cuando permitas las notificaciones.</p> : null}
      </div>
    </Marco>
  );
}
