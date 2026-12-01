'use client';

import { useParams } from 'next/navigation';
import { R13Revision } from '@/locales/f5/r13-revision';

export default function Pagina() {
  const { id } = useParams<{ id: string }>();
  return <R13Revision id={decodeURIComponent(id)} />;
}
