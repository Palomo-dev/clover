import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: { default: 'Resultado del sorteo', template: '%s · Clover' } };

export default function Disposicion({ children }: { children: ReactNode }) {
  return children;
}
