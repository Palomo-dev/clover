'use client';

/** «¿Cerrar sesión?»: borra la sesión de este navegador y vuelve a la bienvenida. */
import { useRouter } from 'next/navigation';
import { Boton } from '@clover/ui-web';
import { cerrarSesion } from '@/datos/sesion';
import { Dialogo } from '../kit/dialogo';

export function DialogoCerrarSesion({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const router = useRouter();
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="¿Cerrar sesión?"
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            Seguir aquí
          </Boton>
          <Boton
            variante="destructivo"
            onClick={() => {
              cerrarSesion();
              router.push('/bienvenida');
            }}
          >
            Cerrar sesión
          </Boton>
        </>
      }
    >
      <p>Tus rifas siguen en venta. Vuelves a entrar con tu correo.</p>
    </Dialogo>
  );
}
