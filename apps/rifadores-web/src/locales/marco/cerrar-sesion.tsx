'use client';

/** «¿Cerrar sesión?»: la cierra en el servidor y en este navegador, y vuelve a la bienvenida. */
import { useRouter } from 'next/navigation';
import { Boton } from '@clover/ui-web';
import { olvidarFotos } from '@/datos/fotos';
import { repositorio } from '@/datos/proveedor';
import { marcaSesion } from '@/datos/sesion';
import { Dialogo } from '../kit/dialogo';

export function DialogoCerrarSesion({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const router = useRouter();
  return (
    <Dialogo
      className="rw-cta-centro"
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
              // Sin conexión también se sale: aquí queda cerrada de una.
              void repositorio()
                .cerrarSesion()
                .catch(() => undefined);
              marcaSesion.guardar(null);
              olvidarFotos();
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
