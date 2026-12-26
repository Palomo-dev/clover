'use client';

/** La entrada: la primera vez en este navegador, idioma y país; después, Descubrir. Un enlace directo nunca pasa por aquí. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useSesion } from '@/datos/proveedor';
import { yaEligioIdioma } from '@/idiomas';

export default function Inicio() {
  const router = useRouter();
  const { comprador, cargando } = useSesion();
  useEffect(() => {
    if (!cargando) router.replace(comprador || yaEligioIdioma() ? '/descubrir' : '/bienvenida');
  }, [cargando, comprador, router]);
  return (
    <noscript>
      <Link href="/rifas">Ver las rifas de Clover</Link>
    </noscript>
  );
}
