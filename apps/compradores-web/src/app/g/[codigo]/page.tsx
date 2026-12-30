'use client';

/** Enlace de invitación de un grupo (goclover.app/g/…). */
import { useParams } from 'next/navigation';
import { PaginaEnlaceGrupo } from '@/locales/cuenta2026/comunidad';

export default function EnlaceDeGrupo() {
  const { codigo } = useParams<{ codigo: string }>();
  return <PaginaEnlaceGrupo codigo={decodeURIComponent(codigo)} />;
}
