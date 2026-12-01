'use client';

/**
 * Flujo 6 · piezas comunes de R14 a R18: franja de datos legales, título con etiqueta,
 * pasos de la línea de tiempo, bloque «Cómo se elige al ganador», aviso breve (toast) y ayudas.
 */
import { useParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria,
  textoAyudaSorteo,
  type Conversacion,
  type Rifa,
  type TamanoRifa,
} from '@clover/datos-rifadores';
import { Icono } from '@/locales/icono';

/** Id de la rifa de la ruta `/rifas/[id]/…`. */
export function useRifaId(): string {
  const p = useParams<{ id: string }>();
  const id = p?.id;
  return decodeURIComponent(Array.isArray(id) ? (id[0] ?? '') : (id ?? ''));
}

/** «Mis rifas / Moto Yamaha MT-03 2027». */
export function migasRifa(rifa?: Rifa | null): string {
  return rifa ? `Mis rifas / ${rifa.titulo}` : 'Mis rifas';
}

/** Título de la cabecera con su etiqueta de estado al lado (va dentro del `<h1>` del marco). */
export function TituloConEtiqueta({ titulo, etiqueta }: { titulo: ReactNode; etiqueta?: ReactNode }) {
  return (
    <span className="w6-titulo r6-titulo">
      <span className="r6-titulo__texto">{titulo}</span>
      {etiqueta}
    </span>
  );
}

export function EtiquetaContorno({ children }: { children: ReactNode }) {
  return <span className="cl-etiqueta w6-contorno">{children}</span>;
}

/** Franja de datos legales bajo la cabecera (rweb/f6.md, convenciones). */
export function FranjaLegal({ rifa, extra }: { rifa: Rifa; extra?: ReactNode }) {
  return (
    <div className="w6-franja r6-franja" role="group" aria-label="Datos legales de la rifa">
      <Icono nombre="fecha" tamano={16} />
      <span>
        Sorteo <span className="w6-mono">{formatearFecha(rifa.fechaSorteo)} · {rifa.horaSorteo}</span>
      </span>
      <i aria-hidden="true">·</i>
      <span>{loteria(rifa.loteria).nombre}</span>
      <i aria-hidden="true">·</i>
      <span>
        Boleto <span className="w6-mono">{formatearPesos(rifa.precio)}</span>
      </span>
      <i aria-hidden="true">·</i>
      <span>
        <span className="w6-mono">{formatearCantidad(rifa.boletos)}</span> boletos
      </span>
      {rifa.autorizacion ? (
        <>
          <i aria-hidden="true">·</i>
          <span className="w6-mono">{rifa.autorizacion}</span>
        </>
      ) : null}
      {extra ? (
        <>
          <i aria-hidden="true">·</i>
          {extra}
        </>
      ) : null}
    </div>
  );
}

export type EstadoPaso = 'hecho' | 'actual' | 'pendiente';

/** Un paso de `cl-pasos`. `envuelto` agrupa título, fecha y texto en un `<div>` (R17). */
export function Paso({ estado, n, titulo, fecha, texto, envuelto }: { estado: EstadoPaso; n: number; titulo: ReactNode; fecha?: ReactNode; texto?: ReactNode; envuelto?: boolean }) {
  const marca = estado === 'hecho' ? <Icono nombre="check" tamano={16} /> : n;
  const cuerpo = (
    <>
      <p className="cl-paso__titulo">{titulo}</p>
      {envuelto ? (fecha ? <p className="cl-paso__fecha">{fecha}</p> : null) : <p className="cl-paso__fecha">{fecha}</p>}
      {texto ? <p className="cl-paso__texto">{texto}</p> : null}
    </>
  );
  return (
    <li className={`cl-paso is-${estado}`} {...(estado === 'actual' ? { 'aria-current': 'step' as const } : {})}>
      <span className="cl-paso__marca" aria-label={estado === 'hecho' ? 'Hecho' : estado === 'actual' ? 'En curso' : 'Pendiente'}>
        {marca}
      </span>
      {envuelto ? <div>{cuerpo}</div> : cuerpo}
    </li>
  );
}

/** Bloque fijo «Cómo se elige al ganador» (R15). */
export function ComoSeElige({ rifa, tamano, compacto }: { rifa: Rifa; tamano: TamanoRifa; compacto?: boolean }) {
  const lot = loteria(rifa.loteria).nombre;
  const ayuda = textoAyudaSorteo(tamano, rifa.loteria, formatearFecha(rifa.fechaSorteo));
  const fecha = formatearFecha(rifa.fechaSorteo);
  const [antes, despues] = ayuda.split(fecha);
  return (
    <section className="w6-bloque-ayuda" aria-label="Cómo se elige al ganador" style={compacto ? { padding: '16px 20px' } : undefined}>
      <span className="cl-icono-caja">
        <Icono nombre="sorteo" />
      </span>
      <div className="w-pila-2">
        <p style={{ fontWeight: 600 }}>Cómo se elige al ganador</p>
        <p className="w6-pie" style={{ color: 'var(--cl-texto)' }}>
          {antes}
          <span className="w6-mono">{fecha}</span>
          {despues}
        </p>
        <p className="w6-pie">Si el número ganador no se vendió, el premio se sortea de nuevo entre los boletos vendidos con el siguiente sorteo de la {lot}.</p>
      </div>
    </section>
  );
}

/** Aviso breve que se cierra solo a los 2 segundos («Enlace copiado»). */
export function useAvisoBreve(): [string, (texto: string) => void] {
  const [texto, setTexto] = useState('');
  useEffect(() => {
    if (!texto) return;
    const t = setTimeout(() => setTexto(''), 2000);
    return () => clearTimeout(t);
  }, [texto]);
  return [texto, setTexto];
}

export function AvisoBreve({ texto, className }: { texto: string; className?: string }) {
  return (
    <div className={`r6-toast-zona${className ? ` ${className}` : ''}`} aria-live="polite" role="status">
      {texto ? (
        <div className="cl-toast">
          <Icono nombre="check" tamano={20} />
          {texto}
        </div>
      ) : null}
    </div>
  );
}

/** Copia al portapapeles; devuelve si se pudo. */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

/** «Laura Restrepo» → «Laura R.» (nombre parcial que ve el rifador). */
export function nombreParcial(nombre: string): string {
  const [primero, segundo] = nombre.trim().split(/\s+/);
  return segundo ? `${primero} ${segundo.charAt(0)}.` : (primero ?? '');
}

/** Primer nombre: «Laura Restrepo» → «Laura». */
export function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? nombre;
}

const PALABRAS = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];

/** 3 → «tres» (para «tres horas antes del sorteo»). */
export function numeroEnPalabras(n: number): string {
  return PALABRAS[n] ?? String(n);
}

/** Ruta de la conversación con un comprador (R23) o del canal de la rifa (R24). */
export function rutaConversacion(conversaciones: readonly Conversacion[] | undefined, filtro: (c: Conversacion) => boolean): string {
  const c = conversaciones?.find(filtro);
  return c ? `/mensajes/${encodeURIComponent(c.id)}` : '/mensajes';
}

/** Mes y año de alta `2025-03` → `03/2025`. */
export function formatearMesAnio(valor: string): string {
  const [a, m] = valor.split('-');
  return `${m}/${a}`;
}
