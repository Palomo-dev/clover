'use client';

/**
 * Enlace al sorteo de la rifa (TC3, TC4) desde C2, C10 y C11, solo si la rifa tiene número aleatorio. Las rifas con
 * lotería no lo muestran: su sorteo lo hace y lo transmite la lotería (TC4f se abre con la dirección directa).
 * Sin dato del sorteo (la rifa no está en el módulo de transparencia o falló la consulta) no se pinta nada.
 */
import Link from 'next/link';
import { useConsulta } from '@/datos/consulta';
import { Icono } from '@/locales';
import { IconoS } from './comun';

export function EnlaceSorteo({ rifaId, className }: { rifaId: string; className?: string }) {
  const consulta = useConsulta(
    async (repo) => {
      try {
        const s = await repo.sorteo(rifaId);
        return { tipo: s.tipo, momento: s.momento };
      } catch {
        return null;
      }
    },
    [rifaId],
  );
  const s = consulta.estado === 'listo' ? consulta.datos : null;
  if (!s || s.tipo !== 'numero_aleatorio') return null;
  const base = `/rifas/${encodeURIComponent(rifaId)}/sorteo`;
  return (
    <div className={['cl-grupo-botones cw-s-enlaces', className ?? ''].filter(Boolean).join(' ')}>
      <Link className="cl-btn cl-btn--texto" href={s.momento === 'resultado' || s.momento === 'sin_vender' ? `${base}/prueba` : base}>
        {s.momento === 'en_vivo' ? <IconoS nombre="en-vivo" /> : <Icono nombre="azar" />}
        {s.momento === 'en_vivo' ? 'Sorteo en vivo' : s.momento === 'resultado' || s.momento === 'sin_vender' ? 'La prueba del sorteo' : 'Sorteo en vivo'}
      </Link>
      <Link className="cl-btn cl-btn--texto" href={`${base}/como`}>
        Cómo se elige al ganador
      </Link>
    </div>
  );
}
