'use client';

import { useSearchParams } from 'next/navigation';
import { Registro } from '@/locales/f4/r2-registro';
import { useVariante } from '@/locales/variante';

export default function PaginaRegistro() {
  const paso = useSearchParams().get('paso');
  const variante = useVariante();
  return <Registro key={`${paso ?? ''}-${variante}`} paso={paso} />;
}
