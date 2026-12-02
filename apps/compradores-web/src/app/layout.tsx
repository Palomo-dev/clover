import type { Metadata, Viewport } from 'next';
import { Suspense, type ReactNode } from 'react';
import '@clover/tokens/css/fuentes.css';
import '@/estilos/clover.css';
import '@/estilos/web.css';
import '@/estilos/s.css';
import '@/estilos/adaptable.css';
import '@/estilos/flujos.css';
import '@/estilos/sorteo.css';
import { ProveedorDatos } from '@/datos/proveedor';

export const metadata: Metadata = {
  title: { default: 'Clover · Rifas legales', template: '%s · Clover' },
  description: 'Rifas legales en Colombia: premios verificados, sorteo con la lotería y boleto a tu nombre.',
  icons: { icon: '/marca/clover_simbolo_positivo_sinfondo.svg' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#FFFFFF' };

export default function RaizLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO">
      <body className="cl-app">
        <a className="cl-oculto cw-saltar" href="#contenido">
          Saltar al contenido
        </a>
        <ProveedorDatos>
          {/* Las pantallas leen ?demo= con useSearchParams: el límite de Suspense va aquí. */}
          <Suspense>{children}</Suspense>
        </ProveedorDatos>
      </body>
    </html>
  );
}
