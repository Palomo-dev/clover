/** Flujo 7 · ayudas de texto: cifras en Geist Mono dentro de un párrafo e iniciales del avatar. */
import { Fragment } from 'react';

/** Pesos, fechas, horas y números sueltos (no los que van pegados a letras, como «MT-03»). */
const CIFRA = /(\$\s\d{1,3}(?:\.\d{3})+|\d{2}\/\d{2}\/\d{4}(?:\s·\s\d{2}:\d{2})?|\d{2}:\d{2}(?:–\d{2}:\d{2})?|(?<![\w-])\d{1,3}(?:\.\d{3})+(?![\w-])|(?<![\w-])\d+(?![\w-]))/g;

/** Envuelve las cifras de un texto en `w7-d` (Geist Mono), como hacen las mesas. */
export function ConCifras({ texto }: { texto: string }) {
  const partes = texto.split(CIFRA);
  return (
    <>
      {partes.map((p, i) =>
        i % 2 === 1 ? (
          <span key={i} className="w7-d">
            {p}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/** «Motos del Valle S.A.S.» → «MV». */
export function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter((p) => /^[A-ZÁÉÍÓÚÑ]/.test(p))
    .slice(0, 2)
    .map((p) => p[0])
    .join('');
}
