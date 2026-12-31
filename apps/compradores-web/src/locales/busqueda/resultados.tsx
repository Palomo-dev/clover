'use client';

/** «/rifas?q=electro»: los rifadores hallados, para seguirlos, y las rifas en las tarjetas de siempre. */
import Link from 'next/link';
import { useState } from 'react';
import { ErrorDatos, sePuedeBuscar, type FiltroRifas, type Hallazgo, type RepositorioCompradores, type Rifa, type RifadorHallado } from '@clover/datos-compradores';
import { useIdioma } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { hrefResultados } from './buscador';
import { FilaRifa, FilaRifador, GrupoBuscar, Lista, NotaCorregido, NotaSinConexion, TarjetaRifador } from './piezas';

export interface ResultadoRifas {
  rifas: Rifa[];
  /** Sin búsqueda, o si solo cargaron las rifas, no viene. */
  hallazgo?: Hallazgo;
  /** Las parecidas, completas para su tarjeta. */
  parecidas?: Rifa[];
}

/** Las rifas de la página y, si se buscó algo, quién más se halló. Con una letra mal, ya vienen las corregidas. */
export async function leerRifas(repo: RepositorioCompradores, filtro: FiltroRifas, exacto: boolean): Promise<ResultadoRifas> {
  const q = filtro.busqueda ?? '';
  if (!sePuedeBuscar(q)) return { rifas: await repo.rifas(filtro) };
  const lugar = filtro.municipio ? { municipio: filtro.municipio } : {};
  const [rifas, hallazgo] = await Promise.all([repo.rifas(filtro), repo.buscar(q, { exacto, ...lugar }).catch(() => undefined)]);
  if (!hallazgo) return { rifas };
  if (hallazgo.corregido) return { hallazgo, rifas: await repo.rifas({ ...filtro, busqueda: hallazgo.corregido }) };
  const ids = hallazgo.parecidas?.rifas.map((r) => r.id) ?? [];
  if (!ids.length) return { rifas, hallazgo };
  const todas = await repo.rifas(lugar).catch((): Rifa[] => []);
  return { rifas, hallazgo, parecidas: ids.flatMap((id) => todas.find((r) => r.id === id) ?? []) };
}

export const esSinConexion = (e: unknown): boolean => e instanceof ErrorDatos && e.codigo === 'sin_conexion';

const PRIMEROS = 4;

export function SeccionRifadores({ titulo, rifadores, total, q, alSeguir }: { titulo: string; rifadores: RifadorHallado[]; total: number; q: string; alSeguir: (id: string, si: boolean) => void }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const [todos, setTodos] = useState(false);
  const [mas, setMas] = useState<{ de: string; items: RifadorHallado[]; pagina: number }>({ de: q, items: [], pagina: 1 });
  const [pidiendo, setPidiendo] = useState(false);
  // Otra búsqueda: se empieza de nuevo.
  if (mas.de !== q) {
    setMas({ de: q, items: [], pagina: 1 });
    setTodos(false);
  }
  const lista = [...rifadores, ...mas.items.filter((x) => !rifadores.some((r) => r.id === x.id))];
  const vistos = todos ? lista : lista.slice(0, PRIMEROS);
  const verMas = async () => {
    if (!todos) return setTodos(true);
    setPidiendo(true);
    try {
      const h = await repo.buscar(q, { solo: 'rifadores', exacto: true, pagina: mas.pagina + 1 });
      setMas((m) => (m.de === q ? { ...m, pagina: m.pagina + 1, items: [...m.items, ...h.rifadores.items] } : m));
    } catch {
      // Se queda el botón: puede volver a tocarlo.
    } finally {
      setPidiendo(false);
    }
  };
  const seguir = (id: string, si: boolean) => {
    alSeguir(id, si);
    setMas((m) => ({ ...m, items: m.items.map((r) => (r.id === id ? { ...r, loSigo: si } : r)) }));
  };
  return (
    <section className="cw-bq-rifadores">
      <h2 className="cw-bq-h2">{titulo}</h2>
      <ul>
        {vistos.map((r) => (
          <TarjetaRifador key={r.id} r={r} alSeguir={seguir} />
        ))}
      </ul>
      {vistos.length < total && (
        <button type="button" className="cl-enlace" disabled={pidiendo} onClick={() => void verMas()}>
          {t('Ver más rifadores')}
        </button>
      )}
    </section>
  );
}

export function Corregido({ corregido, q }: { corregido: string; q: string }) {
  const { t } = useIdioma();
  return (
    <div className="cw-bq-corregido">
      <NotaCorregido corregido={corregido} />
      <Link className="cl-enlace" href={hrefResultados(q, true)}>
        {`${t('Buscar')} «${q}» ${t('tal como está')}`}
      </Link>
    </div>
  );
}

/** La página sin conexión: lo último que cargó. */
export function ResultadosSinConexion({ q, alReintentar }: { q: string; alReintentar: () => void }) {
  const { t } = useIdioma();
  const { palabras, rifas, rifadores } = useRepositorio().buscarEnLoCargado(q);
  return (
    <div className="cw-bq-sin-red">
      <NotaSinConexion />
      {rifas.total + rifadores.total === 0 && (
        <div className="cw-bq-nada">
          <h2>{`${t('No encontramos')} «${q}»`}</h2>
          <p>{t('No está en lo último que cargó en este navegador.')}</p>
        </div>
      )}
      {rifadores.items.length > 0 && (
        <GrupoBuscar titulo={t('Rifadores')}>
          <Lista>
            {rifadores.items.map((r) => (
              <FilaRifador key={r.id} r={r} palabras={palabras} />
            ))}
          </Lista>
        </GrupoBuscar>
      )}
      {rifas.items.length > 0 && (
        <GrupoBuscar titulo={t('Rifas')}>
          <Lista>
            {rifas.items.map((r) => (
              <FilaRifa key={r.id} r={r} palabras={palabras} />
            ))}
          </Lista>
        </GrupoBuscar>
      )}
      <button type="button" className="cl-btn cl-btn--secundario" onClick={alReintentar}>
        {t('Volver a intentar')}
      </button>
    </div>
  );
}
