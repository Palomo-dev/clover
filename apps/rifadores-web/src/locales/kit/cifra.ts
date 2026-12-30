import type { CSSProperties } from 'react';

/** Cuántas letras tiene una cifra grande de plata: la hoja de estilos la achica hasta que cabe en su caja («$ 151.760.000», «COP 51,760,000»). */
export const letrasDe = (texto: string): CSSProperties => ({ '--rw-letras': Math.max(8, texto.length) }) as CSSProperties;
