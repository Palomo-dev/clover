'use client';

/**
 * Piezas comunes del alta (R1 a R5): columna negra con el indicador del alta,
 * barra de la columna blanca, campo de archivo local y utilidades de fechas.
 * Marcado de diseno/rweb/src/R2-1440.html y siguientes (clases w4-).
 */
import { useEffect, useState, type ChangeEvent, type CSSProperties, type DragEvent, type ReactNode } from 'react';
import { capitalizar, formatearFecha, formatearHora, nombreDia } from '@clover/datos-rifadores';
import { Icono } from '@/locales/icono';

export type EstadoPasoAlta = 'hecho' | 'actual' | 'pendiente';

const PASOS_ALTA = ['Tu cuenta', 'Tu identidad', 'Tu cuenta bancaria'] as const;

/** Columna negra del alta: firma negativa, «Paso N de 3» y los tres pasos (f4.md §0.2). */
export function MarcaAlta({ paso, estados }: { paso: 1 | 2 | 3; estados: readonly [EstadoPasoAlta, EstadoPasoAlta, EstadoPasoAlta] }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="w4-firma" src="/marca/clover_horizontal_negativo_sinfondo.svg" alt="Clover" />
      <div className="w4-alta">
        <p className="w4-alta__cuenta">
          Paso {paso} de 3
        </p>
        <ol className="cl-pasos" aria-label="Pasos del alta">
          {PASOS_ALTA.map((titulo, i) => {
            const estado = estados[i] ?? 'pendiente';
            return (
              <li key={titulo} className={`cl-paso is-${estado}`} {...(estado === 'actual' ? { 'aria-current': 'step' as const } : {})}>
                <span className="cl-paso__marca">{estado === 'hecho' ? <Icono nombre="check" tamano={16} /> : i + 1}</span>
                <p className="cl-paso__titulo">
                  {titulo}
                  {estado === 'hecho' ? <span className="cl-oculto"> (hecho)</span> : null}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </>
  );
}

/** Barra de 3 segmentos de la web en celular (R2): el actual en verde. */
export function PasosBarra({ paso, nombre }: { paso: 1 | 2 | 3; nombre: string }) {
  return (
    <div className="cl-pasos-barra r4-movil" style={{ gap: 8 }}>
      <div className="cl-pasos-barra__segmentos" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span key={n} className={n < paso ? 'is-hecho' : n === paso ? 'is-actual' : undefined} />
        ))}
      </div>
      <p className="w4-pie cl-texto-2">
        Paso <span className="w4-n">{paso}</span> de <span className="w4-n">3</span> · {nombre}
      </p>
    </div>
  );
}

/** Barra de la columna blanca (64 px): atrás o cerrar, título y una acción a la derecha. */
export function BarraAlta({ titulo, izquierda, derecha, estilo }: { titulo: string; izquierda?: ReactNode; derecha?: ReactNode; estilo?: CSSProperties }) {
  return (
    <header className="w4-barra" style={estilo}>
      {izquierda}
      <h1 className="w4-barra__titulo">{titulo}</h1>
      {derecha}
    </header>
  );
}

/** Botón de ícono de la barra. */
export function BotonBarra({ icono, etiqueta, alPulsar }: { icono: 'atras' | 'cerrar'; etiqueta: string; alPulsar: () => void }) {
  return (
    <button className="cl-btn-icono" type="button" aria-label={etiqueta} onClick={alPulsar}>
      <Icono nombre={icono} />
    </button>
  );
}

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

/** Pie de la franja: «¿Ya tienes cuenta? Ingresar». */
export function YaTienesCuenta() {
  return (
    <p className="w4-accion__otra">
      ¿Ya tienes cuenta?
      <a className="w4-enlace" href="/inicio">
        Ingresar
      </a>
    </p>
  );
}

/** Invitación a la app al pie (R1 y R2 a 390). */
export function InvitaApp({ estilo }: { estilo?: CSSProperties }) {
  return (
    <p className="w4-invita-m r4-movil" style={estilo}>
      ¿Prefieres la app? <a href="#descargar-app">Descárgala para iOS o Android.</a>
    </p>
  );
}
