'use client';

/** C24 · Mensajes (`/mensajes`): bandeja y, en el centro, «Elige una conversación». */
import { CentroVacio } from '@/locales/f3/centro';

export default function PaginaMensajes() {
  return (
    <section className="cw-conversacion" aria-label="Conversación">
      <CentroVacio />
    </section>
  );
}
