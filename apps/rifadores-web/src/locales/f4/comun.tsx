'use client';

/** Utilidades del alta (R1 a R5): fechas, cuenta regresiva, memoria de la sesión y archivos del computador. */
import { useEffect, useState, type ChangeEvent, type DragEvent } from 'react';
import { capitalizar, formatearFecha, formatearHora, nombreDia } from '@clover/datos-rifadores';

/** «Lunes 30/11/2026». */
export function fechaConDia(fecha: string): string {
  return `${capitalizar(nombreDia(fecha))} ${formatearFecha(fecha)}`;
}

/** «03/03/2025 · 10:15». */
export function fechaHora(instante: string): string {
  return `${formatearFecha(instante)} · ${formatearHora(instante)}`;
}

/** Suma minutos a un instante ISO con zona, conservando la zona escrita. */
export function sumarMinutos(instante: string, minutos: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?(.*)$/.exec(instante);
  if (!m) return instante;
  const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]) + minutos));
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}-${dos(t.getUTCMonth() + 1)}-${dos(t.getUTCDate())}T${dos(t.getUTCHours())}:${dos(t.getUTCMinutes())}:00${m[6] ?? ''}`;
}

/** «00:45» a partir de segundos. */
export function minutosSegundos(s: number): string {
  const n = Math.max(0, Math.floor(s));
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}

/** Cuenta regresiva real en segundos. `reiniciar(n)` la vuelve a empezar. */
export function useCuentaRegresiva(inicial: number): [number, (n: number) => void] {
  const [segundos, setSegundos] = useState(inicial);
  useEffect(() => {
    if (segundos <= 0) return undefined;
    const t = setTimeout(() => setSegundos((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [segundos]);
  return [segundos, setSegundos];
}

/** Lee y escribe un valor del alta en sessionStorage (puede fallar: navegación privada). */
export const memoriaAlta = {
  leer(clave: string): string | null {
    try {
      return window.sessionStorage.getItem(`clover-alta-${clave}`);
    } catch {
      return null;
    }
  },
  guardar(clave: string, valor: string): void {
    try {
      window.sessionStorage.setItem(`clover-alta-${clave}`, valor);
    } catch {
      /* sin almacenamiento: el dato vive solo en esta pantalla */
    }
  },
};

/** «420 KB», «1,2 MB». */
export function pesoArchivo(bytes: number): string {
  const MB = 1024 * 1024;
  return bytes >= MB ? `${(bytes / MB).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export interface ArchivoLocal {
  nombre: string;
  bytes: number;
  tipo: string;
  /** URL local (blob:) para la vista previa. */
  url: string;
  /** El archivo elegido, para subirlo con `subirArchivo` (`POST /archivos`). */
  archivo?: File;
}

/**
 * Zona de carga con arrastrar y soltar y `<input type="file">`. Entrega el archivo elegido; cada
 * pantalla lo sube con `repo.subirArchivo` (con la fuente de ejemplo la subida es simulada).
 */
export function useArchivoLocal(id: string, alElegir: (a: ArchivoLocal) => void) {
  const [encima, setEncima] = useState(false);
  const tomar = (f: File | undefined) => {
    if (!f) return;
    alElegir({ nombre: f.name, bytes: f.size, tipo: f.type, url: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(f) : '', archivo: f });
  };
  return {
    encima,
    abrir: () => document.getElementById(id)?.click(),
    alCambiar: (e: ChangeEvent<HTMLInputElement>) => {
      tomar(e.target.files?.[0]);
      e.target.value = '';
    },
    soltar: {
      onDragOver: (e: DragEvent) => {
        e.preventDefault();
        setEncima(true);
      },
      onDragLeave: () => setEncima(false),
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        setEncima(false);
        tomar(e.dataTransfer.files[0]);
      },
    },
  };
}
