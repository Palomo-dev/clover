/** Dibujos del en vivo que no están en el juego de íconos de la marca: el corazón y el chinche de la lámina. */
export function IconoCorazon({ lleno }: { lleno: boolean }) {
  return (
    <svg className="cl-icono" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path
        d="M12 20.2C5.5 15.6 3 12.4 3 8.9 3 6.2 5 4.3 7.5 4.3c1.8 0 3.4 1 4.5 2.7 1.1-1.7 2.7-2.7 4.5-2.7C19 4.3 21 6.2 21 8.9c0 3.5-2.5 6.7-9 11.3z"
        fill={lleno ? 'var(--cl-protagonista)' : 'none'}
        stroke={lleno ? 'var(--cl-protagonista)' : 'currentColor'}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconoFijar() {
  return (
    <svg className="cl-icono" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 3.5H15L14 9L17.5 13H6.5L10 9Z" />
      <path d="M12 13V20.5" />
    </svg>
  );
}
