"use client";
/** A9 · «¿A quién le pasas este caso?»: una tarjeta por persona, con lo que ya tiene en su cola. */
import { useState } from "react";
import { Avatar } from "@clover/ui-web";
import type { EstadoAccion } from "@/acciones/comun";
import type { ClavePersona } from "@/datos/tipos/comun";
import { DialogoDinero } from "../DialogoDinero";

export interface PersonaElegible {
  clave: ClavePersona;
  nombre: string;
  rol: string;
  /** Casos abiertos que ya tiene. */
  enCola: number;
}

export function DialogoReasignar({
  id,
  que,
  hoy,
  personas,
  abierto,
  hrefCerrar,
  accion,
}: {
  id: string;
  /** «este caso», «esta alerta». */
  que: string;
  /** Quién lo tiene hoy, si no eres tú: «Hoy lo tiene Camila Ríos.» */
  hoy?: string;
  personas: PersonaElegible[];
  abierto: boolean;
  hrefCerrar: string;
  accion: (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;
}) {
  const [clave, setClave] = useState(personas[0]?.clave);
  const elegida = personas.find((p) => p.clave === clave);
  return (
    <DialogoDinero
      titulo={`¿A quién le pasas ${que}?`}
      texto={`${hoy ? `${hoy} ` : ""}La persona que elijas queda como responsable y lo ve en su cola.`}
      abierto={abierto}
      hrefCerrar={hrefCerrar}
      accion={accion}
      ocultos={{ id }}
      textoBoton={elegida ? `Pasar a ${elegida.nombre.split(" ")[0]}` : "Pasar"}
    >
      <fieldset className="pn-personas">
        <legend className="cl-oculto">Responsable</legend>
        {personas.map((p) => (
          <label key={p.clave}>
            <input type="radio" name="a" value={p.clave} checked={p.clave === clave} onChange={() => setClave(p.clave)} />
            <Avatar nombre={p.nombre} decorativo />
            <span>
              <b>{p.nombre}</b>
              <small>{p.rol}</small>
            </span>
            <small>{p.enCola === 0 ? "Nada en su cola" : `${p.enCola} en su cola`}</small>
          </label>
        ))}
      </fieldset>
    </DialogoDinero>
  );
}
