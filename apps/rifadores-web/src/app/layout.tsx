import type { Metadata, Viewport } from 'next';
import { Suspense, type ReactNode } from 'react';
// Lo anterior a 2026 va primero, para que lo nuevo gane. Se borra por flujo a medida que se pasan las pantallas.
import '../estilos/general.css';
import '@clover/ui-web/estilos.css';
import '../estilos/marco.css';
import '../estilos/kit.css';
import '../estilos/alta.css';
import '../estilos/inicio.css';
import '../estilos/historial.css';
import '../estilos/f1.css';
import '../estilos/f2.css';
import '../estilos/f3.css';
import '../estilos/tanda2-crear.css';
import '../estilos/tanda2-cuenta.css';
import '../estilos/vivo.css';
import '../estilos/celular-alta.css';
import '../estilos/celular-crear.css';
import '../estilos/celular-rifa.css';
import '../estilos/celular-cuenta.css';
import '../estilos/teclado.css';
import { Proveedores } from './proveedores';

export const metadata: Metadata = {
  title: { default: 'Clover · Rifadores', template: '%s · Clover Rifadores' },
  description: 'Crea, vende y cierra tus rifas en Clover.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RaizLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO">
      <body className="cl-app">
        <a className="rw-saltar" href="#contenido">
          Saltar al contenido
        </a>
        <Proveedores>
          <Suspense fallback={null}>{children}</Suspense>
        </Proveedores>
      </body>
    </html>
  );
}
