"use client";
/**
 * Vista previa vertical del video (A13): marcador sobrio 9:16 (no es un video real),
 * capa de Descubrir encendible, barra de tiempo con las marcas de hallazgo y
 * controles. Reproducir mueve la posición entre las marcas para revisar cada una.
 */
import { useState } from "react";
import { Verificado } from "@clover/ui-web";
import { Icono } from "../Icono";
import { mmss } from "./textos";


export function VistaPrevia({
  id, duracion, marcas, rifador, verificado, rifa, datos, autorizacion, aviso,
}: {
  id: string; duracion: number; marcas: number[]; rifador: string; verificado: boolean; rifa: string; datos: string;
  autorizacion?: string; aviso?: string;
}) {
  const [capa, setCapa] = useState(true);
  const [sonido, setSonido] = useState(false);
  const [posicion, setPosicion] = useState(marcas[0] ?? 0);
  const pct = (s: number) => `${Math.min(100, (s / Math.max(1, duracion)) * 100)}%`;
  const siguiente = () => {
    const prox = marcas.find((m) => m > posicion);
    setPosicion(prox ?? 0);
  };
  const descripcionMarcas = marcas.length ? `; hallazgos en ${marcas.map(mmss).join(" y ")}` : "";
  return (
    <div>
      {aviso && (
        <div className="px-g3-aviso-gris px-mod-aviso-video" role="note">
          <Icono nombre="info" />
          <p>{aviso}</p>
        </div>
      )}
      <div className="cl-video px-g3-vista" role="img" aria-label={`Vista previa del video ${id}${capa ? " con la capa de la app" : ""}`}>
        <div className="cl-video__medio">
          <div className="px-g3-vista__marca">
            <Icono nombre="reproducir" tam={48} />
            Vista previa del video
          </div>
        </div>
        {capa && (
          <>
            <div className="px-g3-vista__arriba">
              {rifador}
              {verificado && <Verificado soloIcono etiqueta="Rifador verificado" />}
            </div>
            <div className="px-g3-vista__info">
              <p className="cl-h3">{rifa}</p>
              <p className="px-g3-vista__datos">{datos}</p>
              {autorizacion && (
                <p className="px-g3-vista__aut">
                  <small>Autorización</small>
                  <b>{autorizacion}</b>
                </p>
              )}
            </div>
          </>
        )}
      </div>
      <div className="px-g3-controles">
        <div className="px-g3-tiempo" role="img" aria-label={`Avance ${mmss(posicion)} de ${mmss(duracion)}${descripcionMarcas}`} style={{ "--valor": pct(posicion) } as React.CSSProperties}>
          <span></span>
          {marcas.map((m) => (
            <i key={m} style={{ "--en": pct(m) } as React.CSSProperties}></i>
          ))}
        </div>
        <div className="px-g3-reproductor">
          <button type="button" className="cl-btn-icono" aria-label="Reproducir (ir al siguiente hallazgo)" onClick={siguiente}>
            <Icono nombre="reproducir" />
          </button>
          <span className="cl-dato">
            {mmss(posicion)} / {mmss(duracion)}
          </span>
          <button type="button" className="cl-btn-icono" aria-label={sonido ? "Con sonido" : "Sin sonido"} aria-pressed={sonido} onClick={() => setSonido(!sonido)}>
            <Icono nombre={sonido ? "volumen" : "silencio"} />
          </button>
        </div>
        <label className="px-g3-interruptor" htmlFor={`capa-${id}`}>
          Capa de la app
          <input id={`capa-${id}`} className="cl-interruptor" type="checkbox" checked={capa} onChange={(e) => setCapa(e.target.checked)} />
        </label>
      </div>
    </div>
  );
}
