'use client';

import { useParams } from 'next/navigation';
import { PaginaEnVivo } from '@/locales/vivo/pagina';

export default function Pagina() {
  const { rifa } = useParams<{ rifa: string }>();
  return <PaginaEnVivo key={rifa} rifaId={rifa} />;
}
