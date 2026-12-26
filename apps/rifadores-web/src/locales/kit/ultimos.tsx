'use client';

/**
 * Los últimos datos buenos: si al volver a cargar se cae la red, se siguen viendo con su hora.
 *
 *   const datos = useDatos(async (r) => ({ rifas: await r.listarRifas(), hora: horaAhora() }), []);
 *   const { datos: d, viejo } = useUltimos(datos);
 *   {viejo && <AvisoSinRed hora={d.hora} alReintentar={datos.recargar} />}
 */
import { useState } from 'react';
import { Icono, TextoApp } from '@clover/ui-web';
import type { Carga } from '@/datos/proveedor';
import { useSinRed } from './estado';

/** «09:41», con la hora del equipo. Llámala al leer los datos, no al dibujar. */
export function horaAhora(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function useUltimos<T>(carga: Carga<T>): { datos: T | null; viejo: boolean } {
  const [ultimos, setUltimos] = useState<T | null>(null);
  const sinRed = useSinRed();
  if (carga.estado === 'listo' && carga.datos !== ultimos) setUltimos(carga.datos);
  const datos = carga.estado === 'listo' ? carga.datos : ultimos;
  return { datos, viejo: datos !== null && (sinRed || carga.estado === 'error') };
}

export function AvisoSinRed({ hora, alReintentar, texto = 'Estos datos son de las' }: { hora: string; alReintentar: () => void; texto?: string }) {
  return (
    <div className="rw-sin-red" role="status">
      <Icono nombre="sin-red" tamano={24} />
      <p>
        <TextoApp>{`Sin conexión. ${texto} ${hora}.`}</TextoApp>
      </p>
      <button type="button" className="cl-enlace" onClick={alReintentar}>
        <TextoApp>Reintentar</TextoApp>
      </button>
    </div>
  );
}
