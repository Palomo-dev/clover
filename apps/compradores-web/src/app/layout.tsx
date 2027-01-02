import type { Metadata, Viewport } from 'next';
import { Suspense, type ReactNode } from 'react';
// El orden importa: el sistema 2026, lo común, el marco y el kit;
// al final, la hoja de cada pantalla.
import '@clover/ui-web/estilos.css';
import '@/estilos/general.css';
import '@/estilos/marco.css';
import '@/estilos/kit.css';
import '@/estilos/rifas.css';
import '@/estilos/ficha.css';
import '@/estilos/descubrir.css';
import '@/estilos/numeros.css';
import '@/estilos/compra.css';
import '@/estilos/registro.css';
import '@/estilos/boletos.css';
import '@/estilos/sorteo.css';
import '@/estilos/vivo.css';
import '@/estilos/premio.css';
import '@/estilos/verificador.css';
import '@/estilos/cuenta.css';
import '@/estilos/mensajes.css';
import '@/estilos/perfiles.css';
import '@/estilos/asistente.css';
import '@/estilos/tanda2-compra.css';
import '@/estilos/tanda2-cuenta.css';
import '@/estilos/control.css';
import '@/estilos/busqueda.css';
import '@/estilos/celular-explorar.css';
import '@/estilos/celular-compra.css';
import '@/estilos/celular-boletos.css';
import '@/estilos/celular-social.css';
import '@/estilos/celular-cuenta.css';
import '@/estilos/teclado.css';
import { AvisosDelNavegador } from '@/datos/avisos-navegador';
import { SeguirCamino } from '@/datos/camino';
import { ProveedorControl } from '@/datos/control';
import { ProveedorDatos } from '@/datos/proveedor';
import { TecladoDelCelular } from '@/datos/teclado';
import { ProveedorIdiomaApp } from '@/idiomas';

export const metadata: Metadata = {
  title: { default: 'Clover · Rifas en Colombia', template: '%s · Clover' },
  description: 'Rifas con rifadores verificados, sorteo con la lotería y boleto a tu nombre.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#F3F6F4' };

export default function RaizLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO">
      <body className="cl-app">
        <a className="cl-oculto cw-saltar" href="#contenido">
          Saltar al contenido
        </a>
        <TecladoDelCelular />
        <SeguirCamino />
        <ProveedorDatos>
          <AvisosDelNavegador />
          {/* Las pantallas leen ?demo= con useSearchParams: el límite de Suspense va aquí. */}
          <Suspense>
            <ProveedorIdiomaApp>
              <ProveedorControl>{children}</ProveedorControl>
            </ProveedorIdiomaApp>
          </Suspense>
        </ProveedorDatos>
      </body>
    </html>
  );
}
