'use client';

/** Algo falló al dibujar la página. Reintentar la vuelve a pedir sin perder la sesión. */
import Link from 'next/link';
import { useEffect } from 'react';
import { Boton } from '@clover/ui-web';
import { EstadoCentrado } from '@/locales/kit/estado';
import { MarcoSolo } from '@/locales/marcos';

export default function ErrorDePagina({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = typeof error === 'object' && error !== null && 'digest' in error ? String(error.digest) : '';
  return (
    <MarcoSolo>
      <EstadoCentrado
        tono="error"
        titulo="Algo falló de nuestro lado"
        texto={`Tus rifas y tus ventas siguen igual. Intenta de nuevo${digest ? `; si se repite, dile a Soporte este código: ${digest}` : ' en un momento'}.`}
        acciones={
          <>
            <Boton onClick={() => retry()}>Reintentar</Boton>
            <Boton variante="secundario" href="/inicio" comoEnlace={Link}>
              Ir a Inicio
            </Boton>
          </>
        }
      />
    </MarcoSolo>
  );
}
