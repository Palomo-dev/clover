import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Ayuda para parar' };

export default function Plantilla({ children }: { children: ReactNode }) {
  return children;
}
