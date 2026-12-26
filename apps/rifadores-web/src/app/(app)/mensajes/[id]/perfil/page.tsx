'use client';

import { useParams } from 'next/navigation';
import { PantallaPerfilComprador } from '@/locales/f7m/perfil-comprador';

export default function PerfilComprador() {
  const { id } = useParams<{ id: string }>();
  return <PantallaPerfilComprador id={decodeURIComponent(id)} />;
}
