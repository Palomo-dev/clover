'use client';

/** Historial · Rifas: tu reputación, lo que está en venta y las anteriores, con todo lo de cada una en un diálogo. */
import Link from 'next/link';
import { useMemo, useState, type CSSProperties } from 'react';
import { formatearCantidad, formatearFecha, loteria, type Cumplimiento, type Rifa, type RifaPasada, type Rifador } from '@clover/datos-rifadores';
import { Boton, Buscador, Chip, Chips, Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo, EstadoCentrado, MiniaturaPremio, type TonoMiniatura } from '@/locales/kit';
import { porcentajeVendido, resumenPasada, rutaVista, textoBoletos, textoGanador, ventasDe, type DatosHistorial } from './datos';

const TONOS: readonly TonoMiniatura[] = ['trebol', 'tinta', 'pino', 'menta'];

const deCuantos = (c: Cumplimiento | undefined, extra = 0) => (c ? `${formatearCantidad(c.cuantos + extra)} de ${formatearCantidad(c.total + extra)}` : null);

export function Reputacion({ rifador, extra }: { rifador: Rifador; extra: number }) {
  // Sin entregas ni reclamos no hay nada que contar: «—», nunca «0 de 0».
  const escena = useRepositorio().origen === 'ejemplo';
  const nuevo = rifador.rifasRealizadas === 0;
  const cifras: { nombre: string; valor: string | null }[] = [
    { nombre: 'Rifas realizadas', valor: formatearCantidad(rifador.rifasRealizadas) },
    { nombre: 'Premios entregados', valor: formatearCantidad(rifador.premiosEntregados) },
    { nombre: 'Entregas a tiempo', valor: nuevo ? null : deCuantos(rifador.entregasATiempo, escena ? extra : 0) },
    { nombre: 'Reclamos resueltos', valor: nuevo ? null : deCuantos(rifador.reclamosResueltos) },
  ];
  return (
    <section className="rw-tarjeta rw-his-rep" aria-label="Tu reputación">
      <h2>Tu reputación</h2>
      <dl>
        {cifras.map((c) => (
          <div key={c.nombre}>
            <dt>{c.nombre}</dt>
            <dd>
              {c.valor ?? (
                <span role="img" aria-label={`${c.nombre}: sin dato`}>
                  —
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p>Son hechos que Clover comprueba, y así te ven en tu perfil. A tiempo es entregar en los 30 días siguientes al sorteo. No hay calificaciones con estrellas.</p>
    </section>
  );
}

function FilaViva({ r }: { r: Rifa }) {
  const pct = porcentajeVendido(r.vendidos, r.boletos);
  return (
    <li>
      <Link className="rw-his-fila" href={`/rifas/${r.id}`} aria-label={`Abrir ${r.titulo}, en venta. Sorteo ${formatearFecha(r.fechaSorteo)}. ${formatearCantidad(r.vendidos)} de ${formatearCantidad(r.boletos)} vendidos`}>
        <MiniaturaPremio premio={r.premio} tono="pino" />
        <span>
          <b>{r.titulo}</b>
          <small>
            Sorteo {formatearFecha(r.fechaSorteo)}
            {r.tipoSorteo === 'aleatorio' ? '' : ` · ${loteria(r.loteria).nombre}`}
          </small>
          <small>
            {formatearCantidad(r.vendidos)} de {formatearCantidad(r.boletos)} boletos
          </small>
          <strong>{ventasDe(r)}</strong>
          <span className="cl-progreso">
            <span className="cl-progreso__barra">
              <span style={{ '--valor': `${pct}%` } as CSSProperties} />
            </span>
          </span>
        </span>
        <Icono nombre="adelante" tamano={20} />
      </Link>
    </li>
  );
}

export function ListaPasadas({ rifas, desde = 0, alAbrir }: { rifas: readonly RifaPasada[]; desde?: number; alAbrir: (r: RifaPasada) => void }) {
  return (
    <ul className="rw-tarjeta rw-his-lista">
      {rifas.map((r, i) => (
        <li key={r.id}>
          <button type="button" className="rw-his-fila" onClick={() => alAbrir(r)} aria-label={`Ver el detalle de ${r.titulo}`}>
            <MiniaturaPremio premio={{ categoria: r.titulo, fotosRef: r.fotosRef }} tono={TONOS[(i + desde) % TONOS.length] ?? 'menta'} />
            <span>
              <b>{r.titulo}</b>
              <small>{resumenPasada(r)}</small>
              <strong>{ventasDe(r)}</strong>
            </span>
            <Icono nombre="adelante" tamano={20} />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function DetallePasada({ rifa: r, d, alCerrar }: { rifa: RifaPasada | null; d: DatosHistorial; alCerrar: () => void }) {
  if (!r) return null;
  const pct = porcentajeVendido(r.vendidos, r.boletos);
  const filas: [string, string][] = [
    ['Vendiste', ventasDe(r).replace(' vendidos', '')],
    ['Boletos', textoBoletos(r)],
    ['Sorteo', r.fechaSorteo ? `${formatearFecha(r.fechaSorteo)} · ${loteria(r.loteria).nombre}` : (r.sorteoTexto ?? 'Sin fecha')],
    ['Ganó', textoGanador(r, d.reglas)],
    ['Premio entregado', r.entregado ? formatearFecha(r.entregado) : 'Pendiente'],
    ['Estado', r.estado],
  ];
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={r.titulo}
      pie={
        <Boton href={`/rifas/${r.id}?estado=lectura`} comoEnlace={Link}>
          Abrir la rifa
        </Boton>
      }
    >
      <div className="rw-his-vendidos">
        <p>
          <b>
            {formatearCantidad(r.vendidos)} de {formatearCantidad(r.boletos)}
          </b>{' '}
          vendidos
        </p>
        <span className="cl-progreso__barra" role="img" aria-label={`${pct} % vendido`}>
          <span style={{ '--valor': `${pct}%` } as CSSProperties} />
        </span>
      </div>
      <dl className="rw-his-datos">
        {filas.map(([t, v]) => (
          <div key={t}>
            <dt>{t}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h3 className="rw-his-sub">Documentos</h3>
      <ul className="rw-his-docs">
        {['Acta de entrega', 'Liquidación'].map((t) => (
          <li key={t}>
            <Link href={rutaVista('visor', { doc: `${t} · ${r.titulo}` })} aria-label={`Ver ${t.toLowerCase()} de ${r.titulo}`}>
              <Icono nombre={t === 'Liquidación' ? 'finanzas' : 'firma'} tamano={20} />
              {t}
              <Icono nombre="adelante" tamano={20} />
            </Link>
          </li>
        ))}
      </ul>
    </Dialogo>
  );
}

/** Lo que se ve en la pestaña Rifas, a la derecha de la reputación. */
export function SeccionRifas({ d, abrirPrimera }: { d: DatosHistorial; abrirPrimera?: boolean }) {
  const [abierta, setAbierta] = useState<RifaPasada | null>(abrirPrimera ? (d.historial[0] ?? null) : null);
  const enVenta = d.rifas.filter((r) => r.estado === 'En venta');
  return (
    <>
      <section aria-labelledby="his-venta">
        <h2 className="rw-his-titulo" id="his-venta">
          En venta
        </h2>
        {enVenta.length > 0 ? (
          <ul className="rw-tarjeta rw-his-lista">
            {enVenta.map((r) => (
              <FilaViva key={r.id} r={r} />
            ))}
          </ul>
        ) : (
          <>
            <p className="rw-his-nota">No tienes rifas en venta.</p>
            <Boton href="/crear/premio" comoEnlace={Link}>
              Crear una rifa
            </Boton>
          </>
        )}
      </section>
      <section aria-labelledby="his-antes">
        <h2 className="rw-his-titulo" id="his-antes">
          Rifas anteriores
        </h2>
        {d.historial.length > 0 ? (
          <>
            <ListaPasadas rifas={d.historial.slice(0, 3)} alAbrir={setAbierta} />
            {d.historial.length > 3 && (
              <Boton variante="secundario" bloque href={rutaVista('todas')} comoEnlace={Link} className="rw-his-todas">
                Ver todas las anteriores
              </Boton>
            )}
          </>
        ) : (
          <p className="rw-his-nota">Aquí verás cada rifa cuando entregues el premio.</p>
        )}
      </section>
      <DetallePasada rifa={abierta} d={d} alCerrar={() => setAbierta(null)} />
    </>
  );
}

/** Todas las anteriores, con buscador y filtro por año. */
export function TodasLasRifas({ d }: { d: DatosHistorial }) {
  const [texto, setTexto] = useState('');
  const [anio, setAnio] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<RifaPasada | null>(null);
  const { historial, rifador } = d;
  const anios = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const r of historial) if (r.fechaSorteo) cuenta.set(r.fechaSorteo.slice(0, 4), (cuenta.get(r.fechaSorteo.slice(0, 4)) ?? 0) + 1);
    return [...cuenta].sort((a, b) => b[0].localeCompare(a[0]));
  }, [historial]);
  const busca = texto.trim().toLowerCase();
  const lista = historial.filter((r) => (!anio || r.fechaSorteo.startsWith(anio)) && r.titulo.toLowerCase().includes(busca));
  const limpiar = () => {
    setTexto('');
    setAnio(null);
  };
  return (
    <div className="rw-his-ancho">
      <div className="rw-his-filtros">
        <Chips etiqueta="Filtrar por año">
          <Chip seleccionado={!anio} alPresionar={() => setAnio(null)}>
            Todas · {formatearCantidad(historial.length)}
          </Chip>
          {anios.map(([a, n]) => (
            <Chip key={a} seleccionado={anio === a} alPresionar={() => setAnio(a)}>
              {a} · {formatearCantidad(n)}
            </Chip>
          ))}
        </Chips>
        <Buscador valor={texto} alCambiar={setTexto} etiqueta="Buscar una rifa" />
      </div>
      {lista.length > 0 ? (
        <>
          <ListaPasadas rifas={lista} alAbrir={setAbierta} />
          <p className="rw-his-nota rw-his-nota--centro" role="status">
            {formatearCantidad(lista.length)} de {formatearCantidad(Math.max(rifador.rifasRealizadas, historial.length))} rifas. Elige una para ver sus ventas, su sorteo y la entrega.
          </p>
        </>
      ) : (
        <EstadoCentrado
          nivel={2}
          titulo={busca ? `No encontramos «${texto.trim()}»` : 'No hay rifas de ese año'}
          texto="Prueba con otra palabra o con otro año."
          acciones={<Boton onClick={limpiar}>Quitar filtros</Boton>}
        />
      )}
      <DetallePasada rifa={abierta} d={d} alCerrar={() => setAbierta(null)} />
    </div>
  );
}

export function VacioRifas() {
  return (
    <EstadoCentrado
      nivel={2}
      icono="rifas"
      titulo="Aquí vas a ver tus rifas"
      texto="Cuando termines la primera, guardamos lo que vendiste, el sorteo y la entrega."
      acciones={
        <Boton href="/crear/premio" comoEnlace={Link}>
          Crear una rifa
        </Boton>
      }
    />
  );
}

