import Link from 'next/link';
import type { Metadata } from 'next';
import { Marco, Pagina, Vacio } from '@/locales';

export const metadata: Metadata = { title: 'No encontramos esta página' };

/** Cualquier dirección que no existe, o un enlace que ya no sirve. */
export default function NoEncontrada() {
  return (
    <Marco activa={null} pie>
      <Pagina>
        <Vacio
          icono="buscar"
          titulo="No encontramos esta página"
          texto="Puede que el enlace esté incompleto o que ya no exista."
          acciones={
            <>
              <Link className="cl-btn" href="/rifas">
                Ver las rifas
              </Link>
              <Link className="cl-btn cl-btn--secundario" href="/verificar">
                Verificar un boleto
              </Link>
            </>
          }
        />
      </Pagina>
    </Marco>
  );
}
