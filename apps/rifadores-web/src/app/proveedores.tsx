'use client';

import type { ReactNode } from 'react';
import { AvisosDelNavegador } from '@/datos/avisos-navegador';
import { ProveedorDatos } from '@/datos/proveedor';
import { TecladoDelCelular } from '@/datos/teclado';
import { ProveedorIdiomaApp } from '@/idiomas';
import { AvisoSesionReemplazada, AvisoSesionVencida } from '@/locales/sesion-reemplazada';

export function Proveedores({ children }: { children: ReactNode }) {
  return (
    <ProveedorIdiomaApp>
    <ProveedorDatos>
      <div className="rw-todo">
        {children}
        <AvisoSesionReemplazada />
        <AvisoSesionVencida />
        <AvisosDelNavegador />
        <TecladoDelCelular />
      </div>
    </ProveedorDatos>
    </ProveedorIdiomaApp>
  );
}
