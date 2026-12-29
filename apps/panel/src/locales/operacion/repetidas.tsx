"use client";
/** Otras cuentas con la misma identidad (A3): con quién coincide, en qué, y sus fotos lado a lado. */
import { useState, type ReactNode } from "react";
import { Detalle, SeccionDetalle } from "@clover/ui-web";
import type { CuentaRepetida, ImagenVerificacion } from "@/datos/tipos/operacion";
import { sePuedeComparar } from "@/datos/tipos/operacion";
import { fecha, numero } from "@/locales/formato";
import { BarraDecision, BotonEnlace, EnlaceTexto } from "@/locales/marco";
import { Imagen, Lupa, NOMBRE_FOTO } from "@/locales/operacion/identidad";
import { Etiq } from "@/locales/operacion/piezas";

const EN: Record<CuentaRepetida["coincide"][number], string> = { documento: "Mismo documento", cara: "Cara parecida", cuenta_bancaria: "Misma cuenta bancaria" };
const TIPO: Record<CuentaRepetida["tipo"], string> = { rifador: "Rifador", empresa: "Empresa", comprador: "Comprador" };

/** Qué significa la coincidencia y qué hacer con ella. */
export function queHacer(c: CuentaRepetida): string {
  if (c.distintas) return `${c.distintas.por ? `${c.distintas.por} las comparó` : "Alguien del equipo las comparó"} el ${fecha(c.distintas.en)}: son dos personas.`;
  if (c.coincide.includes("documento")) {
    if (c.tipo === "comprador") return "Tiene cuenta de comprador con el mismo documento. Confirma que sea la misma persona.";
    if (c.cara === "otra") return "La cédula es la misma, pero la cara no. Alguien puede estar usando la identidad de otra persona.";
    if (c.cara === "misma") return "Es la misma persona con dos cuentas.";
    return "Las dos cuentas usan la misma cédula. Falta comparar las caras.";
  }
  if (c.coincide.includes("cara")) return "La cédula es otra, pero las caras se parecen. Compara las fotos: pueden ser dos personas o la misma con otra cédula.";
  return "Las dos cuentas reciben la plata en el mismo banco y número.";
}

export function CuentasRepetidas({ cuentas, hrefComparar, hrefPerfil }: { cuentas: CuentaRepetida[]; hrefComparar: Record<string, string>; hrefPerfil: Record<string, string> }) {
  if (cuentas.length === 0) return null;
  return (
    <SeccionDetalle titulo={cuentas.length === 1 ? "Coincide con otra cuenta" : `Coincide con ${cuentas.length} cuentas`}>
      <ul className="pn-repetidas">
        {cuentas.map((c) => (
          <li key={c.id}>
            <div className="pn-repetidas__cabeza">
              <div>
                <b>{c.nombre}</b>
                <p className="pn-tenue">
                  {[c.id, TIPO[c.tipo], c.documento && `Cédula ${c.documento}`, c.ciudad, `desde el ${fecha(c.creada)}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              {sePuedeComparar(c.imagenes) && hrefComparar[c.id] && (
                <BotonEnlace compacto icono="ojo" href={hrefComparar[c.id] as string}>
                  Comparar
                </BotonEnlace>
              )}
            </div>
            <p className="pn-repetidas__marcas">
              {c.coincide.map((x) => (
                <Etiq key={x} texto={EN[x]} tono={c.distintas ? "base" : "alerta"} />
              ))}
              {c.cara === "otra" && c.coincide.includes("documento") && <Etiq texto="Otra cara" tono="alerta" />}
              <Etiq texto={c.estado} tono="base" />
              {c.rifas > 0 && <Etiq texto={c.rifas === 1 ? "1 rifa" : `${numero(c.rifas)} rifas`} tono="base" />}
              {c.bloqueada && <Etiq texto="Bloqueada" tono="activa" icono="candado" />}
              {c.sancionada && <Etiq texto="Con sanción" tono="activa" />}
            </p>
            <p>{queHacer(c)}</p>
            {hrefPerfil[c.id] && <EnlaceTexto href={hrefPerfil[c.id] as string}>Ver su perfil</EnlaceTexto>}
          </li>
        ))}
      </ul>
    </SeccionDetalle>
  );
}

const LADOS = [
  ["selfie", "Selfie"],
  ["cedula_frente", "Cédula"],
] as const;

/** Dos cuentas, la misma foto de cada una. Abajo, las tres salidas del caso. */
export function VisorDosCuentas({ nombre, imagenes, otra, volver, children }: { nombre: string; imagenes: ImagenVerificacion[]; otra: CuentaRepetida; volver: string; children?: ReactNode }) {
  const [lado, setLado] = useState<(typeof LADOS)[number][0]>("selfie");
  const [grises, setGrises] = useState(false);
  const de = (xs: ImagenVerificacion[]): ImagenVerificacion => xs.find((x) => x.codigo === lado) ?? { codigo: lado, disponible: false, falta: "sin_foto" };
  return (
    <Detalle
      inicio={
        <BotonEnlace compacto icono="atras" href={volver}>
          Volver al detalle
        </BotonEnlace>
      }
      titulo={`${nombre} y ${otra.nombre}`}
      acciones={<BarraDecision responsable="Mira ojos, distancia entre cejas y forma de la oreja: no cambian con la barba ni el peso.">{children}</BarraDecision>}
    >
      <SeccionDetalle>
        <div className="pn-comparar__opciones">
          <div className="cl-segmentado pn-segmentado" role="radiogroup" aria-label="Qué foto comparar">
            {LADOS.map(([c, t]) => (
              <button key={c} type="button" role="radio" aria-checked={lado === c} onClick={() => setLado(c)}>
                {t}
              </button>
            ))}
          </div>
          <button type="button" className={`cl-btn cl-btn--compacto${grises ? "" : " cl-btn--secundario"}`} aria-pressed={grises} onClick={() => setGrises((v) => !v)}>
            Ver en grises
          </button>
        </div>
        <div className="pn-comparar">
          {[
            { quien: nombre, foto: de(imagenes), pie: "Esta verificación" },
            { quien: otra.nombre, foto: de(otra.imagenes), pie: otra.id },
          ].map((x) => (
            <Lupa key={`${x.pie}-${lado}`} nombre={`${NOMBRE_FOTO[lado]} de ${x.quien}`} pie={`${x.quien} · ${x.pie}`} oscuro={lado === "selfie" && x.foto.disponible} grises={grises}>
              <Imagen imagen={x.foto} />
            </Lupa>
          ))}
        </div>
      </SeccionDetalle>
      <SeccionDetalle>
        <p>{queHacer(otra)}</p>
      </SeccionDetalle>
    </Detalle>
  );
}
