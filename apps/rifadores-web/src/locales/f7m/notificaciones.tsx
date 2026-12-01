'use client';

/**
 * Permiso de notificaciones en Mensajes (R22): tarjeta previa N1 dentro de la bandeja y,
 * si el navegador lo niega, la línea N3. `Notification.requestPermission()` solo se llama
 * tras un clic. El diálogo del navegador de la mesa es un dibujo (lo pinta el navegador real).
 */
import { useState } from 'react';
import { Icono } from '@/locales/icono';

type Paso = 'oculto' | 'previa' | 'negado';

const CLAVE = 'r7m-notificaciones-ahora-no';

function permisoActual(): NotificationPermission | 'sin-soporte' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'sin-soporte';
  return Notification.permission;
}

/**
 * `forzar`: «previa» (mesa R22 · Notificaciones, con el diálogo del navegador dibujado) o «negado».
 * Sin forzar no se muestra: la mesa principal de R22 se dibuja sin la tarjeta (decisión, ver informe).
 */
export function useNotificaciones(forzar?: 'previa' | 'negado') {
  const [paso, setPaso] = useState<Paso>(forzar ?? 'oculto');
  const [dibujo, setDibujo] = useState(forzar === 'previa');
  const pedir = async () => {
    setDibujo(false);
    if (permisoActual() === 'sin-soporte') {
      setPaso('negado');
      return;
    }
    const r = await Notification.requestPermission();
    setPaso(r === 'granted' ? 'oculto' : r === 'denied' ? 'negado' : 'previa');
  };
  const ahoraNo = () => {
    setDibujo(false);
    setPaso('oculto');
    try {
      window.localStorage.setItem(CLAVE, '1');
    } catch {
      /* sin almacenamiento: vuelve a salir la próxima vez */
    }
  };
  return { paso, dibujo, pedir, ahoraNo, negar: () => (setDibujo(false), setPaso('negado')) };
}

export function TarjetaNotificaciones({ paso, pedir, ahoraNo }: { paso: Paso; pedir: () => void; ahoraNo: () => void }) {
  if (paso === 'oculto') return null;
  if (paso === 'negado') {
    return (
      <p className="r7m-n3" role="status">
        <Icono nombre="notificaciones" tamano={20} />
        <span>Las notificaciones están desactivadas. Revisa Mensajes con frecuencia o actívalas desde el candado de la barra de direcciones.</span>
        <button className="cl-btn-icono" type="button" aria-label="Cerrar el aviso de notificaciones" onClick={ahoraNo}>
          <Icono nombre="cerrar" tamano={20} />
        </button>
      </p>
    );
  }
  return (
    <section className="w7-n1" aria-label="Notificaciones">
      <div className="w7-n1__cabeza">
        <span className="cl-icono-caja">
          <Icono nombre="notificaciones" tamano={20} />
        </span>
        <div className="w7-pila-1">
          <h2 className="cl-h3">Entérate cuando te escriban</h2>
          <p className="w7-pie">Te avisamos de mensajes de compradores, preguntas nuevas y de la revisión de tus rifas y videos. Nada de publicidad.</p>
        </div>
      </div>
      <div className="w7-fila">
        <button className="cl-btn w7-btn-chico" type="button" onClick={pedir}>
          Activar notificaciones
        </button>
        <button className="cl-btn cl-btn--texto w7-btn-chico" type="button" onClick={ahoraNo}>
          Ahora no
        </button>
      </div>
    </section>
  );
}

/** Dibujo del diálogo del navegador (marcador «clover.co»), arriba a la izquierda. */
export function DialogoNavegador({ alPermitir, alBloquear }: { alPermitir: () => void; alBloquear: () => void }) {
  return (
    <div className="w-permiso w7-permiso-nav" role="dialog" aria-label="Permiso del navegador">
      <p>
        <span className="w7-fuerte">clover.co</span> quiere mostrar notificaciones
      </p>
      <div className="w-permiso__botones">
        <button className="cl-btn cl-btn--secundario" type="button" onClick={alBloquear}>
          Bloquear
        </button>
        <button className="cl-btn cl-btn--secundario" type="button" onClick={alPermitir}>
          Permitir
        </button>
      </div>
    </div>
  );
}
