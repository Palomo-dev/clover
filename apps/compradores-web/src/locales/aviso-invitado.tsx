'use client';

/** La primera vez que alguien sigue o guarda sin cuenta: una sola vez se le dice dónde quedó. */
import { marcarAvisoInvitado, useAvisoInvitadoVisto, useInvitado } from '@/datos/invitado';
import { AvisoFlotante } from './kit/flotantes';

export function AvisoInvitado({ sinCuenta }: { sinCuenta: boolean }) {
  const { guardadas, siguiendo } = useInvitado();
  const visto = useAvisoInvitadoVisto();
  if (!sinCuenta || visto || guardadas.length + siguiendo.length === 0) return null;
  return <AvisoFlotante texto="Quedó en este navegador. Cuando crees tu cuenta, pasa a ella." alCerrar={marcarAvisoInvitado} duracion={7000} />;
}
