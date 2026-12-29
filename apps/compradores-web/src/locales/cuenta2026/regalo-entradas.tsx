'use client';

/** Por dónde se llega a un regalo: el aviso que cae en Boletos (tablero RegaloAviso) y los de una rifa. */
import Link from 'next/link';
import { useState } from 'react';
import { diaMes, etapaRegalo, hora, type Regalo } from '@clover/datos-compradores';
import { Logo, useIdioma } from '@clover/ui-web';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useSesion } from '@/datos/proveedor';
import { FilaRegalo, Lista, enFrase, nombreCorto, pegarPesos, rutaRegalo } from './regalo-piezas';

const VISTOS = 'clover-regalos-vistos';
const vistos = (): string[] => {
  try {
    return (window.localStorage.getItem(VISTOS) ?? '').split(',').filter(Boolean);
  } catch {
    return [];
  }
};
const anotar = (id: string) => {
  try {
    window.localStorage.setItem(VISTOS, [...new Set([...vistos(), id])].slice(-40).join(','));
  } catch {
    /* sin almacenamiento: vuelve a salir */
  }
};

/** Solo por un regalo que le salió, que todavía espera sus datos y que no ha visto. */
export function RegaloAviso() {
  const demo = useDemo();
  const { comprador } = useSesion();
  const [cerrado, setCerrado] = useState(false);
  const c = useConsulta(
    async (r): Promise<Regalo | null> => {
      if (demo === 'regalo') return r.regalo('RG-GANASTE');
      const ya = vistos();
      return (await r.regalos()).find((g) => ['ganaste', 'falta'].includes(etapaRegalo(g, new Date())) && !ya.includes(g.id)) ?? null;
    },
    [comprador?.id, demo],
    { activa: Boolean(comprador) },
  );
  const g = c.estado === 'listo' ? c.datos : null;
  if (!g || cerrado) return null;
  const listo = () => {
    anotar(g.id);
    setCerrado(true);
  };
  return (
    <section className="cw-regalo-aviso" role="status" aria-label="Te salió un regalo">
      <span className="cw-regalo-aviso__marca">
        <Logo variante="simbolo_negativo_sinfondo" alto={28} alt="" />
      </span>
      <div>
        <p className="cw-regalo-aviso__cabeza">
          <b>Te salió un regalo</b>
          <small>ahora</small>
        </p>
        <p>{pegarPesos(`Un ${enFrase(g.mio?.que ?? g.que)} de ${nombreCorto(g.rifador)}`)}</p>
        <div>
          <Link className="cl-btn cl-btn--compacto" href={rutaRegalo(g.id)} onClick={listo}>
            Ver el regalo
          </Link>
          <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={listo}>
            Después
          </button>
        </div>
      </div>
    </section>
  );
}

/** Los regalos que vienen en una rifa. Sin regalos, o si no cargan, no se ve nada. */
export function RegalosDeLaRifa({ rifaId, titulo = 'Regalos de esta rifa' }: { rifaId: string; titulo?: string }) {
  const { t } = useIdioma();
  const { comprador } = useSesion();
  const c = useConsulta((r) => r.regalosDeRifa(rifaId), [rifaId, comprador?.id]);
  const vienen = c.estado === 'listo' ? c.datos.filter((g) => ['pronto', 'sin_participar', 'eligiendo'].includes(etapaRegalo(g, new Date())) && g.estado === 'programado') : [];
  if (!vienen.length) return null;
  return (
    <section className="cw-regalos-rifa" aria-labelledby="sec-regalos">
      <h2 id="sec-regalos">{t(titulo)}</h2>
      <Lista>
        {vienen.map((g) => (
          <FilaRegalo key={g.id} icono="regalo" titulo={g.que} apoyo={t(`Se elige el ${t(diaMes(g.eligeEn))} · ${hora(g.eligeEn)} entre quienes ya compraron`)} {...(comprador ? { href: rutaRegalo(g.id) } : {})} />
        ))}
      </Lista>
    </section>
  );
}
