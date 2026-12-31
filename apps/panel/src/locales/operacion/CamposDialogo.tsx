"use client";
/** Campos que una pantalla pone dentro de `DialogoAccion`: su error sale junto a cada uno y se quita al corregirlo. */
import type { ReactNode } from "react";
import { useErrorDe } from "@/locales/errores";

function Falta({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p className="cl-campo__error" id={id} role="alert">
      {children}
    </p>
  );
}

/** La explicación que queda en la bitácora: mínimo 20 letras. */
export function CampoNota({ id, etiqueta }: { id: string; etiqueta: string }) {
  const error = useErrorDe("nota");
  return (
    <div className={`cl-campo${error ? " is-error" : ""}`}>
      <label className="cl-campo__etiqueta" htmlFor={id}>
        {etiqueta} <span className="pn-rotulo-nota">(mínimo 20 caracteres)</span>
      </label>
      <span className="cl-entrada">
        <textarea id={id} name="nota" rows={3} required minLength={20} maxLength={500} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} />
      </span>
      {error && <Falta id={`${id}-error`}>{error}</Falta>}
    </div>
  );
}

export function CasillaDialogo({ nombre, children }: { nombre: string; children: ReactNode }) {
  const error = useErrorDe(nombre);
  const idError = `casilla-${nombre}-error`;
  return (
    <div className={`cl-campo${error ? " is-error" : ""}`}>
      <label className="cl-casilla">
        <input type="checkbox" name={nombre} required aria-invalid={error ? true : undefined} aria-describedby={error ? idError : undefined} />
        <span className="cl-casilla__texto">{children}</span>
      </label>
      {error && <Falta id={idError}>{error}</Falta>}
    </div>
  );
}
