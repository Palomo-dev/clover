'use client';

/**
 * Huella del boleto (norma de Coljuegos, plan A-09): el SHA-256 que calcula Clover con los datos del boleto, corto y
 * entendible (primeros 8 y últimos 8 caracteres en Geist Mono) con un botón para copiarlo completo. C7, C10 y C15.
 * Sin huella (la API todavía no la manda) no se pinta nada. En C15, `coincide` dice si al recalcularla con los
 * datos guardados sale la misma. Textos nuevos [pendiente de comp/].
 */
import { useState } from 'react';
import { Icono } from './basicos';

/** «3f2a9c1e…b07d44aa»: primeros 8 y últimos 8. */
export function huellaCorta(hash: string): string {
  const h = hash.trim();
  return h.length <= 20 ? h : `${h.slice(0, 8)}…${h.slice(-8)}`;
}

export const TEXTO_HUELLA = 'Prueba que el boleto no se alteró.';
export const TEXTO_HUELLA_COINCIDE = 'La huella coincide: el boleto no se alteró.';
export const TEXTO_HUELLA_NO_COINCIDE =
  'La huella no coincide con los datos guardados de este boleto. Antes de usarlo, abre un reclamo para que Clover lo revise.';

export function HuellaBoleto({
  hash,
  coincide,
  className,
}: {
  hash?: string | null;
  /** Solo C15: resultado de recalcular la huella. Sin dato, no se dice nada. */
  coincide?: boolean;
  className?: string;
}) {
  const [copia, setCopia] = useState<'copiada' | 'fallo' | null>(null);
  if (!hash) return null;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopia('copiada');
    } catch {
      // Sin permiso del portapapeles: se muestra completa y seleccionable.
      setCopia('fallo');
    }
  };
  return (
    <section className={['cw-huella', className ?? ''].filter(Boolean).join(' ')} aria-label="Huella del boleto">
      <p className="cl-rotulo">Huella del boleto</p>
      <div className="cw-huella__fila">
        <code className="cw-huella__codigo" title={hash}>
          {huellaCorta(hash)}
        </code>
        <button type="button" className="cl-btn cl-btn--texto" onClick={() => void copiar()}>
          <Icono nombre="copiar" />
          Copiar huella
        </button>
      </div>
      <p className="cl-pie cl-texto-2">{TEXTO_HUELLA}</p>
      <p className="cl-oculto" aria-live="polite">
        {copia === 'copiada' ? 'Huella copiada.' : ''}
      </p>
      {copia === 'fallo' && (
        <p className="cw-huella__completa">
          <span className="cl-oculto">No pudimos copiarla. Selecciónala: </span>
          {hash}
        </p>
      )}
      {coincide === true && (
        <p className="cl-pie cw-huella__coincide">
          <Icono nombre="verificado" tam={16} />
          {TEXTO_HUELLA_COINCIDE}
        </p>
      )}
      {coincide === false && (
        <div className="cl-aviso cl-aviso--alerta" role="status">
          <Icono nombre="alerta" />
          <p className="cl-cuerpo">{TEXTO_HUELLA_NO_COINCIDE}</p>
        </div>
      )}
    </section>
  );
}
