import type { HTMLAttributes } from "react";
import { TextoApp } from "../idiomas/Idioma";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { InsigniaVerificado } from "../base/InsigniaVerificado";

/**
 * Lo que una rifa puede decir de sí misma:
 * «verificada» — Clover revisó al rifador y el premio, y todavía no hay autorización de operador;
 * «cinco» — tiene las cinco garantías, con su número de autorización.
 */
export type NivelGarantias = "verificada" | "cinco";

export const TEXTO_NIVEL: Record<NivelGarantias, string> = { verificada: "Verificada por Clover", cinco: "5 garantías" };
/** Va siempre que una rifa «verificada» muestra sus garantías o se paga. */
export const FRASE_SIN_AUTORIZACION = "Esta rifa no tiene todavía autorización de operador.";

export interface SelloGarantiasProps extends HTMLAttributes<HTMLSpanElement> {
  /** Por defecto «verificada», la que menos promete: «cinco» se pide de forma explícita. */
  nivel?: NivelGarantias;
  /** Número de la autorización, solo con las cinco: «5 garantías · Res. 1234 de 2026». */
  resolucion?: string;
}

/** Sello compacto (cl-sello), cápsula Menta con texto Pino, para tarjeta, video y boleto. */
export function SelloGarantias({ nivel = "verificada", resolucion, className, ...resto }: SelloGarantiasProps) {
  const cinco = nivel === "cinco";
  return (
    <span className={cx("cl-sello", `cl-sello--${nivel}`, className)} {...resto}>
      {cinco ? <Icono nombre="autorizacion" tamano={16} /> : <InsigniaVerificado tamano={16} tono="pino" decorativo />}
      <TextoApp>{TEXTO_NIVEL[nivel]}</TextoApp>
      {cinco && resolucion && (
        <>
          {" · "}
          <span className="cl-sello__dato">{resolucion}</span>
        </>
      )}
    </span>
  );
}
