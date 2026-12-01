/** «Pasar a otra persona» (A3–A5): diálogo con la lista de quienes pueden decidir en esa cola. */
import type { ClavePersona } from "@/datos/tipos/comun";
import { pasarAOtraPersona } from "@/acciones/operacion";
import { Icono } from "@/locales/Icono";
import { DialogoAccion } from "./DialogoAccion";
import { NOMBRE_PERSONA } from "./piezas";

export function DialogoPasar({
  abierto,
  hrefCerrar,
  pantalla,
  id,
  que,
  personas,
  actual,
}: {
  abierto: boolean;
  hrefCerrar: string;
  pantalla: "A3" | "A4" | "A5";
  id: string;
  que: string;
  personas: ClavePersona[];
  actual?: ClavePersona;
}) {
  return (
    <DialogoAccion
      titulo={`¿A quién le pasas ${que}?`}
      abierto={abierto}
      hrefCerrar={hrefCerrar}
      accion={pasarAOtraPersona}
      ocultos={{ id, pantalla }}
      textoBoton="Pasar"
    >
      <p className="cl-cuerpo cl-texto-2">La persona que elijas queda como responsable y lo ve en su cola. Queda en la bitácora.</p>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="pasar-a">
          Responsable
        </label>
        <span className="cl-entrada">
          <select id="pasar-a" name="a" required defaultValue="">
            <option value="" disabled>
              Elige una persona
            </option>
            {personas
              .filter((c) => c !== actual)
              .map((c) => (
                <option key={c} value={c}>
                  {NOMBRE_PERSONA[c]}
                </option>
              ))}
          </select>
          <Icono nombre="abajo" />
        </span>
      </div>
    </DialogoAccion>
  );
}
