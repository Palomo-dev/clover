'use client';

import type { ReactNode } from 'react';
import { ENSAYO, ProveedorDatos } from '@/datos/proveedor';

export function Proveedores({ children }: { children: ReactNode }) {
  return (
    <ProveedorDatos>
      <div className={`r-raiz${ENSAYO ? ' r-con-ensayo' : ''}`}>
        {ENSAYO ? (
          <div className="r-ensayo" role="note">
            Entorno de ensayo · Ninguna compra es real
          </div>
        ) : null}
        {children}
      </div>
    </ProveedorDatos>
  );
}
