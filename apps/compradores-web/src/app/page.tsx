'use client';

/** La entrada: directo a Descubrir. No se pregunta nada: el idioma es el del navegador y la ciudad se busca sola. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function Inicio() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/descubrir');
  }, [router]);
  return (
    <noscript>
      <Link href="/rifas">Ver las rifas de Clover</Link>
    </noscript>
  );
}
