"use client";
/** Aviso de éxito abajo, al centro. Lo deja una acción con `avisar()`: «<marca>~<texto>». */
import { useEffect, useState } from "react";
import { Icono } from "./Icono";

import { COOKIE_AVISO } from "./constantes";

export function Aviso({ texto }: { texto: string | null }) {
  const [ultimo, setUltimo] = useState(texto);
  const [visible, setVisible] = useState(texto);
  // La acción vuelve a pintar el marco sin montarlo de nuevo: cada aviso nuevo llega como otro `texto`.
  if (texto !== ultimo) {
    setUltimo(texto);
    if (texto) setVisible(texto);
  }
  useEffect(() => {
    if (!visible) return;
    document.cookie = `${COOKIE_AVISO}=; Max-Age=0; path=/`;
    const t = window.setTimeout(() => setVisible(null), 6000);
    return () => window.clearTimeout(t);
  }, [visible]);
  return (
    <div role="status" aria-live="polite" className="pn-aviso-lugar">
      {visible && (
        <div className="cl-toast" key={visible}>
          <Icono nombre="check" />
          <span>{visible.replace(/^[a-z0-9]+~/, "")}</span>
        </div>
      )}
    </div>
  );
}
