import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Sorteo en vivo' };

export default function Disposicion({ children }: { children: ReactNode }) {
  return children;
}
