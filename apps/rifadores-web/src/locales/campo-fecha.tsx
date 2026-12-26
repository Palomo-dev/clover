'use client';

/** Fecha escrita (dd/mm/aaaa) con calendario al lado. Entrega `AAAA-MM-DD`, o `''` si está a medias o no existe. */
import { useState } from 'react';
import { formatearFecha } from '@clover/datos-rifadores';
import { BotonIcono, Calendario, Campo, Entrada } from '@clover/ui-web';

/** «25122026» → «25/12/2026», mientras se escribe. */
export function normalizarFecha(texto: string): string {
  const n = texto.replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/');
}

/** «25/12/2026» → «2026-12-25». Vacío si no es una fecha del calendario. */
export function fechaDeTexto(texto: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) return '';
  const f = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${f}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(f) ? f : '';
}

export function CampoFecha({
  etiqueta,
  valor,
  alCambiar,
  minimo,
  maximo,
  ayuda,
  error,
  className,
}: {
  etiqueta: string;
  /** `AAAA-MM-DD`. */
  valor: string;
  alCambiar: (fecha: string) => void;
  minimo?: string;
  maximo?: string;
  ayuda?: string;
  error?: string | undefined;
  className?: string;
}) {
  const [texto, setTexto] = useState(valor ? formatearFecha(valor) : '');
  const [abierto, setAbierto] = useState(false);
  return (
    <div className={`rw-fecha${className ? ` ${className}` : ''}`}>
      <Campo etiqueta={etiqueta} {...(ayuda ? { ayuda } : {})} {...(error ? { error } : {})}>
        <Entrada
          valor={texto}
          inputMode="numeric"
          placeholder="dd/mm/aaaa"
          autoComplete="off"
          alCambiar={(t) => {
            const n = normalizarFecha(t);
            setTexto(n);
            alCambiar(fechaDeTexto(n));
          }}
          final={
            <BotonIcono
              icono="fecha"
              etiqueta={abierto ? 'Cerrar el calendario' : 'Abrir el calendario'}
              aria-expanded={abierto}
              onClick={(e) => {
                e.preventDefault();
                setAbierto((v) => !v);
              }}
            />
          }
        />
      </Campo>
      {abierto ? (
        <Calendario
          className="rw-fecha__calendario"
          etiqueta={etiqueta}
          leyenda={false}
          {...(valor ? { valor } : {})}
          {...(minimo ? { minimo } : {})}
          {...(maximo ? { maximo } : {})}
          alElegir={(f) => {
            setTexto(formatearFecha(f));
            alCambiar(f);
            setAbierto(false);
          }}
        />
      ) : null}
    </div>
  );
}
