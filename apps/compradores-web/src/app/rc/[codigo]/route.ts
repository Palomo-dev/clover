import { redirect } from 'next/navigation';
import { DESTINO_QR } from '@/locales/enlaces-qr';

/** Dirección corta de un código QR impreso: ver `locales/enlaces-qr.ts`. */
export async function GET(_: Request, { params }: { params: Promise<{ codigo: string }> }) {
  redirect(DESTINO_QR.rc((await params).codigo));
}
