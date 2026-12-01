'use client';

import { useParams } from 'next/navigation';
import { PantallaConversacion } from '@/locales/f7m/conversacion';

export default function Conversacion() {
  const { id } = useParams<{ id: string }>();
  return <PantallaConversacion id={decodeURIComponent(id)} />;
}
