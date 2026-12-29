import Link from 'next/link';
import { Boton } from '@clover/ui-web';
import { EstadoCentrado } from '@/locales/kit/estado';
import { MarcoSolo } from '@/locales/marcos';

export default function NoEncontrada() {
  return (
    <MarcoSolo>
      <EstadoCentrado
        titulo="No encontramos esta página"
        texto="Puede que el enlace esté incompleto o que la página ya no exista."
        acciones={
          <>
            <Boton href="/inicio" comoEnlace={Link}>
              Ir a Inicio
            </Boton>
            <Boton variante="secundario" href="/rifas" comoEnlace={Link}>
              Ver mis rifas
            </Boton>
          </>
        }
      />
    </MarcoSolo>
  );
}
