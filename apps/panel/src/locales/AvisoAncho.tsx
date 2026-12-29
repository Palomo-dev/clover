"use client";
/**
 * Aviso sobre la pantalla cuando la ventana mide menos de 1280 px. Al cerrarlo se recuerda en el
 * navegador (localStorage) y no vuelve. El panel sigue usable: menú en franja de íconos.
 */
import { useEffect, useState } from "react";
import { ANCHO_RECOMENDADO, CLAVE_AVISO_ANCHO } from "./constantes";
import { Icono } from "./Icono";

export function AvisoAncho() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    try {
      if (window.innerWidth < ANCHO_RECOMENDADO && !window.localStorage.getItem(CLAVE_AVISO_ANCHO)) {
        // Se muestra después de montar para no pintar distinto que el servidor.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setVisible(true);
      }
    } catch {
      // Sin localStorage (modo privado estricto): no se avisa.
    }
  }, []);
  if (!visible) return null;
  const cerrar = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(CLAVE_AVISO_ANCHO, "visto");
    } catch {
      // Sin localStorage vuelve a salir en la próxima pantalla.
    }
  };
  return (
    <div className="pn-aviso-ancho" role="status">
      <Icono nombre="menu" />
      <span>El panel está pensado para pantallas de 1280 px o más. Aquí contrajimos el menú para darte espacio.</span>
      <button type="button" aria-label="Cerrar el aviso" onClick={cerrar}>
        <Icono nombre="cerrar" tam={16} />
      </button>
    </div>
  );
}
