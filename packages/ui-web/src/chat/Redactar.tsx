"use client";
import type { FormEvent, HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import { BotonIcono } from "../base/BotonIcono";

export interface RedactarProps extends Omit<HTMLAttributes<HTMLFormElement>, "onSubmit"> {
  valor: string;
  alCambiar: (valor: string) => void;
  /** Envía el mensaje (Enter o el botón). */
  alEnviar: (valor: string) => void;
  /** Muestra el botón de adjuntar. */
  alAdjuntar?: () => void;
  /** Por defecto «Escribe un mensaje». */
  marcador?: string;
  deshabilitado?: boolean;
}

/** Barra para escribir un mensaje (cl-redactar): adjuntar, caja de texto y enviar. */
export function Redactar({
  valor,
  alCambiar,
  alEnviar,
  alAdjuntar,
  marcador = "Escribe un mensaje",
  deshabilitado,
  className,
  ...resto
}: RedactarProps) {
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const texto = valor.trim();
    if (texto) alEnviar(texto);
  };
  return (
    <form className={cx("cl-redactar", className)} onSubmit={enviar} {...resto}>
      {alAdjuntar && <BotonIcono icono="adjuntar" etiqueta="Adjuntar" onClick={alAdjuntar} deshabilitado={deshabilitado} />}
      <label className="cl-entrada">
        <span className="cl-solo-lector">Mensaje</span>
        <input
          value={valor}
          placeholder={marcador}
          disabled={deshabilitado}
          onChange={(e) => alCambiar(e.target.value)}
          enterKeyHint="send"
        />
      </label>
      <BotonIcono icono="enviar" etiqueta="Enviar" variante="tinta" type="submit" deshabilitado={deshabilitado || !valor.trim()} />
    </form>
  );
}
