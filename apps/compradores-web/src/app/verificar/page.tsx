'use client';

/**
 * C15 · Verificador público (`/verificar?codigo=`): código, QR o PDF del boleto. No pide sesión.
 * El QR y «Comprobar el sello» llegan con `?codigo=` y `?huella=`. Para revisar pantallas: `?estado=coincide|no_coincide|
 * sellando`, `?pdf=boleto-0427.pdf` (coincide), `boleto-0472.pdf` (no coincide) y `?demo=cargando|error|limite`.
 */
import { useSearchParams } from 'next/navigation';
import { useRepositorio } from '@/datos/proveedor';
import { Marco, Pagina } from '@/locales';
import { useCelular } from '@/locales/f2/celular';
import { useVerificador, VistaVerificador } from '@/locales/f2/verificador';
import { VerificadorCelular } from '@/locales/f2/verificador-celular';

export default function PaginaVerificar() {
  const repo = useRepositorio();
  const params = useSearchParams();
  const control = useVerificador({
    repo,
    codigoInicial: params.get('codigo'),
    huellaInicial: params.get('huella') ?? params.get('h'),
    pdfInicial: params.get('pdf'),
    estado: params.get('estado'),
    demo: params.get('demo'),
  });
  const celular = useCelular();
  if (celular) return <VerificadorCelular control={control} />;
  return (
    <Marco activa="verificar" pie celular={{ titulo: 'Verificador', atras: '/' }}>
      <Pagina>
        <VistaVerificador control={control} />
      </Pagina>
    </Marco>
  );
}
