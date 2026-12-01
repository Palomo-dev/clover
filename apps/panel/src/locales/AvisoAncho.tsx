"use client";
/**
 * Aviso de una sola vez cuando la ventana mide menos de 1280 px. Se recuerda en el
 * navegador (localStorage) para no repetirlo. El panel sigue usable: menú en franja de
 * íconos y el contenido se desplaza en horizontal dentro de su zona.
 */
import { useEffect, useState } from "react";
import { ANCHO_RECOMENDADO, CLAVE_AVISO_ANCHO } from "./constantes";
import { Icono } from "./Icono";

export function AvisoAncho() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    try {
      if (window.innerWidth < ANCHO_RECOMENDADO && !window.localStorage.getItem(CLAVE_AVISO_ANCHO)) {
        window.localStorage.setItem(CLAVE_AVISO_ANCHO, "visto");
        // Se muestra después de montar para no pintar distinto que el servidor.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setVisible(true);
      }
    } catch {
      // Sin localStorage (modo privado estricto): no se avisa.
    }
  }, []);
  if (!visible) return null;
  return (
    <div className="px-aviso-ancho" role="status">
      <Icono nombre="info" />
      <span>El panel está pensado para pantallas de 1280 px o más.</span>
      <button type="button" className="cl-btn-icono" aria-label="Cerrar el aviso" onClick={() => setVisible(false)}>
        <Icono nombre="cerrar" />
      </button>
    </div>
  );
}
