'use client';

/**
 * Compositor del chat (Barra de escritura, base §5.5): caja de varias líneas (hasta 5),
 * Intro envía y Mayús + Intro salta de línea. Encima, la línea del texto sugerido por el
 * asistente o el aviso previo cuando el mensaje lleva un teléfono o un enlace de pago.
 */
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { ocultarContactos, type AvisoOcultado } from '@clover/datos-rifadores';
import { Icono } from '@/locales/icono';

export const AVISO_PREVIO: Record<AvisoOcultado, string> = {
  telefono: 'Tu mensaje tiene un número de teléfono. Si lo envías, lo ocultamos. En Clover los datos de contacto no se comparten por chat.',
  'enlace-pago': 'Tu mensaje tiene un enlace de pago. Si lo envías, lo ocultamos. Los boletos solo se pagan dentro de Clover.',
};

const ALTO_MIN = 72;
const ALTO_MAX = 144; // cinco líneas de 24 + 24 de relleno

export interface PropsCompositor {
  valor: string;
  alCambiar: (v: string) => void;
  alEnviar: () => void;
  /** El texto vino de un chip del asistente: muestra su línea y «Quitar». */
  sugerido?: boolean;
  alQuitarSugerido?: () => void;
  enviando?: boolean;
}

export interface RefCompositor {
  enfocar: () => void;
}

/** Intro envía; Mayús + Intro (o una composición de teclado en curso) no. */
export function esEnvio(e: KeyboardEvent<HTMLTextAreaElement>): boolean {
  return e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing;
}

export const Compositor = forwardRef<RefCompositor, PropsCompositor>(function Compositor({ valor, alCambiar, alEnviar, sugerido, alQuitarSugerido, enviando }, ref) {
  const area = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => ({
    enfocar: () => {
      const el = area.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    },
  }));
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(ALTO_MAX, Math.max(ALTO_MIN, el.scrollHeight))}px`;
  }, [valor]);

  const avisos = valor.trim() ? ocultarContactos(valor).avisos : [];
  const vacio = !valor.trim();
  const enviar = () => {
    if (!vacio && !enviando) alEnviar();
  };

  const redactar = (
    <div className="w7-redactar">
      <button className="cl-btn-icono" type="button" aria-label="Adjuntar" disabled title="Adjuntar fotos todavía no está disponible en la web">
        <Icono nombre="adjuntar" />
      </button>
      <label className="cl-entrada">
        <textarea
          ref={area}
          placeholder="Escribe un mensaje"
          aria-label="Escribe un mensaje"
          value={valor}
          onChange={(e) => alCambiar(e.target.value)}
          onKeyDown={(e) => {
            if (esEnvio(e)) {
              e.preventDefault();
              enviar();
            }
          }}
          {...(avisos.length ? { 'aria-describedby': 'r7m-aviso-previo' } : {})}
        />
      </label>
      <button className="cl-btn" type="button" disabled={vacio || enviando} onClick={enviar}>
        <Icono nombre="enviar" tamano={20} />
        Enviar
      </button>
    </div>
  );

  // Siempre el mismo árbol: si el aviso apareciera envolviendo la caja, el campo perdería el foco.
  return (
    <div className="w7-compositor">
      {avisos.length ? (
        <div id="r7m-aviso-previo" aria-live="polite">
          {avisos.map((a) => (
            <div key={a} className="w7-redactar__aviso w7-aviso-gris">
              <Icono nombre="candado" tamano={16} />
              <span>{AVISO_PREVIO[a]}</span>
            </div>
          ))}
        </div>
      ) : sugerido ? (
        <div className="w7-redactar__aviso">
          <Icono nombre="asistente" tamano={16} />
          <span>Texto sugerido por el asistente. Revísalo y edítalo antes de enviar.</span>
          <button className="cl-btn cl-btn--texto" type="button" onClick={alQuitarSugerido}>
            Quitar
          </button>
        </div>
      ) : null}
      {redactar}
    </div>
  );
});
