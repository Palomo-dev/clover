'use client';

/**
 * Ingresar (`/ingresar?volver=<ruta>`): el formulario de C5 sin los pasos de compra, para cuando falta sesión.
 * Quien ya confirmó su código y salió sin dar sus datos retoma en ese paso. `&con=correo` la abre con el correo elegido. Con cuenta nueva, pasa por C18 (primer ingreso) antes de volver.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Comprador } from '@clover/datos-compradores';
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
  const { comprador, porTerminar, cargando } = useSesion();
  // Lo que había al abrir la página: después, el formulario lleva sus propios pasos.
  const [alAbrir, setAlAbrir] = useState<Comprador | null | undefined>(undefined);
  if (!cargando && alAbrir === undefined) setAlAbrir(porTerminar);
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
            key={alAbrir?.id ?? 'nueva'}
            pasoInicial={pedido ?? 'contacto'}
            {...(alAbrir && !pedido ? { retomada: alAbrir } : {})}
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
