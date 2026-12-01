/**
 * Ícono oficial de Clover desde el sprite `public/iconos.svg` (copia de diseno/clover/iconos.svg).
 * Línea, retícula 24, trazo 2 px. Decorativo por defecto; con `etiqueta` se anuncia.
 */
export type TamanoIcono = 16 | 20 | 24 | 32 | 40 | 48;

export function Icono({ nombre, tamano = 24, etiqueta, className }: { nombre: string; tamano?: TamanoIcono; etiqueta?: string; className?: string }) {
  const clases = ['cl-icono', tamano !== 24 ? `cl-icono--${tamano}` : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <svg className={clases} viewBox="0 0 24 24" {...(etiqueta ? { role: 'img', 'aria-label': etiqueta } : { 'aria-hidden': true })}>
      <use href={`/iconos.svg#cl-i-${nombre}`} />
    </svg>
  );
}
