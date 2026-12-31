'use client';

/**
 * El buscador de arriba: rifas por nombre o código, un número de boleto en las rifas en venta, o la conversación con un comprador.
 * Los resultados bajan en un menú; con flecha abajo se pasa a ellos y Escape los cierra. Solo muestra el alias de quien compra.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { formatearBoleto, type Conversacion, type EstadoNumero, type Rifa } from '@clover/datos-rifadores';
import { Buscador, Icono, useIdioma } from '@clover/ui-web';
import type { PremioConFoto } from '@/datos/fotos';
import { useRepositorio } from '@/datos/proveedor';
import { Av } from '../f7m/comun';
import { MiniaturaPremio } from '../kit/miniatura';
import { rutaDeRifa } from '../f4/rutas';

const plano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

interface Hallazgo {
  id: string;
  icono: 'rifas' | 'boleto' | 'mensajes';
  titulo: string;
  apoyo: string;
  href: string;
  /** De qué premio o persona es: su foto va en vez del ícono. */
  premio?: PremioConFoto;
  persona?: { alias: string; foto?: string | undefined };
}

const cifrasDe = (boletos: number) => String(boletos - 1).length;
const enVenta = (r: Rifa) => ['En venta', 'Ventas cerradas', 'Sorteada', 'Ganador no vendido'].includes(r.estado);

/** Lo que coincide con `q`: hasta 4 rifas, el número en cada rifa y hasta 4 conversaciones. */
async function buscar(q: string, datos: { rifas: Rifa[]; conversaciones: Conversacion[] }, numero: (rifa: string, n: number) => Promise<{ estado: EstadoNumero; comprador?: string }>): Promise<Hallazgo[]> {
  const t = plano(q);
  const rifas: Hallazgo[] = datos.rifas
    .filter((r) => plano(r.titulo).includes(t) || plano(r.id).includes(t))
    .slice(0, 4)
    .map((r) => ({ id: `r-${r.id}`, icono: 'rifas', titulo: r.titulo, apoyo: `${r.estado} · ${r.id}`, href: rutaDeRifa(r), premio: r.premio }));
  const limpio = q.replace(/[.\s]/g, '');
  const n = /^\d{1,6}$/.test(limpio) ? Number(limpio) : null;
  const numeros: Hallazgo[] =
    n === null
      ? []
      : (
          await Promise.all(
            datos.rifas
              .filter((r) => enVenta(r) && n < r.boletos)
              .map(async (r): Promise<Hallazgo | null> => {
                try {
                  const x = await numero(r.id, n);
                  return {
                    id: `n-${r.id}`,
                    icono: 'boleto',
                    titulo: `${formatearBoleto(n, cifrasDe(r.boletos))} · ${x.estado}`,
                    apoyo: x.comprador ? `${x.comprador} · ${r.titulo}` : r.titulo,
                    href: rutaDeRifa(r),
                    premio: r.premio,
                  };
                } catch {
                  return null;
                }
              }),
          )
        ).filter((x) => x !== null);
  const personas: Hallazgo[] = datos.conversaciones
    .filter((c) => c.tipo === 'comprador' && plano(c.titulo).includes(t))
    .slice(0, 4)
    .map((c) => ({ id: `c-${c.id}`, icono: 'mensajes', titulo: c.titulo, apoyo: c.ultimo, href: `/mensajes/${c.id}`, persona: { alias: c.titulo, foto: c.foto } }));
  return [...numeros, ...rifas, ...personas];
}

/** En tableta el campo mide 300: la ayuda va más corta. */
const TABLETA = '(max-width: 1023px)';
function useTableta() {
  return useSyncExternalStore(
    (avisar) => {
      const m = window.matchMedia?.(TABLETA);
      m?.addEventListener?.('change', avisar);
      return () => m?.removeEventListener?.('change', avisar);
    },
    () => window.matchMedia?.(TABLETA).matches ?? false,
    () => false,
  );
}

type Resultado = { q: string; estado: 'listo'; lista: Hallazgo[] } | { q: string; estado: 'error' };

export function BuscadorRifador() {
  const repo = useRepositorio();
  const router = useRouter();
  const id = useId();
  const tableta = useTableta();
  const { t } = useIdioma();
  const [valor, setValor] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const q = valor.trim();

  useEffect(() => {
    if (!q) return;
    let vivo = true;
    // Se espera a que la persona pare de escribir.
    const espera = window.setTimeout(() => {
      Promise.all([repo.listarRifas(), repo.listarConversaciones()])
        .then(([rifas, conversaciones]) => buscar(q, { rifas, conversaciones }, (r, n) => repo.obtenerNumero(r, n)))
        .then(
          (lista) => vivo && setResultado({ q, estado: 'listo', lista }),
          () => vivo && setResultado({ q, estado: 'error' }),
        );
    }, 220);
    return () => {
      vivo = false;
      window.clearTimeout(espera);
    };
  }, [q, repo]);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: Event) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('focusin', fuera);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('focusin', fuera);
    };
  }, [abierto]);

  const actual = resultado?.q === q ? resultado : null;
  const lista = actual?.estado === 'listo' ? actual.lista : [];
  const cerrar = () => {
    setAbierto(false);
    setValor('');
  };
  const mover = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && abierto) {
      e.stopPropagation();
      setAbierto(false);
      caja.current?.querySelector('input')?.focus();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const paradas = Array.from(caja.current?.querySelectorAll<HTMLElement>('input, .rw-pop__fila') ?? []);
    const i = paradas.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    paradas[Math.min(Math.max(i + (e.key === 'ArrowDown' ? 1 : -1), 0), paradas.length - 1)]?.focus();
  };

  return (
    <div ref={caja} className="rw-sup__buscador" onKeyDown={mover}>
      <Buscador
        etiqueta={t('Busca una rifa, un número o un comprador')}
        {...(tableta ? { ayuda: t('Rifa, número o comprador') } : {})}
        valor={valor}
        alCambiar={(v) => {
          setValor(v);
          setAbierto(v.trim() !== '');
        }}
        alBuscar={() => {
          const primero = lista[0];
          if (!primero) return;
          cerrar();
          router.push(primero.href);
        }}
      />
      <span className="cl-solo-lector" role="status">
        {abierto && actual ? (actual.estado === 'error' ? 'No pudimos buscar' : lista.length === 0 ? 'Sin resultados' : `${lista.length} ${lista.length === 1 ? 'resultado' : 'resultados'}`) : ''}
      </span>
      {abierto && q ? (
        <div id={id} role="group" aria-label="Resultados" className="rw-pop rw-pop--izquierda rw-pop--420">
          {!actual ? (
            <p className="rw-pop__nota">Buscando…</p>
          ) : actual.estado === 'error' ? (
            <p className="rw-pop__nota">No pudimos buscar. Revisa tu conexión e intenta de nuevo.</p>
          ) : lista.length === 0 ? (
            <p className="rw-pop__nota">No encontramos «{q}». Prueba con el nombre de la rifa, un número o un alias.</p>
          ) : (
            lista.map((h) => (
              <Link key={h.id} className="rw-pop__fila" href={h.href} onClick={cerrar}>
                {h.persona ? (
                  <Av alias={h.persona.alias} foto={h.persona.foto} lado={44} />
                ) : h.premio?.fotosRef?.length ? (
                  <MiniaturaPremio premio={h.premio} className="rw-mini--40" />
                ) : (
                  <span className="rw-pop__icono">
                    <Icono nombre={h.icono} tamano={20} />
                  </span>
                )}
                <span className="rw-pop__texto">
                  <b>{h.titulo}</b>
                  <small>{h.apoyo}</small>
                </span>
              </Link>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
