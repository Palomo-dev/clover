"use client";

import { useId, type HTMLAttributes } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Boton } from "../base/Boton";
import { Icono } from "../base/Icono";
import { LineaResponsable } from "../estados/LineaResponsable";
import { cx } from "../utilidades/cx";

export type ClaveMedio = "pse" | "nequi" | "tarjeta" | "daviplata";

export interface MedioPago {
  clave: ClaveMedio;
  /** Nombre visible: «PSE», «Tarjeta débito o crédito», «Nequi», «Daviplata». */
  etiqueta: string;
}

export interface PasarelaProps extends Omit<HTMLAttributes<HTMLElement>, "onChange"> {
  /** Qué se paga: «Boleto 0427 · Moto Yamaha MT-03 2027». */
  concepto: string;
  /** Total ya formateado: «$ 80.000». */
  total: string;
  medios: MedioPago[];
  /** Medio elegido. Sin medio, el botón de pagar está deshabilitado. */
  medio?: ClaveMedio;
  alElegirMedio: (clave: ClaveMedio) => void;
  /** Lleva a la pasarela del proveedor. Clover nunca pide aquí los datos de la tarjeta. */
  alPagar: () => void;
  /** Mientras se abre la pasarela. */
  cargando?: boolean;
  /** Quien procesa el pago: «Wompi», «PayU»… */
  proveedor: string;
}

const ICONO_MEDIO: Record<ClaveMedio, NombreIcono> = { pse: "banco", nequi: "celular", daviplata: "celular", tarjeta: "tarjeta" };

/**
 * Resumen y medio de pago dentro del chat (C31). No tiene campos de tarjeta: el botón lleva a la pasarela
 * del proveedor. Lleva «Pago procesado por …» y la línea de juego responsable.
 */
export function Pasarela({
  concepto,
  total,
  medios,
  medio,
  alElegirMedio,
  alPagar,
  cargando = false,
  proveedor,
  className,
  ...resto
}: PasarelaProps) {
  const id = useId();
  const elegido = medios.find((m) => m.clave === medio);

  return (
    <section aria-labelledby={`${id}-titulo`} aria-busy={cargando || undefined} className={cx("cl-pasarela", className)} {...resto}>
      <div className="cl-pasarela__franja">
        <Icono nombre="candado" tamano={20} />
        <p id={`${id}-titulo`} className="cl-pasarela__proveedor">
          Pago procesado por {proveedor}
        </p>
      </div>

      <dl className="cl-resumen cl-pasarela__resumen">
        <div className="cl-pasarela__concepto">
          <dt className="cl-solo-lector">Concepto</dt>
          <dd>{concepto}</dd>
        </div>
        <div className="cl-resumen__fila cl-resumen__total">
          <dt>Total</dt>
          <dd>{total}</dd>
        </div>
      </dl>

      <fieldset className="cl-pasarela__medios">
        <legend className="cl-campo__etiqueta">Medio de pago</legend>
        {medios.map((m) => (
          <label key={m.clave} className={cx("cl-casilla cl-pasarela__medio", m.clave === medio && "is-elegido")}>
            <input
              type="radio"
              name={`${id}-medio`}
              value={m.clave}
              checked={m.clave === medio}
              disabled={cargando}
              onChange={() => alElegirMedio(m.clave)}
            />
            <Icono nombre={ICONO_MEDIO[m.clave]} tamano={20} />
            <span className="cl-casilla__texto">{m.etiqueta}</span>
          </label>
        ))}
      </fieldset>

      <p id={`${id}-nota`} className="cl-pie cl-texto-2 cl-pasarela__nota">
        {elegido ? "" : "Elige un medio de pago. "}Te llevamos a la página segura de {proveedor} para pagar. Clover no ve ni
        guarda los datos de tu tarjeta ni de tu cuenta.
      </p>

      <Boton
        variante="compra"
        bloque
        deshabilitado={!elegido || cargando}
        dato={cargando ? undefined : total}
        aria-describedby={`${id}-nota`}
        onClick={alPagar}
      >
        {cargando ? `Abriendo ${proveedor}…` : "Ir a pagar"}
      </Boton>

      <LineaResponsable />
    </section>
  );
}
