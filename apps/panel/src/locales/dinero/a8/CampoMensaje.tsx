"use client";
/** A8 · el mensaje al rifador, con la cuenta de lo escrito. */
import { useState } from "react";
import { Rotulo } from "@/locales/CampoMotivo";

const MAXIMO = 500;

export function CampoMensaje() {
  const [n, setN] = useState(0);
  return (
    <div className="cl-campo">
      <label className="cl-campo__etiqueta" htmlFor="a8-mensaje-rifador">
        <Rotulo texto="Mensaje (obligatorio)" />
      </label>
      <span className="cl-entrada">
        <textarea id="a8-mensaje-rifador" name="mensaje" rows={4} required maxLength={MAXIMO} aria-describedby="a8-mensaje-cuenta" onChange={(e) => setN(e.target.value.length)} />
      </span>
      <p className="cl-campo__ayuda pn-cuenta-letras" id="a8-mensaje-cuenta">
        {n} / {MAXIMO}
      </p>
    </div>
  );
}
