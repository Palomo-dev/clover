'use client';

/**
 * Piezas comunes del flujo 1 (C17, C18, C1 a C8), con el marcado y las clases de
 * `diseno/cweb/f1/*.html` (cl- de clover.css y cw-f1- de web.css).
 */
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  miles,
  pesos,
  fecha,
  porcentaje,
  nombreLoteria,
  numeroBoleto,
  type ConteosRifa,
  type GrupoCategorias,
  type RepositorioCompradores,
  type Rifa,
  type Rifador,
} from '@clover/datos-compradores';
import { InsigniaVerificado } from '@clover/ui-web';
import { Icono } from '@/locales';

/** Boletos que quedan libres: total menos vendidos y reservados. */
export function disponibles(rifa: Pick<Rifa, 'cantidadBoletos' | 'vendidos' | 'reservados'>): number {
  return Math.max(0, rifa.cantidadBoletos - rifa.vendidos - rifa.reservados);
}

/** «5 garantías · Res. 0000 de 2026» */
export function textoSello(rifa: Rifa): string {
  return `5 garantías · ${rifa.garantias.autorizacion}`;
}

/** «Ver las 5 garantías. Autorizada, resolución 0000 de 2026» */
export function selloHablado(rifa: Rifa): string {
  return `Ver las 5 garantías. Autorizada, ${rifa.garantias.autorizacion.replace('Res.', 'resolución')}`;
}

/** Nombre del rifador con su insignia de verificado. */
export function NombreVerificado({ rifador, className }: { rifador: Rifador; className?: string }) {
  return (
    <span className={className ?? 'cw-f1-nombre-verif'}>
      {rifador.nombre}
      {rifador.verificado && <InsigniaVerificado tamano={16} />}
    </span>
  );
}

/** «Motos del Valle S.A.S.» en Pie gris con la insignia. En C1 sale de la propia rifa (`rifadorNombre`). */
export function RifadorPie({ rifador, className }: { rifador: Pick<Rifador, 'nombre' | 'verificado'>; className?: string }) {
  return (
    <span className={['cw-f1-rifador-pie', className ?? ''].filter(Boolean).join(' ')}>
      {rifador.nombre}
      {rifador.verificado && <InsigniaVerificado tamano={16} />}
    </span>
  );
}

/** Datos clave de la rifa: «Boleto» · «Sorteo» · «Boletos». */
export function DatosClave({ rifa, angosto, className }: { rifa: Rifa; angosto?: boolean; className?: string }) {
  return (
    <dl className={['cw-f1-clave', angosto ? 'cw-f1-clave--80' : '', className ?? ''].filter(Boolean).join(' ')}>
      <div>
        <dt>Boleto</dt>
        <dd>{pesos(rifa.precioBoleto)}</dd>
      </div>
      <div>
        <dt>Sorteo</dt>
        <dd>{fecha(rifa.fechaSorteo)}</dd>
      </div>
      <div>
        <dt>Boletos</dt>
        <dd>{miles(rifa.cantidadBoletos)}</dd>
      </div>
    </dl>
  );
}

/** Barra de progreso fina con «64 % vendido · 342 disponibles». */
export function ProgresoFino({ rifa }: { rifa: Rifa }) {
  const pct = porcentaje(rifa.vendidos, rifa.cantidadBoletos);
  const cerrada = rifa.estado !== 'en_venta';
  return (
    <div className="cl-progreso cl-progreso--fina">
      <div
        className="cl-progreso__barra"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos vendidos`}
      >
        <span style={{ ['--valor' as string]: `${cerrada ? 100 : pct}%` }} />
      </div>
      <div className="cl-progreso__texto">
        <span>
          {cerrada ? `Ventas cerradas · Sorteo ${fecha(rifa.fechaSorteo)}` : `${pct} % vendido · ${miles(disponibles(rifa))} disponibles`}
        </span>
      </div>
    </div>
  );
}

/** Sello de garantías compacto. Con `href` es enlace a C3. */
export function SelloCompacto({ rifa, href }: { rifa: Rifa; href?: string }) {
  const contenido = (
    <>
      <Icono nombre="verificado" />
      {textoSello(rifa)}
    </>
  );
  return href ? (
    <Link className="cl-sello" href={href} aria-label={selloHablado(rifa)}>
      {contenido}
    </Link>
  ) : (
    <span className="cl-sello">{contenido}</span>
  );
}

/** Etiqueta de estado de la rifa. */
export function EtiquetaRifa({ rifa, className }: { rifa: Rifa; className?: string }) {
  const texto =
    rifa.estado === 'en_venta' ? 'En venta' : rifa.estado === 'sorteo_pendiente' ? 'Sorteo pendiente' : rifa.estado === 'sorteada' ? 'Sorteada' : 'Cancelada';
  const tipo = rifa.estado === 'en_venta' ? 'cl-etiqueta--activa' : 'cl-etiqueta--pendiente';
  return <span className={['cl-etiqueta', tipo, className ?? ''].filter(Boolean).join(' ')}>{texto}</span>;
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
      className={['cl-aviso', clase, accion ? 'cw-f1-aviso-accion' : '', className ?? ''].filter(Boolean).join(' ')}
      role={tipo === 'error' ? 'alert' : 'status'}
    >
      <Icono nombre={tipo === 'exito' ? 'check-circulo' : tipo === 'error' ? 'alerta' : 'info'} />
      <span>{children}</span>
      {accion}
    </div>
  );
}

/** Aviso flotante arriba a la derecha bajo la navegación, que se va solo. */
export function AvisoFlotante({ texto, tipo = 'info', alCerrar, ms = 4000 }: { texto: string | null; tipo?: 'info' | 'exito' | 'error'; alCerrar: () => void; ms?: number }) {
  useEffect(() => {
    if (!texto) return;
    const t = window.setTimeout(alCerrar, ms);
    return () => window.clearTimeout(t);
  }, [texto, alCerrar, ms]);
  if (!texto) return null;
  return (
    <div className="cw-f1-flotante">
      <Aviso tipo={tipo}>{texto}</Aviso>
    </div>
  );
}

/** Marcador de imagen del premio (no hay fotos reales en el ejemplo). */
export function MarcadorFoto({ className, tam = 48, children }: { className?: string; tam?: 24 | 32 | 48; children?: ReactNode }) {
  return (
    <div className={['cl-foto', className ?? ''].filter(Boolean).join(' ')}>
      <Icono nombre="premio" tam={tam === 24 ? undefined : tam} />
      {children}
    </div>
  );
}

/** Símbolo de Clover girando (carga). */
export function SimboloGirando({ negativo, tam = 48 }: { negativo?: boolean; tam?: number }) {
  return (
    <Image
      className="cl-giro"
      src={`/marca/clover_simbolo_${negativo ? 'negativo' : 'positivo'}_sinfondo.svg`}
      alt=""
      width={tam}
      height={tam}
      unoptimized
    />
  );
}

/**
 * Explicación del sorteo para la ficha. Con las cifras del premio mayor, el texto de comp/f1.md
 * («En esta rifa cuentan las 3 últimas: si el premio mayor termina en 427, gana el boleto 0427.»);
 * si además cuenta la serie, la descripción de la regla del paquete.
 */
export function textoSorteo(rifa: Rifa): string {
  const loteria = nombreLoteria(rifa.loteria);
  const n = rifa.reglaSorteo.cifrasQueCuentan;
  if (rifa.reglaSorteo.usaSerie) {
    return `El ganador sale de la serie y el premio mayor de la ${loteria}. ${rifa.reglaSorteo.descripcion}`;
  }
  const termina = '0427'.slice(-n);
  return `El ganador sale de las últimas cifras del premio mayor de la ${loteria}. En esta rifa cuentan las ${n} últimas: si el premio mayor termina en ${termina}, gana el boleto ${numeroBoleto(termina, rifa.cifras)}.`;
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
