'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useIdioma } from '@clover/ui-web';
import { useSesion } from '@/datos/proveedor';
import { Marco } from '@/locales';
import { CentradoCelular, PantallaRegalo } from '@/locales/cuenta2026/regalo-celular';
import { Columna, useCelular } from './celular';

/** En celular, sin cuenta, no se cambia de pantalla: se invita a ingresar ahí mismo, como en la app. */
export function useInvitar(): boolean {
  const { comprador, cargando } = useSesion();
  return useCelular() && !cargando && !comprador;
}

/** «Ingresa a tu cuenta», y de vuelta a esta misma dirección. En `raiz` (una pestaña) no hay a dónde volver. */
export function InvitaCelular({ texto, raiz }: { texto: string; raiz?: boolean }) {
  const { t } = useIdioma();
  const ruta = usePathname();
  const params = useSearchParams().toString();
  const invitacion = (
    <CentradoCelular icono="perfil" titulo="Ingresa a tu cuenta" texto={texto}>
      <Link className="cl-btn" href={`/ingresar?volver=${encodeURIComponent(`${ruta}${params ? `?${params}` : ''}`)}`}>
        {t('Ingresar')}
      </Link>
    </CentradoCelular>
  );
  if (raiz)
    return (
      <Marco activa="boletos">
        <Columna corta className="cb-regalo cb-sinpie cb-alcentro cb-raiz">
          {invitacion}
        </Columna>
      </Marco>
    );
  return (
    <PantallaRegalo atras="/descubrir" centrada>
      {invitacion}
    </PantallaRegalo>
  );
}
