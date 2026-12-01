'use client';

import type { ReactNode } from 'react';
import { ProveedorAsistente } from '@/locales/f5/contexto';

/** El borrador del asistente vive aquí: no se pierde al pasar entre los pasos R7 a R12. */
export default function CrearLayout({ children }: { children: ReactNode }) {
  return <ProveedorAsistente>{children}</ProveedorAsistente>;
}
