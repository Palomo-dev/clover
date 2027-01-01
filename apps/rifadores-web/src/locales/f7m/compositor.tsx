'use client';

/**
 * Donde se escribe un mensaje: crece hasta cinco líneas, Intro envía y Mayús + Intro salta de línea. Si lleva un
 * teléfono o un enlace de pago no sale de una vez: primero se elige entre corregirlo o enviarlo oculto.
 */
import { forwardRef, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { AvisoOcultado } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import { useCelular } from '@/locales/kit';
import { AvatarIA, detectarContactos, useCrece } from './comun';

/** Antes de enviar: qué se va a ocultar y por qué. */
export const ANTES_DE_ENVIAR: Record<AvisoOcultado, { titulo: string; texto: (alias: string) => string }> = {
  telefono: { titulo: 'Tu mensaje lleva un teléfono', texto: (alias) => `Lo vamos a ocultar. ${alias} puede escribirte aquí cuando quiera.` },
  'enlace-pago': { titulo: 'Tu mensaje lleva un enlace', texto: () => 'Lo vamos a ocultar. Los boletos solo se pagan dentro de Clover.' },
};

/** Intro envía; Mayús + Intro (o una composición de teclado en curso) no. */
export function esEnvio(e: KeyboardEvent<HTMLTextAreaElement>): boolean {
  return e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing;
}

export interface RefCompositor {
  enfocar: () => void;
}

export interface PropsCompositor {
  valor: string;
  alCambiar: (v: string) => void;
  alEnviar: () => void;
  etiqueta?: string;
  /** A quién se le escribe, para el aviso de lo que se oculta. */
  alias?: string;
  /** El texto vino de una sugerencia: muestra su línea y «Quitar». */
  sugerido?: boolean;
  alQuitarSugerido?: () => void;
  enviando?: boolean;
  /** Empieza con el aviso de lo que se oculta a la vista. */
  revisando?: boolean;
  /** El botón de adjuntar, a la izquierda. */
  adjuntar?: ReactNode;
  /** Debajo de la caja, en letra pequeña. */
  nota?: ReactNode;
  /** Sin revisar contactos: al asistente se le puede escribir cualquier cosa. */
  libre?: boolean;
  /** Mientras carga la conversación: se ve, pero no se usa. */
  apagado?: boolean;
}

export const Compositor = forwardRef<RefCompositor, PropsCompositor>(function Compositor(
  { valor, alCambiar, alEnviar, etiqueta = 'Escribe un mensaje', alias = 'Tu grupo', sugerido, alQuitarSugerido, enviando, revisando = false, adjuntar, nota, libre, apagado },
  ref,
) {
  const celular = useCelular();
  const area = useRef<HTMLTextAreaElement>(null);
  const [revisar, setRevisar] = useState(revisando);
  const idAviso = useId();
  const enfocar = () => {
    const el = area.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  };
  useImperativeHandle(ref, () => ({ enfocar }));
  useCrece(area, valor);

  const avisos = libre ? [] : detectarContactos(valor);
  const antes = revisar && avisos[0] ? ANTES_DE_ENVIAR[avisos.includes('telefono') ? 'telefono' : 'enlace-pago'] : null;
  const vacio = !valor.trim();
  const mandar = () => {
    setRevisar(false);
    alEnviar();
  };
  const enviar = () => {
    if (vacio || enviando) return;
    if (avisos.length) setRevisar(true);
    else mandar();
  };

  // Siempre el mismo árbol: si el aviso apareciera envolviendo la caja, el campo perdería el foco.
  return (
    <div className="rw-m-pie">
      <div aria-live="polite">
        {antes ? (
          <div className="rw-m-antes" id={idAviso}>
            <Icono nombre="candado" tamano={24} />
            <div>
              <b>{antes.titulo}</b>
              <p>{antes.texto(alias)}</p>
            </div>
            <div className="rw-m-antes__botones">
              <Boton
                compacto
                onClick={() => {
                  setRevisar(false);
                  enfocar();
                }}
              >
                Editar
              </Boton>
              <Boton compacto variante="secundario" onClick={mandar}>
                Enviar oculto
              </Boton>
            </div>
          </div>
        ) : sugerido && valor ? (
          <p className="rw-m-sugerido">
            {celular ? <AvatarIA lado={22} /> : null}
            <span>Texto sugerido. Revísalo antes de enviar.</span>
            <button type="button" onClick={alQuitarSugerido}>
              Quitar
            </button>
          </p>
        ) : null}
      </div>
      <div className="rw-m-escribir">
        {adjuntar}
        <textarea
          ref={area}
          rows={1}
          placeholder={etiqueta}
          aria-label={etiqueta}
          value={valor}
          disabled={apagado}
          onChange={(e) => {
            setRevisar(false);
            alCambiar(e.target.value);
          }}
          onKeyDown={(e) => {
            if (esEnvio(e)) {
              e.preventDefault();
              enviar();
            }
          }}
          {...(antes ? { 'aria-describedby': idAviso } : {})}
        />
        <button className="rw-m-enviar" type="button" aria-label="Enviar" disabled={vacio || enviando} onClick={enviar}>
          <Icono nombre={celular ? 'enviar' : 'arriba'} tamano={24} />
        </button>
      </div>
      {nota ? <p className="rw-m-pie__nota">{nota}</p> : null}
    </div>
  );
});
