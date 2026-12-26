'use client';

/**
 * Piezas comunes del flujo 1 (C17, C18, C1 a C8).
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  nivelDe,
  type ConteosRifa,
  type GrupoCategorias,
  type RepositorioCompradores,
  type Rifa,
} from '@clover/datos-compradores';
import { FRASE_SIN_AUTORIZACION, SelloGarantias, TEXTO_NIVEL, useIdioma } from '@clover/ui-web';
import { Icono, TEXTO_RESPONSABLE } from '@/locales';

/** Boletos que quedan libres: total menos vendidos y reservados. */
export function disponibles(rifa: Pick<Rifa, 'cantidadBoletos' | 'vendidos' | 'reservados'>): number {
  return Math.max(0, rifa.cantidadBoletos - rifa.vendidos - rifa.reservados);
}

/**
 * Lo que dice el sello de una rifa: «5 garantías · Res. …» solo si de verdad las tiene; si no, «Verificada por Clover».
 * El nivel sale siempre de `nivelDe`, el mismo del catálogo, la ficha, Descubrir, el pago y el boleto.
 */
export function textoSello(rifa: Rifa): string {
  return nivelDe(rifa) === 'cinco' ? `${TEXTO_NIVEL.cinco} · ${rifa.garantias.autorizacion}` : TEXTO_NIVEL.verificada;
}

/** Lo que va al lado del sello donde se compra: la autorización o la frase de que todavía no hay. */
export function fraseNivel(rifa: Rifa): string {
  return nivelDe(rifa) === 'cinco' ? `Autorización ${rifa.garantias.autorizacion}` : FRASE_SIN_AUTORIZACION;
}

/** Sello con su frase y la línea legal: ficha, números, resumen, pago y boleto. */
export function SelloYFrase({ rifa, extra, legal = true, className }: { rifa: Rifa; extra?: ReactNode; legal?: boolean; className?: string }) {
  const { t } = useIdioma();
  return (
    <div className={['cw-sellofrase', className ?? ''].filter(Boolean).join(' ')}>
      <p className="cw-sellofrase__sello">
        <SelloGarantias nivel={nivelDe(rifa)} />
        {extra && <span>{extra}</span>}
      </p>
      <p className="cw-sellofrase__frase">{t(fraseNivel(rifa))}</p>
      {legal && <p className="cw-sellofrase__legal">{t(TEXTO_RESPONSABLE)}</p>}
    </div>
  );
}

/** Etiqueta de estado de la rifa. */
export function EtiquetaRifa({ rifa, className }: { rifa: Rifa; className?: string }) {
  const { t } = useIdioma();
  const texto =
    rifa.estado === 'en_venta' ? 'En venta' : rifa.estado === 'sorteo_pendiente' ? 'Sorteo pendiente' : rifa.estado === 'sorteada' ? 'Sorteada' : 'Cancelada';
  const tipo = rifa.estado === 'en_venta' ? 'cl-etiqueta--activa' : 'cl-etiqueta--pendiente';
  return <span className={['cl-etiqueta', tipo, className ?? ''].filter(Boolean).join(' ')}>{t(texto)}</span>;
}

/** Hora actual que avanza cada `cadaMs`. Empieza en null en el servidor para no desajustar la hidratación. */
export function useAhora(cadaMs = 1000): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setAhora(new Date()), cadaMs);
    return () => window.clearInterval(t);
  }, [cadaMs]);
  return ahora;
}

/** Aviso (información, éxito o error) con el marcado de `cl-aviso`. */
export function Aviso({
  tipo = 'info',
  children,
  accion,
  className,
}: {
  tipo?: 'info' | 'exito' | 'error';
  children: ReactNode;
  accion?: ReactNode;
  className?: string;
}) {
  const clase = tipo === 'exito' ? 'cl-aviso--exito' : tipo === 'error' ? 'cl-aviso--alerta' : '';
  return (
    <div
      className={['cl-aviso', clase, accion ? 'cw-aviso-accion' : '', className ?? ''].filter(Boolean).join(' ')}
      role={tipo === 'error' ? 'alert' : 'status'}
    >
      <Icono nombre={tipo === 'exito' ? 'check-circulo' : tipo === 'error' ? 'alerta' : 'info'} />
      <span>{children}</span>
      {accion}
    </div>
  );
}

/** true cuando la consulta de medios se cumple (estado externo: en el servidor vale `inicial`). */
export function useMedia(consulta: string, inicial = false): boolean {
  return useSyncExternalStore(
    (aviso) => {
      if (!window.matchMedia) return () => undefined;
      const m = window.matchMedia(consulta);
      m.addEventListener('change', aviso);
      return () => m.removeEventListener('change', aviso);
    },
    () => (window.matchMedia ? window.matchMedia(consulta).matches : inicial),
    () => inicial,
  );
}

/** «Todas», los intereses de la persona (en su orden) y luego el resto de grupos, en el orden de la lista única. */
export function chipsDeGrupos(grupos: GrupoCategorias[], intereses: readonly string[]): { id: string; texto: string }[] {
  const mios = intereses
    .map((i) => grupos.find((g) => g.nombre === i || g.codigo === i))
    .filter((g): g is GrupoCategorias => g !== undefined);
  const resto = grupos.filter((g) => !mios.includes(g));
  return [{ id: 'Todas', texto: 'Todas' }, ...[...new Set([...mios, ...resto])].map((g) => ({ id: g.codigo, texto: g.nombre }))];
}

/** C1 con el grupo de la rifa elegido («Ver rifas parecidas», migas): por código si lo hay, si no por nombre. */
export function hrefGrupo(rifa: Pick<Rifa, 'grupo' | 'categoria'>): string {
  return rifa.grupo ? `/rifas?grupo=${encodeURIComponent(rifa.grupo)}` : `/rifas?categoria=${encodeURIComponent(rifa.categoria)}`;
}

/** Rifa con la disponibilidad en vivo encima (C2, C4): vendidos, reservados y estado de `suscribirConteos`. */
export function conConteos(rifa: Rifa, c: ConteosRifa | null): Rifa {
  if (!c || c.rifaId !== rifa.id) return rifa;
  return { ...rifa, vendidos: c.vendidos, reservados: c.reservados, estado: c.estado };
}

/**
 * Disponibilidad en vivo de una rifa (C2, C4) con `suscribirConteos`: se suscribe cuando `activa`, cancela al
 * desmontar o al cambiar de rifa. Si la conexión falla, el repositorio vuelve a consultar solo y aquí se queda el
 * último dato, sin avisos ni errores de consola. `alCambiar` se llama cuando cambia la versión después del
 * primer aviso (otra persona reservó, pagó o liberó), p. ej. para volver a leer la cuadrícula de C4.
 */
export function useConteosEnVivo(
  repo: RepositorioCompradores,
  rifaId: string,
  activa: boolean,
  alCambiar?: () => void,
): { conteos: ConteosRifa | null; enVivo: boolean } {
  const [estado, setEstado] = useState<{ conteos: ConteosRifa | null; enVivo: boolean }>({ conteos: null, enVivo: false });
  const aviso = useRef(alCambiar);
  useEffect(() => {
    aviso.current = alCambiar;
  });
  useEffect(() => {
    if (!activa) return;
    let version: number | null = null;
    const cancelar = repo.suscribirConteos(
      rifaId,
      (c) => {
        setEstado({ conteos: c, enVivo: true });
        if (version !== null && version !== c.version) aviso.current?.();
        version = c.version;
      },
      // Sin conexión: se conserva lo último; el repositorio reintenta solo.
      () => setEstado((e) => (e.enVivo ? { ...e, enVivo: false } : e)),
    );
    return cancelar;
  }, [repo, rifaId, activa]);
  const conteos = estado.conteos?.rifaId === rifaId ? estado.conteos : null;
  return { conteos, enVivo: conteos !== null && estado.enVivo };
}

/** true mientras el navegador dice que no hay red (eventos `online` y `offline`). */
export function useSinRed(): boolean {
  return useSyncExternalStore(
    (aviso) => {
      window.addEventListener('online', aviso);
      window.addEventListener('offline', aviso);
      return () => {
        window.removeEventListener('online', aviso);
        window.removeEventListener('offline', aviso);
      };
    },
    () => !navigator.onLine,
    () => false,
  );
}
