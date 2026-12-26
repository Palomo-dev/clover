'use client';

/**
 * Flujo 6 · piezas comunes de R14 a R18: franja de datos legales, título con etiqueta,
 * pasos de la línea de tiempo, bloque «Cómo se elige al ganador», aviso breve (toast) y ayudas.
 * Coljuegos 2025: el cierre de ventas se lee de la rifa (A-01) y los plazos salen de `ReglasRifa` (A-02, A-19):
 * aquí no hay horas, días ni meses escritos a mano.
 */
import { useParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  formatearCantidad,
  loteria,
  type Conversacion,
  type ReglasRifa,
  type Rifa,
} from '@clover/datos-rifadores';
import { Icono } from '@/locales/icono';

/** Id de la rifa de la ruta `/rifas/[id]/…`. */
export function useRifaId(): string {
  const p = useParams<{ id: string }>();
  const id = p?.id;
  return decodeURIComponent(Array.isArray(id) ? (id[0] ?? '') : (id ?? ''));
}

/** Con qué se sortea: la lotería de la rifa o, si la rifa es con número aleatorio (TR1), «Número aleatorio en vivo». */
export function nombreSorteo(rifa: Rifa): string {
  return rifa.tipoSorteo === 'aleatorio' ? 'Número aleatorio en vivo' : loteria(rifa.loteria).nombre;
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

// ---------------------------------------------------------------- cierre de ventas (A-01)

/**
 * Por qué cierran las ventas cuando cierran, según `reglas.cierreVentas.regla`: «el día hábil anterior al sorteo»
 * o, con la regla anterior, «3 horas antes del sorteo» (`reglas.horasCierreAntesDelSorteo`). Sin regla, nada.
 */
export function razonCierre(reglas: ReglasRifa): string {
  const regla = reglas.cierreVentas?.regla;
  if (regla === 'dia_habil_anterior') return 'el día hábil anterior al sorteo';
  if (regla === 'horas_antes') {
    const n = reglas.horasCierreAntesDelSorteo;
    return `${formatearCantidad(n)} ${n === 1 ? 'hora' : 'horas'} antes del sorteo`;
  }
  return '';
}

// ---------------------------------------------------------------- plazos (A-02, A-19)

function plural(n: number, uno: string, varios: string): string {
  return `${formatearCantidad(n)} ${n === 1 ? uno : varios}`;
}

/** Plazo del ganador para reclamar el premio, de `reglas.plazoReclamoPremio`: «12 meses» o «365 días». Vacío si no viene. */
export function textoPlazoReclamo(reglas: ReglasRifa): string {
  const p = reglas.plazoReclamoPremio;
  if (p?.meses !== undefined) return plural(p.meses, 'mes', 'meses');
  if (p?.dias !== undefined) return plural(p.dias, 'día', 'días');
  return '';
}

/** «5 días hábiles», de `reglas.plazoDeclaracionDiasHabiles`. Vacío si no viene. */
export function textoPlazoDeclaracion(reglas: ReglasRifa): string {
  const n = reglas.plazoDeclaracionDiasHabiles;
  return n === undefined ? '' : `${plural(n, 'día hábil', 'días hábiles')}`;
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
