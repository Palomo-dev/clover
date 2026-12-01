"use client";
/** Aviso de éxito abajo a la derecha (COMUN §7). Lo deja una acción con `avisar()`. */
import { useEffect, useState } from "react";
import { Icono } from "./Icono";

import { COOKIE_AVISO } from "./constantes";

export function Aviso({ texto }: { texto: string | null }) {
  const [visible, setVisible] = useState<string | null>(texto);
  useEffect(() => {
    if (!texto) return;
    document.cookie = `${COOKIE_AVISO}=; Max-Age=0; path=/`;
    const t = window.setTimeout(() => setVisible(null), 6000);
    return () => window.clearTimeout(t);
  }, [texto]);
  return (
    <div role="status" aria-live="polite" className="px-aviso-lugar">
      {visible && (
        <div className="cl-toast">
          <Icono nombre="check-circulo" />
          <span>{visible}</span>
        </div>
      )}
    </div>
  );
}
