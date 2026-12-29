/** «Pasar a otra persona» (A3–A5): diálogo con la lista de quienes pueden decidir en esa cola. */
import type { ClavePersona, OpcionMotivo } from "@/datos/tipos/comun";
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
  motivos,
}: {
  abierto: boolean;
  hrefCerrar: string;
  pantalla: "A3" | "A4" | "A5";
  id: string;
  que: string;
  personas: (ClavePersona | { clave: ClavePersona; nombre: string })[];
  actual?: ClavePersona;
  /** Con el servidor, pasar un caso pide el motivo. */
  motivos?: OpcionMotivo[];
}) {
  return (
    <DialogoAccion
      titulo={`¿A quién le pasas ${que}?`}
      detalle="La persona que elijas queda como responsable y lo ve en su cola. Queda en la bitácora."
      abierto={abierto}
      hrefCerrar={hrefCerrar}
      accion={pasarAOtraPersona}
      ocultos={{ id, pantalla }}
      textoBoton="Pasar"
      {...(motivos ? { motivo: { opciones: motivos, etiquetaDetalle: "Explícalo (opcional)", detalleOpcional: true, filas: 2 } } : {})}
    >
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
              .map((c) => (typeof c === "string" ? { clave: c, nombre: NOMBRE_PERSONA[c] } : c))
              .filter((c) => c.clave !== actual)
              .map((c) => (
                <option key={c.clave} value={c.clave}>
                  {c.nombre}
                </option>
              ))}
          </select>
          <Icono nombre="abajo" tam={16} />
        </span>
      </div>
    </DialogoAccion>
  );
}
