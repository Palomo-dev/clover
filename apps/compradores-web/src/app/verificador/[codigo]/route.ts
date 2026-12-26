import { redirect } from 'next/navigation';
import { DESTINO_QR } from '@/locales/enlaces-qr';

/** Dirección del QR del boleto en pantalla («/verificador/CLV-…?h=…»): ver `locales/enlaces-qr.ts`. */
export async function GET(_: Request, { params }: { params: Promise<{ codigo: string }> }) {
  redirect(DESTINO_QR.v((await params).codigo));
}
