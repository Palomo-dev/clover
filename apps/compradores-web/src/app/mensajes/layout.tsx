import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import MarcoMensajes from './MarcoMensajes';

export const metadata: Metadata = { title: 'Mensajes' };

/** Layout de servidor para el título; la bandeja de tres paneles vive en MarcoMensajes (cliente). */
export default function Layout({ children }: { children: ReactNode }) {
  return <MarcoMensajes>{children}</MarcoMensajes>;
}
