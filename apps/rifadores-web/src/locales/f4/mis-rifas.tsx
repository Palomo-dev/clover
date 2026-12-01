'use client';

/**
 * Mis rifas (raíz sin código, sin mesa): las rifas del rifador agrupadas por estado, en el estilo de R6,
 * y las rifas anteriores del historial. Cada fila lleva a la pantalla de su estado (rutaDeRifa).
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria,
  tamanoDe,
  type EstadoRifa,
  type Rifa,
  type RifaPasada,
  type TamanoRifa,
} from '@clover/datos-rifadores';
import { useDatos } from '@/datos/proveedor';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { rutaDeRifa } from './rutas';

const ORDEN: EstadoRifa[] = ['En venta', 'Con observaciones', 'En revisión', 'Radicada', 'Autorizada', 'Ventas cerradas', 'Sorteada', 'Premio entregado', 'Liquidada'];
const EN_REVISION = new Set<EstadoRifa>(['En revisión', 'Con observaciones', 'Radicada', 'Autorizada']);

function claseEtiqueta(estado: EstadoRifa): string {
  if (estado === 'En venta') return 'cl-etiqueta--activa';
  if (estado === 'Con observaciones') return 'cl-etiqueta--alerta';
  if (estado === 'Autorizada' || estado === 'Liquidada') return 'cl-etiqueta--exito';
  if (EN_REVISION.has(estado)) return 'cl-etiqueta--pendiente';
  return 'cl-etiqueta--neutra';
}

function cifrasDe(boletos: number, tamanos: readonly TamanoRifa[]): number {
  try {
    return tamanoDe(boletos, tamanos).cifras;
  } catch {
    return 4;
  }
}

function Fila({ href, etiqueta, estado, titulo, children }: { href: string; etiqueta: string; estado: EstadoRifa; titulo: string; children: ReactNode }) {
  return (
    <Link className="w4-rifa-r r4-fila-rifa" href={href}>
      <div className="cl-foto">
        <Icono nombre="premio" tamano={32} />
      </div>
      <div className="w4-pila-6">
        <span className={`cl-etiqueta ${claseEtiqueta(estado)}`} style={{ alignSelf: 'flex-start' }}>
          {etiqueta}
        </span>
        <h3 className="w4-rifa-h__nombre">{titulo}</h3>
        {children}
      </div>
      <Icono nombre="adelante" tamano={20} />
    </Link>
  );
}

function FilaRifa({ rifa }: { rifa: Rifa }) {
  const pct = Math.round((rifa.vendidos * 100) / rifa.boletos);
  const sorteo = `Sorteo ${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}`;
  return (
    <Fila href={rutaDeRifa(rifa)} etiqueta={rifa.estado} estado={rifa.estado} titulo={rifa.titulo}>
      {EN_REVISION.has(rifa.estado) ? (
        <p className="cl-dato cl-texto-2">Enviada a revisión el {formatearFecha(rifa.enviada ?? rifa.creada)}</p>
      ) : (
        <>
          <p className="cl-dato cl-texto-2">{sorteo}</p>
          <p className="w4-pie cl-texto-2">{loteria(rifa.loteria).nombre}</p>
        </>
      )}
      {rifa.estado === 'En venta' ? (
        <div className="w4-pila-6 r4-avance">
          <div className="cl-progreso">
            <div className="cl-progreso__barra" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Boletos vendidos de ${rifa.titulo}`}>
              <span style={{ ['--valor' as string]: `${pct}%` }} />
            </div>
          </div>
          <p className="cl-dato">
            {formatearCantidad(rifa.vendidos)} de {formatearCantidad(rifa.boletos)} boletos · {pct} % · {formatearPesos(rifa.vendidos * rifa.precio)}
          </p>
        </div>
      ) : null}
    </Fila>
  );
}

function FilaPasada({ r, tamanos }: { r: RifaPasada; tamanos: readonly TamanoRifa[] }) {
  return (
    <Fila href="/historial" etiqueta={r.estado} estado={r.estado} titulo={r.titulo}>
      <p className="cl-dato cl-texto-2">Sorteo {formatearFecha(r.fechaSorteo)}</p>
      <p className="w4-pie cl-texto-2">{loteria(r.loteria).nombre}</p>
      <p className="w4-pie cl-texto-2">
        <span className="w4-n">{formatearCantidad(r.vendidos)}</span> de <span className="w4-n">{formatearCantidad(r.boletos)}</span> boletos · Boleto ganador{' '}
        <span className="w4-n">{formatearBoleto(r.boletoGanador, cifrasDe(r.boletos, tamanos))}</span> · Premio entregado{' '}
        <span className="w4-n">{formatearFecha(r.entregado)}</span>
      </p>
    </Fila>
  );
}

export function MisRifas() {
  const datos = useDatos(async (r) => {
    const [rifas, historial, reglas] = await Promise.all([r.listarRifas(), r.listarHistorial(), r.obtenerReglas()]);
    return { rifas, historial, tamanos: reglas.tamanos };
  }, []);

  let contenido: ReactNode;
  if (datos.estado === 'cargando') contenido = <Cargando texto="Cargando tus rifas…" />;
  else if (datos.estado === 'error') contenido = <ErrorCarga titulo="No pudimos cargar tus rifas." reintentar={datos.recargar} />;
  else {
    const { rifas, historial, tamanos } = datos.datos;
    const grupos = ORDEN.map((estado) => ({ estado, lista: rifas.filter((x) => x.estado === estado) })).filter((g) => g.lista.length > 0);
    contenido = (
      <div className="w-reticula">
        <div className="w-c8 r4-mis-rifas">
          {grupos.length === 0 ? (
            <section className="w4-vacio-rifas r4-vacio-rifas" aria-label="Rifas">
              <div className="cl-estado">
                <span className="cl-icono-caja cl-icono-caja--l">
                  <Icono nombre="premio" tamano={32} />
                </span>
                <h2 className="cl-estado__titulo">Aún no tienes rifas</h2>
                <p className="cl-estado__texto">Te guiamos paso a paso: premio, boletos, sorteo, evidencias y póliza. La revisamos contigo antes de publicarla.</p>
                <Link className="cl-btn" href="/crear/premio">
                  Crear rifa
                </Link>
              </div>
            </section>
          ) : (
            grupos.map((g) => (
              <section key={g.estado} aria-label={g.estado}>
                <div className="w4-seccion-cab">
                  <h2 className="cl-h3">{g.estado}</h2>
                  <span className="w4-n">{g.lista.length}</span>
                </div>
                <div className="w4-pila-16">
                  {g.lista.map((rifa) => (
                    <FilaRifa key={rifa.id} rifa={rifa} />
                  ))}
                </div>
              </section>
            ))
          )}

          {historial.length > 0 ? (
            <section aria-label="Rifas anteriores">
              <div className="w4-seccion-cab">
                <h2 className="cl-h3">Rifas anteriores</h2>
                <span className="w4-n">{historial.length}</span>
                <Link className="w4-enlace w4-seccion-cab__fin" href="/historial">
                  Historial y cuenta
                </Link>
              </div>
              <div className="w4-pila-16">
                {historial.map((r) => (
                  <FilaPasada key={r.id} r={r} tamanos={tamanos} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <MarcoEscritorio activo="rifas" titulo="Mis rifas">
      {contenido}
    </MarcoEscritorio>
  );
}
