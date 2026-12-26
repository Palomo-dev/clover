/** Íconos que piden los tableros y todavía no están en `@clover/tokens`: mapa, bandera, mundo y corona. */
const TRAZOS = {
  mapa: 'M9 4 3 6.500v13.500l6-2.500 6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20',
  bandera: 'M6 21V4h12l-3 4 3 4H6',
  corona: 'M4 8l4 4 4-7 4 7 4-4-1.500 10h-13z',
  mundo: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 2.500 4 5.500 4 9s-1 6.500-4 9c-3-2.500-4-5.500-4-9s1-6.500 4-9z',
} as const;

export function IconoLugar({ nombre, tam }: { nombre: keyof typeof TRAZOS; tam?: number }) {
  return (
    <svg className="cl-icono" {...(tam ? { width: tam, height: tam, style: { width: tam, height: tam } } : {})} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}
