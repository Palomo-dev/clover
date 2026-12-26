'use client';

import type { ReactNode } from 'react';
import { ProveedorDatos } from '@/datos/proveedor';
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
      </div>
    </ProveedorDatos>
    </ProveedorIdiomaApp>
  );
}
