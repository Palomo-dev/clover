"use client";
/** Dónde dejó vender la autoridad: todo el país, unos departamentos o unos municipios. Va dentro de un `DialogoServidor`. */
import { useId, useState, useTransition } from "react";
import type { AlcanceTerritorio, LugarElegible } from "@/datos/tipos/servidor";
import { municipiosDe } from "@/acciones/servidor";
import { Icono } from "@/locales/Icono";

const ALCANCES: { valor: AlcanceTerritorio; texto: string }[] = [
  { valor: "nacional", texto: "Todo el país" },
  { valor: "departamental", texto: "Uno o varios departamentos" },
  { valor: "municipal", texto: "Uno o varios municipios" },
];

export function CamposTerritorio({ alcance: inicial, lugares: iniciales, departamentos }: { alcance: AlcanceTerritorio; lugares: LugarElegible[]; departamentos: LugarElegible[] }) {
  const id = useId();
  const [alcance, setAlcance] = useState(inicial);
  const [lugares, setLugares] = useState(iniciales);
  const [municipios, setMunicipios] = useState<LugarElegible[] | null>(null);
  const [buscando, buscar] = useTransition();
  const elegir = (l: LugarElegible | undefined) => l && setLugares((xs) => (xs.some((x) => x.codigo === l.codigo) ? xs : [...xs, l]));
  const alDepartamento = (codigo: string) => {
    if (!codigo) return;
    if (alcance === "departamental") return elegir(departamentos.find((d) => d.codigo === codigo));
    setMunicipios(null);
    buscar(async () => setMunicipios(await municipiosDe(codigo)));
  };
  return (
    <>
      <fieldset className="pn-lista-casillas">
        <legend className="cl-campo__etiqueta">Dónde se puede vender</legend>
        {ALCANCES.map((a) => (
          <label key={a.valor} className="cl-casilla">
            <input
              type="radio"
              name="alcance"
              value={a.valor}
              checked={alcance === a.valor}
              onChange={() => {
                setAlcance(a.valor);
                setLugares(a.valor === inicial ? iniciales : []);
                setMunicipios(null);
              }}
            />
            <span className="cl-casilla__texto">{a.texto}</span>
          </label>
        ))}
      </fieldset>
      {alcance !== "nacional" && (
        <>
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor={`${id}-d`}>
              {alcance === "departamental" ? "Agregar un departamento" : "Departamento del municipio"}
            </label>
            <span className="cl-entrada">
              <select key={alcance} id={`${id}-d`} defaultValue="" onChange={(e) => alDepartamento(e.target.value)}>
                <option value="">Elige una opción</option>
                {departamentos.map((d) => (
                  <option key={d.codigo} value={d.codigo}>
                    {d.nombre}
                  </option>
                ))}
              </select>
              <Icono nombre="abajo" tam={16} />
            </span>
          </div>
          {alcance === "municipal" && (municipios || buscando) && (
            <div className="cl-campo">
              <label className="cl-campo__etiqueta" htmlFor={`${id}-m`}>
                Agregar un municipio
              </label>
              <span className="cl-entrada">
                <select id={`${id}-m`} value="" disabled={buscando || !municipios?.length} onChange={(e) => elegir(municipios?.find((m) => m.codigo === e.target.value))}>
                  <option value="">{buscando ? "Buscando…" : municipios?.length ? "Elige una opción" : "No pudimos traer los municipios"}</option>
                  {municipios?.map((m) => (
                    <option key={m.codigo} value={m.codigo}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
                <Icono nombre="abajo" tam={16} />
              </span>
            </div>
          )}
          <div role="group" aria-label="Lugares elegidos" className="pn-grupo-botones">
            {lugares.length === 0 && <span className="pn-tenue">Todavía no agregas ninguno.</span>}
            {lugares.map((l) => (
              <button key={l.codigo} type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => setLugares((xs) => xs.filter((x) => x.codigo !== l.codigo))}>
                <input type="hidden" name="lugar" value={l.codigo} />
                {l.nombre}
                <Icono nombre="cerrar" tam={16} />
                <span className="cl-solo-lector">Quitar</span>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
