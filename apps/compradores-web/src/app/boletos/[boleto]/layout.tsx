import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: { default: 'Tu boleto', template: '%s · Clover' } };

export default function Disposicion({ children }: { children: ReactNode }) {
  return children;
}
