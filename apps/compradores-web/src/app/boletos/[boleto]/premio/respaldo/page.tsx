'use client';

/**
 * Respaldo de entrega de un premio (tableros RespaldoDia30, RespaldoPedir, RespaldoCurso, RespaldoPropuesta,
 * RespaldoAceptado y RespaldoEntregado). En un combo, `?premio=` dice de cuál de los premios.
 * Revisión: `?dialogo=pedir`.
 */
import { useParams, useSearchParams } from 'next/navigation';
import { PantallaPremio } from '@/locales/f2';
import { RespaldoDelPremio } from '@/locales/compra2026/respaldo-premio';

export default function PaginaRespaldoPremio() {
  const { boleto } = useParams<{ boleto: string }>();
  const premioId = useSearchParams().get('premio') ?? undefined;
  return (
    <PantallaPremio titulo="Tu premio" hoja="Respaldo de entrega" volverAlPremio invita="Ingresa para pedir el respaldo de tu premio.">
      {(datos) => <RespaldoDelPremio key={`${boleto}-${premioId ?? ''}`} datos={datos} premioId={premioId} />}
    </PantallaPremio>
  );
}
