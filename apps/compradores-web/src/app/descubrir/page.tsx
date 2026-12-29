'use client';

import { ConRifas } from '@/locales/control/en-compra';
import { Descubrir } from '@/locales/f1/descubrir';

/** C17 · Descubrir (`/descubrir?v=<video>`). */
export default function PaginaDescubrir() {
  return (
    <ConRifas seccion="descubrir">
      <Descubrir />
    </ConRifas>
  );
}
