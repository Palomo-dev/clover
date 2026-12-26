"use client";
import { useRef, type ClipboardEvent, type CSSProperties, type HTMLAttributes, type KeyboardEvent } from "react";
import { cx } from "../utilidades/cx";
import { useCampo } from "./contextoCampo";

export interface CodigoVerificacionProps extends Omit<HTMLAttributes<HTMLDivElement>, "onChange"> {
  /** Cifras del código. Por defecto 6. */
  longitud?: number;
  /** Código escrito hasta ahora: «481». */
  valor: string;
  alCambiar: (valor: string) => void;
  /** Se llama cuando están todas las cifras. */
  alCompletar?: (valor: string) => void;
  error?: boolean;
  deshabilitado?: boolean;
}

/**
 * Código de verificación de seis cifras (cl-codigo). Va dentro de <Campo como="grupo">.
 * Escribir salta a la siguiente casilla; Retroceso vuelve; pegar llena todo; flechas para moverse.
 */
export function CodigoVerificacion({
  longitud = 6,
  valor,
  alCambiar,
  alCompletar,
  error,
  deshabilitado,
  className,
  style,
  ...resto
}: CodigoVerificacionProps) {
  const campo = useCampo();
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const cifras = Array.from({ length: longitud }, (_, i) => valor[i] ?? "");
  const invalido = error || campo?.invalido;

  const fijar = (nuevo: string, foco?: number) => {
    const limpio = nuevo.replace(/\D/g, "").slice(0, longitud);
    alCambiar(limpio);
    if (limpio.length === longitud) alCompletar?.(limpio);
    if (foco !== undefined) refs.current[Math.max(0, Math.min(longitud - 1, foco))]?.focus();
  };

  const escribir = (i: number, texto: string) => {
    const digitos = texto.replace(/\D/g, "");
    if (!digitos) return;
    // Después de un código que no sirvió, escribir desde la primera casilla empieza de nuevo: si las cifras viejas
    // siguieran ahí, cada tecla completaría otro código equivocado y gastaría los intentos.
    if (i === 0 && invalido && valor.length === longitud) return fijar(digitos, digitos.length);
    // No deja huecos: si se escribe más allá de la primera casilla vacía, la cifra va a esa casilla.
    const pos = Math.min(i, valor.length);
    fijar(valor.slice(0, pos) + digitos + valor.slice(pos + digitos.length), pos + digitos.length);
  };

  const alTeclear = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (cifras[i]) fijar(valor.slice(0, i) + valor.slice(i + 1), i);
      else if (i > 0) fijar(valor.slice(0, i - 1) + valor.slice(i), i - 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      refs.current[i - 1]?.focus();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      refs.current[i + 1]?.focus();
    } else if (cifras[i] && e.key === cifras[i] && !e.ctrlKey && !e.metaKey) {
      // Volver a escribir la misma cifra no cambia el campo y no habría aviso: se avanza aquí.
      e.preventDefault();
      escribir(i, e.key);
    }
  };

  const alPegar = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const digitos = e.clipboardData.getData("text").replace(/\D/g, "");
    if (digitos) fijar(digitos, digitos.length);
  };

  const estilo: CSSProperties | undefined =
    longitud === 6 ? style : { ...style, gridTemplateColumns: `repeat(${longitud},1fr)` };

  return (
    <div className={cx("cl-codigo", className)} style={estilo} {...resto}>
      {cifras.map((c, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          id={i === 0 ? campo?.idControl : undefined}
          value={c}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          {...(i === 0 ? {} : { maxLength: 1 })}
          aria-label={`Cifra ${i + 1} de ${longitud}`}
          aria-invalid={invalido || undefined}
          aria-describedby={campo?.describedBy}
          disabled={deshabilitado ?? campo?.deshabilitado}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            // El autocompletado del teléfono pone el código entero en la primera casilla.
            const t = e.target.value.replace(/\D/g, "");
            escribir(i, i === 0 && t.length > 2 ? t : t.slice(-1));
          }}
          onKeyDown={(e) => alTeclear(i, e)}
          onPaste={alPegar}
        />
      ))}
    </div>
  );
}
