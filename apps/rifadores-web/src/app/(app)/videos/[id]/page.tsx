'use client';

import { useParams } from 'next/navigation';
import { DetalleVideo } from '@/locales/f7/video-detalle';

export default function UnVideo() {
  const { id } = useParams<{ id: string }>();
  return <DetalleVideo id={decodeURIComponent(id)} />;
}
