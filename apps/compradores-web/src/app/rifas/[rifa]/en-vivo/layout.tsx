import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'En vivo',
  description: 'Mira al rifador en vivo, pregúntale por el premio y elige tu boleto sin salir del video.',
};

export default function Disposicion({ children }: { children: ReactNode }) {
  return children;
}
