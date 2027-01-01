'use client';

/** Marco de la revisión de una rifa: lo comparten R13 y la corrección que se pide desde ahí. */
import type { ReactNode } from 'react';
import { formatearCantidad, formatearFecha, formatearPesos, type Rifa } from '@clover/datos-rifadores';
import { Etiqueta, type TonoEtiqueta } from '@clover/ui-web';
import { Cargando, Esqueleto, EsqueletoLista, EstadoErrorCarga, Migas, MiniaturaPremio, useCelular } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { MosaicoCombo } from './combo-piezas';
import { dondeCombo } from './combo-lugar';
import { sinCortar } from './comun';
import { EsperaCelular, FallaCelular } from './r13-celular';

export function MarcoRevision({
  rifa,
  estado,
  atras = '/rifas',
  titulo = 'Tu rifa',
  acciones,
  capas,
  corrige,
  children,
}: {
  rifa: Rifa;
  estado: { tono: TonoEtiqueta; texto: string };
  atras?: string;
  /** Título de la cabecera de celular. */
  titulo?: string;
  acciones?: ReactNode;
  capas?: ReactNode;
  /** La corrección: en celular la rifa no se repite arriba. */
  corrige?: boolean;
  children: ReactNode;
}) {
  return (
    <Marco activo="rifas" celular={{ titulo, atras, ...(acciones ? { acciones } : {}) }} capas={capas}>
      <div className={`rw-r${corrige ? ' rw-r--corrige' : ''}`}>
        <div className="rw-solo-escritorio">
          <Migas pasos={[{ texto: 'Mis rifas', href: '/rifas' }, ...(atras === '/rifas' ? [] : [{ texto: rifa.titulo, href: atras }]), { texto: atras === '/rifas' ? rifa.titulo : titulo }]} />
        </div>
        <header className="rw-r-cabeza">
          {rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} className="rw-r-cabeza__foto" /> : <MiniaturaPremio premio={rifa.premio} className="rw-r-cabeza__foto" />}
          <div className="rw-r-cabeza__texto">
            <h1>{rifa.titulo}</h1>
            <p>
              <span>{sinCortar(`${formatearCantidad(rifa.boletos)} boletos a ${formatearPesos(rifa.precio)}`)}</span>
              {rifa.combo ? <span>{dondeCombo(rifa)}</span> : null}
              <span>Sortea el {formatearFecha(rifa.fechaSorteo)}</span>
            </p>
          </div>
          <Etiqueta tono={estado.tono}>{estado.texto}</Etiqueta>
          {acciones ? <div className="rw-solo-escritorio">{acciones}</div> : null}
        </header>
        {children}
      </div>
    </Marco>
  );
}

export function RevisionCargando({ titulo = 'Tu rifa' }: { titulo?: string }) {
  if (useCelular()) return <EsperaCelular titulo={titulo} />;
  return (
    <Marco activo="rifas" celular={{ titulo, atras: '/rifas' }}>
      <Cargando etiqueta="Cargando el estado de la revisión">
        <div className="rw-r">
          <div className="rw-r-cabeza">
            <span className="cl-esqueleto rw-r-cabeza__foto" />
            <div className="rw-r-cabeza__texto">
              <Esqueleto ancho="50%" alto={32} />
              <Esqueleto ancho="35%" alto={16} />
            </div>
          </div>
          <span className="cl-esqueleto rw-r-esq" />
          <EsqueletoLista filas={4} />
        </div>
      </Cargando>
    </Marco>
  );
}

export function RevisionError({ reintentar, titulo = 'Tu rifa' }: { reintentar: () => void; titulo?: string }) {
  if (useCelular()) return <FallaCelular titulo={titulo} reintentar={reintentar} />;
  return (
    <Marco activo="rifas" celular={{ titulo, atras: '/rifas' }}>
      <EstadoErrorCarga nivel={1} titulo="No pudimos abrir tu rifa" alReintentar={reintentar} />
    </Marco>
  );
}

/** La tarjeta «Qué corregir», con lo que escribió el equipo. */
export function textoObservacion(rifa: Rifa): { texto: string; fecha: string | null } {
  const obs = [...rifa.linea].reverse().find((h) => h.estado === 'Con observaciones');
  const nota = obs?.nota?.trim().replace(/\.$/, '');
  // El consejo del PDF solo sirve para la factura; en las demás manda lo que escribió el equipo.
  const observada = rifa.evidencias.find((e) => e.estado === 'Por corregir')?.id ?? 'factura';
  const consejo = observada === 'factura' ? 'Sube el PDF original que te dio el vendedor, completo y legible.' : '';
  return { texto: [nota ? `${nota}.` : '', consejo].filter(Boolean).join(' '), fecha: obs ? formatearFecha(obs.fecha) : null };
}
