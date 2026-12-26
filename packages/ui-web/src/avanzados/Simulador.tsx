"use client";

import { useId, useRef, useState, type HTMLAttributes, type KeyboardEvent } from "react";
import { Icono } from "../base/Icono";
import { cx } from "../utilidades/cx";
import { formatoNumero, formatoPesos, formatoPorcentaje } from "./formato";

export interface CostoSimulador {
  etiqueta: string;
  /** Monto fijo, o una función de los ingresos del escenario (derechos del 14 %, comisión…). */
  valor: number | ((ingresos: number) => number);
  /** Base o regla en segunda línea: «14 % de lo vendido». */
  detalle?: string;
}

export interface CambioSimulador {
  precio: number;
  boletos: number;
}

export interface SimuladorProps extends Omit<HTMLAttributes<HTMLElement>, "onChange"> {
  /** Precio de un boleto, en pesos. */
  precio: number;
  /** Cantidad de boletos emitidos. */
  boletos: number;
  costos: CostoSimulador[];
  /** Con `alCambiar`, el precio y la cantidad se editan aquí mismo; sin él, solo se muestran. */
  alCambiar?: (cambio: CambioSimulador) => void;
  /** Cómo escribir dinero. Por defecto «$ 80.000». */
  formato?: (valor: number) => string;
  /** Escenarios de venta en %, por ejemplo `[100, 60]`. Por defecto solo `[100]`. */
  escenarios?: number[];
  /** Valor del premio. Si se da, se compara con el mínimo legal del total emitido. */
  premio?: number;
  /** Fracción mínima del total emitido que debe valer el premio: 0,3 es 30 %. Se cambia en el panel; sin él, no se revisa. */
  minimoPremio?: number;
  /** Título del bloque. Por defecto «Simulador». */
  titulo?: string;
}

const textoEscenario = (p: number) => (p >= 100 ? "Si vende todo" : `Si vende el ${p} %`);
const soloDigitos = (t: string) => Number(t.replace(/\D/g, "").slice(0, 12) || "0");

/**
 * Simulador de una rifa: ingresos (precio × boletos), costos y utilidad, en vivo.
 * La utilidad negativa se avisa en negro con ícono y palabra, nunca en rojo.
 */
export function Simulador({
  precio,
  boletos,
  costos,
  alCambiar,
  formato = formatoPesos,
  escenarios = [100],
  premio,
  minimoPremio = 0,
  titulo = "Simulador",
  className,
  ...resto
}: SimuladorProps) {
  const id = useId();
  const [indice, setIndice] = useState(0);
  const botones = useRef<(HTMLButtonElement | null)[]>([]);
  const porcentaje = escenarios[Math.min(indice, escenarios.length - 1)] ?? 100;

  const vendidos = Math.round((boletos * porcentaje) / 100);
  const ingresos = precio * vendidos;
  const emision = precio * boletos;
  const filas = costos.map((c) => ({ ...c, monto: typeof c.valor === "function" ? c.valor(ingresos) : c.valor }));
  const totalCostos = filas.reduce((s, c) => s + c.monto, 0);
  const utilidad = ingresos - totalCostos;
  const negativa = utilidad < 0;
  const proporcionPremio = premio !== undefined && emision > 0 ? premio / emision : null;
  const incumple = proporcionPremio !== null && proporcionPremio < minimoPremio;

  const teclado = (e: KeyboardEvent<HTMLDivElement>) => {
    const paso = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!paso) return;
    e.preventDefault();
    const siguiente = (indice + paso + escenarios.length) % escenarios.length;
    setIndice(siguiente);
    botones.current[siguiente]?.focus();
  };

  return (
    <section aria-labelledby={`${id}-titulo`} className={cx("cl-simulador", className)} {...resto}>
      <h3 id={`${id}-titulo`} className="cl-h3">
        {titulo}
      </h3>

      {alCambiar && (
        <div className="cl-simulador__entradas">
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor={`${id}-precio`}>
              Precio del boleto
            </label>
            <span className="cl-entrada cl-entrada--mono">
              <span className="cl-entrada__prefijo" aria-hidden="true">
                $
              </span>
              <input
                id={`${id}-precio`}
                inputMode="numeric"
                autoComplete="off"
                value={formatoNumero(precio)}
                onChange={(e) => alCambiar({ precio: soloDigitos(e.target.value), boletos })}
              />
            </span>
          </div>
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor={`${id}-boletos`}>
              Cantidad de boletos
            </label>
            <span className="cl-entrada cl-entrada--mono">
              <input
                id={`${id}-boletos`}
                inputMode="numeric"
                autoComplete="off"
                value={formatoNumero(boletos)}
                onChange={(e) => alCambiar({ precio, boletos: soloDigitos(e.target.value) })}
              />
            </span>
          </div>
        </div>
      )}

      {escenarios.length > 1 && (
        <div role="radiogroup" aria-label="Escenario de venta" className="cl-segmentado" onKeyDown={teclado}>
          {escenarios.map((p, i) => (
            <button
              key={p}
              ref={(el) => {
                botones.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={i === indice}
              tabIndex={i === indice ? 0 : -1}
              onClick={() => setIndice(i)}
            >
              {textoEscenario(p)}
            </button>
          ))}
        </div>
      )}

      <dl className="cl-resumen cl-simulador__resumen">
        <div className="cl-resumen__fila">
          <dt>
            Ingresos
            <span className="cl-simulador__base cl-mono">
              {formatoNumero(vendidos)} × {formato(precio)}
            </span>
          </dt>
          <dd>{formato(ingresos)}</dd>
        </div>
        {filas.map((c) => (
          <div key={c.etiqueta} className="cl-resumen__fila">
            <dt>
              {c.etiqueta}
              {c.detalle && <span className="cl-simulador__base">{c.detalle}</span>}
            </dt>
            <dd>
              <span aria-hidden="true">−</span>
              <span className="cl-solo-lector">menos </span>
              {formato(c.monto)}
            </dd>
          </div>
        ))}
        <div className={cx("cl-resumen__fila cl-resumen__total", negativa && "is-negativa")}>
          <dt>{negativa ? "Pérdida" : "Utilidad"}</dt>
          <dd>
            <output aria-live="polite" htmlFor={alCambiar ? `${id}-precio ${id}-boletos` : undefined}>
              {formato(utilidad)}
            </output>
          </dd>
        </div>
        {proporcionPremio !== null && (
          <div className="cl-resumen__fila">
            <dt>Premio / total emitido</dt>
            <dd>{formatoPorcentaje(proporcionPremio, Number.isInteger(proporcionPremio * 100) ? 0 : 1)}</dd>
          </div>
        )}
      </dl>

      <div aria-live="polite" className="cl-simulador__avisos">
        {negativa && (
          <div className="cl-aviso cl-aviso--tinta">
            <Icono nombre="alerta" />
            <p>
              <b>
                Con estos números pierdes <span className="cl-dato">{formato(Math.abs(utilidad))}</span>.
              </b>{" "}
              Sube el precio, vende más boletos o baja los costos.
            </p>
          </div>
        )}
        {incumple && premio !== undefined && (
          <div className="cl-aviso cl-aviso--alerta">
            <Icono nombre="alerta" />
            <p>
              <b>El premio debe valer al menos el {formatoPorcentaje(minimoPremio)} del total emitido.</b> Con{" "}
              <span className="cl-dato">{formato(emision)}</span> emitidos, el mínimo es{" "}
              <span className="cl-dato">{formato(Math.ceil(emision * minimoPremio))}</span>.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
