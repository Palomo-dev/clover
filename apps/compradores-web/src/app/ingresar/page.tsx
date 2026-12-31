'use client';

/**
 * Ingresar (`/ingresar?volver=<ruta>`): el formulario de C5 sin los pasos de compra, para cuando falta sesión.
 * `&con=correo` la abre con el correo elegido. Con cuenta nueva, pasa por C18 (primer ingreso) antes de volver.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { Marco } from '@/locales';
import { useSesion } from '@/datos/proveedor';
import { FormularioIngreso, type PasoIngreso } from '@/locales/f1/ingreso';
import { memoria } from '@/locales/f1/memoria';

function rutaSegura(v: string | null): string {
  return v && v.startsWith('/') && !v.startsWith('//') ? v : '/descubrir';
}

export default function PaginaIngresar() {
  const router = useRouter();
  const params = useSearchParams();
  const { comprador, cargando } = useSesion();
  const volver = rutaSegura(params.get('volver'));
  const pedido = params.get('paso') as PasoIngreso | null;

  // Si ya hay sesión, no hay nada que hacer aquí (salvo para revisar un paso con ?paso=).
  useEffect(() => {
    if (!cargando && comprador && !pedido) router.replace(volver);
  }, [cargando, comprador, pedido, router, volver]);

  return (
    <Marco activa={null} pie sinPestanas celular={{ titulo: 'Tu cuenta', atras: () => router.back() }}>
      <div className="cw-pagina cw-p-ingresar">
        <div>
          <FormularioIngreso
            pasoInicial={pedido ?? 'contacto'}
            textoFinal="Continuar"
            {...(params.get('con') === 'correo' ? { medioInicial: 'correo' as const } : {})}
            alTerminar={(existia) => {
              if (existia) {
                memoria.dejarAviso('Ya ingresaste.');
                router.replace(volver);
              } else router.replace(`/intereses?volver=${encodeURIComponent(volver)}`);
            }}
          />
        </div>
      </div>
    </Marco>
  );
}
