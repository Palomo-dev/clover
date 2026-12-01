'use client';

/** C15 · Verificador público (`/verificar?codigo=`). Sin sesión: navegación de visitante, pie e invitación a la app. */
import { useSearchParams } from 'next/navigation';
import { useRepositorio } from '@/datos/proveedor';
import { Marco } from '@/locales';
import { Verificador } from '@/locales/f2';

export default function PaginaVerificar() {
  const repo = useRepositorio();
  const params = useSearchParams();
  const codigo = params.get('codigo');
  return (
    <Marco activa="verificar" pie invitacion>
      <div className="cw-pagina cw-f2-c15">
        <div className="cw-contenedor">
          <div className="cw-reticula">
            <div className="cw-f2-columna-6">
              <h1 className="cl-h1">Verifica un boleto</h1>
              <p className="cl-cuerpo" style={{ marginTop: 8 }}>
                Comprueba que un boleto de Clover es real y a nombre de quién está. No necesitas cuenta.
              </p>
              <Verificador repo={repo} codigoInicial={codigo} demo={params.get('demo')} />
            </div>
          </div>
        </div>
      </div>
    </Marco>
  );
}
