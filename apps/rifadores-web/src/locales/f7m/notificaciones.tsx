'use client';

/**
 * Permiso de avisos en Mensajes (R22): la tarjeta para pedirlo y, si el navegador lo niega, la línea que lo dice.
 * `Notification.requestPermission()` solo se llama tras un clic; el diálogo lo pone el navegador.
 */
import { useCallback, useState } from 'react';
import { Boton, BotonIcono, Icono } from '@clover/ui-web';
import { Dialogo } from '@/locales/kit';

type Paso = 'oculto' | 'previa' | 'negado';

const CLAVE = 'r7m-notificaciones-ahora-no';

function permisoActual(): NotificationPermission | 'sin-soporte' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'sin-soporte';
  return Notification.permission;
}

/** `forzar`: «previa» o «negado». Sin forzar no se muestra: así está el tablero principal de Mensajes. */
export function useNotificaciones(forzar?: 'previa' | 'negado') {
  const [paso, setPaso] = useState<Paso>(forzar ?? 'oculto');
  const pedir = async () => {
    if (permisoActual() === 'sin-soporte') {
      setPaso('negado');
      return;
    }
    const r = await Notification.requestPermission();
    setPaso(r === 'granted' ? 'oculto' : r === 'denied' ? 'negado' : 'previa');
  };
  const ahoraNo = () => {
    setPaso('oculto');
    try {
      window.localStorage.setItem(CLAVE, '1');
    } catch {
      /* sin almacenamiento: vuelve a salir la próxima vez */
    }
  };
  return { paso, pedir, ahoraNo };
}

export function TarjetaNotificaciones({ paso, pedir, ahoraNo }: { paso: Paso; pedir: () => void; ahoraNo: () => void }) {
  const [ayuda, setAyuda] = useState(false);
  const cerrar = useCallback(() => setAyuda(false), []);
  if (paso === 'oculto') return null;
  if (paso === 'previa') {
    return (
      <section className="rw-m-permiso" aria-label="Avisos">
        <Icono nombre="notificaciones" tamano={24} />
        <p>Entérate cuando te escriban</p>
        <Boton compacto onClick={pedir} aria-label="Activar los avisos">
          Activar
        </Boton>
        <BotonIcono icono="cerrar" tamanoIcono={20} etiqueta="Ahora no" onClick={ahoraNo} />
      </section>
    );
  }
  return (
    <>
      <div className="rw-m-linea" role="status">
        <Icono nombre="sin-notificaciones" tamano={24} />
        <p>Tienes los avisos apagados en este navegador.</p>
        <button type="button" onClick={() => setAyuda(true)}>
          Encender
        </button>
        <span className="rw-solo-celular">
          <BotonIcono icono="cerrar" tamanoIcono={20} etiqueta="Cerrar el aviso" onClick={ahoraNo} />
        </span>
      </div>
      <Dialogo abierto={ayuda} alCerrar={cerrar} titulo="Enciende los avisos" ancho={440} pie={<Boton onClick={cerrar}>Entendido</Boton>}>
        <p>Tu navegador los tiene bloqueados y solo tú puedes cambiarlo. Toca el ícono que está junto a la dirección de Clover, busca Notificaciones y elige Permitir.</p>
      </Dialogo>
    </>
  );
}
