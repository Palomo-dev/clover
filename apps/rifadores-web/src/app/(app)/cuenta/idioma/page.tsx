import { Suspense } from 'react';
import { PantallaIdiomaPais } from '@/locales/idioma/idioma-pais';

export default function Pagina() {
  return (
    <Suspense>
      <PantallaIdiomaPais />
    </Suspense>
  );
}
