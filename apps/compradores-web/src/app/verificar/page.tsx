'use client';

/**
 * C15 · Verificador público (`/verificar?codigo=`), ampliado con TC2: código, QR o PDF del boleto. Sin sesión:
 * navegación de visitante, pie e invitación a la app.
 * Revisión de las mesas: `?estado=coincide|no_coincide|sellando`, `?pdf=boleto-0427.pdf` (TC2d) o `boleto-0472.pdf`
 * (TC2c), `?huella=` (lo que trae el QR o el enlace «Comprobar el sello» de C10).
 */
import { useSearchParams } from 'next/navigation';
import { useRepositorio } from '@/datos/proveedor';
import { Marco } from '@/locales';
import { Verificador } from '@/locales/f2';

export default function PaginaVerificar() {
  const repo = useRepositorio();
  const params = useSearchParams();
  return (
    <Marco activa="verificar" pie invitacion>
      <div className="cw-pagina cw-f2-c15">
        <div className="cw-contenedor">
          <Verificador
            repo={repo}
            codigoInicial={params.get('codigo')}
            huellaInicial={params.get('huella') ?? params.get('h')}
            pdfInicial={params.get('pdf')}
            estado={params.get('estado')}
            demo={params.get('demo')}
          />
        </div>
      </div>
    </Marco>
  );
}
