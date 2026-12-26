'use client';

/**
 * C15 · Verificador público (`/verificar?codigo=`): código, QR o PDF del boleto. No pide sesión.
 * El QR y «Comprobar el sello» llegan con `?codigo=` y `?huella=`. Para revisar pantallas: `?estado=coincide|no_coincide|
 * sellando`, `?pdf=boleto-0427.pdf` (coincide), `boleto-0472.pdf` (no coincide) y `?demo=cargando|error|limite`.
 */
import { useSearchParams } from 'next/navigation';
import { useRepositorio } from '@/datos/proveedor';
import { Marco, Pagina } from '@/locales';
import { Verificador } from '@/locales/f2';

export default function PaginaVerificar() {
  const repo = useRepositorio();
  const params = useSearchParams();
  return (
    <Marco activa="verificar" pie invitacion celular={{ titulo: 'Verificador', atras: '/' }}>
      <Pagina>
        <Verificador
          repo={repo}
          codigoInicial={params.get('codigo')}
          huellaInicial={params.get('huella') ?? params.get('h')}
          pdfInicial={params.get('pdf')}
          estado={params.get('estado')}
          demo={params.get('demo')}
        />
      </Pagina>
    </Marco>
  );
}
