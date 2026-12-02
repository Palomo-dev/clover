import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'La prueba del sorteo' };

export default function Disposicion({ children }: { children: ReactNode }) {
  return children;
}
