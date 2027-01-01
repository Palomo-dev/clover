/** Dibujos de los tableros que la marca todavía no tiene: el mapa, la bandera y el globo de «¿Dónde se vende?». */
const TRAZOS = {
  mapa: 'M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20',
  'en-vivo': 'M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM8.5 15.5A5 5 0 0 1 8.5 8.5M15.5 8.5A5 5 0 0 1 15.5 15.5M5.6 18.4A9 9 0 0 1 5.6 5.6M18.4 5.6A9 9 0 0 1 18.4 18.4',
  bandera: 'M6 21V4h12l-3 4 3 4H6',
  globo: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18',
} as const;

export function Trazo({ nombre, tamano = 24 }: { nombre: keyof typeof TRAZOS; tamano?: number }) {
  return (
    <svg className="cl-icono" width={tamano} height={tamano} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}
