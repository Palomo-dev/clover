import type { Metadata, Viewport } from 'next';
import { Suspense, type ReactNode } from 'react';
import '@clover/tokens/css/fuentes.css';
import '../estilos/clover.css';
import '../estilos/web.css';
import '../estilos/app.css';
import '../estilos/f4.css';
import '../estilos/f5.css';
import '../estilos/f6.css';
import '../estilos/f7.css';
import '../estilos/f7m.css';
import { Proveedores } from './proveedores';

export const metadata: Metadata = {
  title: { default: 'Clover · Rifadores', template: '%s · Clover Rifadores' },
  description: 'Crea, vende y cierra tus rifas legales en Clover.',
  icons: { icon: '/marca/clover_simbolo_positivo.svg' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RaizLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO">
      <body className="cl-app">
        <a className="r-saltar" href="#contenido">
          Saltar al contenido
        </a>
        <Proveedores>
          <Suspense fallback={null}>{children}</Suspense>
        </Proveedores>
      </body>
    </html>
  );
}
