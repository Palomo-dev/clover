/** Lo que comparten la lista y la sala: el cuadro con la foto del premio debajo del video y sus etiquetas. */
import type { ReactNode } from "react";
import { Ilustracion } from "@clover/ui-web";
import type { FilaEnVivo } from "@/datos/tipos/servidor";
import { numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { categoriaDe, FotoPortada } from "@/locales/MiniPremio";
import { alAire } from "./textos";

export function Cuadro({ f, ancho, children }: { f: FilaEnVivo; ancho: 320 | 800; children?: ReactNode }) {
  const c = categoriaDe(f.premio);
  return (
    <div className="pn-vivo__cuadro">
      <span className="pn-vivo__premio" aria-hidden="true">
        {c ? <Ilustracion categoria={c} sobreTrebol /> : <Icono nombre="premio" tam={48} />}
        <FotoPortada rifa={f.rifa} ancho={ancho} />
      </span>
      {children}
      {alAire(f) && (
        <div className="pn-vivo__marcas">
          <span className="pn-vivo__chip is-vivo">{f.estado === "reconectando" ? "Reconectando" : "En vivo"}</span>
          <span className="pn-vivo__chip">
            <Icono nombre="ojo" tam={16} />
            {numero(f.conectados)}
            <span className="cl-solo-lector"> {f.conectados === 1 ? "persona viendo" : "personas viendo"}</span>
          </span>
        </div>
      )}
    </div>
  );
}
