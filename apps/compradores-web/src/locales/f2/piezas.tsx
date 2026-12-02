'use client';

/**
 * Piezas pequeñas del flujo 2 (C9 a C16), con el marcado y las clases de las mesas de diseno/cweb/f2.
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import type { EstadoBoleto, Garantias } from '@clover/datos-compradores';
import { InsigniaVerificado } from '@clover/ui-web';
import { Icono } from '@/locales';
import { useSesion } from '@/datos/proveedor';
import { TEXTO_ESTADO, cuentaDelSorteo, type Cuenta } from './formato';

/** Etiqueta de estado de boleto (comp/f2): En venta · Sorteo pendiente · Ganador · No ganador. */
export function EtiquetaBoleto({ estado }: { estado: EstadoBoleto }) {
  const clase = {
    en_venta: 'cw-f2-etiqueta--venta',
    sorteo_pendiente: 'cl-etiqueta--activa',
    ganador: 'cl-etiqueta--ganador',
    no_ganador: 'cw-f2-etiqueta--no',
  }[estado];
  return (
    <span className={`cl-etiqueta ${clase}`}>
      {estado === 'ganador' && <Icono nombre="ganador" />}
      {TEXTO_ESTADO[estado]}
    </span>
  );
}

/** Etiqueta «Anulado» (variante nueva de comp/f2, solo en el verificador): fondo negro, texto blanco e ícono alerta. */
export function EtiquetaAnulado() {
  return (
    <span className="cl-etiqueta cw-f2-etiqueta--anulado">
      <Icono nombre="alerta" />
      Anulado
    </span>
  );
}

/** Boleto compacto: número en Geist Mono con ícono boleto (o ganador). Enlaza a su C10 si lleva `href`. */
export function BoletoCompacto({ numero, ganador, gris, href }: { numero: string; ganador?: boolean; gris?: boolean; href?: string }) {
  const clase = `cw-f2-bc${gris ? ' cw-f2-bc--gris' : ''}`;
  const contenido = (
    <>
      <Icono nombre={ganador ? 'ganador' : 'boleto'} />
      {numero}
    </>
  );
  return href ? (
    <Link className={clase} href={href} aria-label={`Abrir el boleto ${numero}`}>
      {contenido}
    </Link>
  ) : (
    <span className={clase}>{contenido}</span>
  );
}

export function Verificado() {
  return (
    <span className="cl-verificado">
      <InsigniaVerificado tamano={16} decorativo />
      Verificado
    </span>
  );
}

/** Sello de garantías compacto: «Garantías 5/5». Enlaza a C3 si lleva `href`. */
export function SelloCompacto({ garantias, href }: { garantias: Garantias; href?: string }) {
  const total = [
    garantias.rifadorVerificado,
    garantias.premioVerificado,
    Boolean(garantias.autorizacion),
    garantias.polizaVigente,
    garantias.derechosPagados,
  ];
  const cuenta = `${total.filter(Boolean).length}/${total.length}`;
  const contenido = (
    <>
      <Icono nombre="verificado" />
      Garantías <span className="cl-sello__cuenta">{cuenta}</span>
    </>
  );
  return href ? (
    <Link className="cl-sello" href={href} style={{ textDecoration: 'none' }} aria-label={`Garantías ${cuenta}, ver los comprobantes`}>
      {contenido}
    </Link>
  ) : (
    <span className="cl-sello">{contenido}</span>
  );
}

/** Marcador de imagen del premio. */
export function FotoPremio({ tam = 24, nota }: { tam?: 20 | 24 | 32 | 48; nota?: boolean }) {
  return (
    <div className="cl-foto" aria-hidden="true">
      <Icono nombre="premio" tam={tam} />
      {nota && <span className="cl-foto__nota">Foto del premio</span>}
    </div>
  );
}

/** Código QR (marcador). */
export function Qr({ etiqueta, tam = 128, className }: { etiqueta: string; tam?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={className ?? 'cw-f2-qr'} src="/qr-marcador.svg" alt={etiqueta} width={tam} height={tam} style={{ width: tam, height: tam }} />
  );
}

export type PasoTiempo = { titulo: string; texto: ReactNode; estado: 'hecho' | 'actual' | 'pendiente' };

/** Línea de tiempo vertical (C10 y C15): hecho = check negro, actual = punto Verde Trébol con anillo. */
export function LineaTiempo({ pasos }: { pasos: PasoTiempo[] }) {
  return (
    <ol className="cw-f2-tiempo">
      {pasos.map((p) => (
        <li key={p.titulo} className={`is-${p.estado}`} aria-current={p.estado === 'actual' ? 'step' : undefined}>
          <span className="cw-f2-tiempo__punto">{p.estado === 'hecho' && <Icono nombre="check" />}</span>
          <div>
            <p className="cw-f2-tiempo__titulo">
              {p.titulo}
              <span className="cl-oculto">{p.estado === 'hecho' ? ', hecho' : p.estado === 'actual' ? ', en curso' : ', pendiente'}</span>
            </p>
            <div className="cw-f2-tiempo__texto">{p.texto}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Estado de error de una zona (base §7) con su Botón principal «Intentar de nuevo». */
export function ErrorZona({ titulo, texto, alReintentar }: { titulo: string; texto: string; alReintentar: () => void }) {
  return (
    <div className="cl-estado" role="alert">
      <span className="cl-icono-caja">
        <Icono nombre="alerta" />
      </span>
      <h2 className="cl-estado__titulo">{titulo}</h2>
      <p className="cl-estado__texto">{texto}</p>
      <div className="cl-grupo-botones">
        <button type="button" className="cl-btn" onClick={alReintentar}>
          Intentar de nuevo
        </button>
      </div>
    </div>
  );
}

/** El error de C12–C14 es que este boleto no tiene premio (la API responde 404 en `/premios/{boleto}`). */
export function esSinPremio(error: unknown): boolean {
  return (error as { codigo?: unknown } | null)?.codigo === 'no_encontrado';
}

/** C12–C14 sin premio: estado vacío, sin «Intentar de nuevo» (no es una falla). [pendiente de comp/] */
export function SinPremio({ boletoId }: { boletoId: string }) {
  return (
    <div className="cl-estado" role="status">
      <span className="cl-icono-caja">
        <Icono nombre="boleto" />
      </span>
      <h2 className="cl-estado__titulo">Este boleto no tiene un premio por reclamar</h2>
      <p className="cl-estado__texto">Cuando un boleto tuyo gane, aquí verás los pasos para reclamar el premio.</p>
      <div className="cl-grupo-botones">
        <Link className="cl-btn cl-btn--secundario" href={`/boletos/${boletoId}`}>
          Ver el boleto
        </Link>
        <Link className="cl-btn cl-btn--texto" href="/boletos">
          Mis boletos
        </Link>
      </div>
    </div>
  );
}

export function Aviso({
  tipo,
  icono,
  children,
  className,
  style,
}: {
  tipo?: 'info' | 'exito' | 'error';
  icono?: string;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const clase = tipo === 'exito' ? 'cl-aviso cl-aviso--exito' : tipo === 'error' ? 'cl-aviso cl-aviso--alerta cw-f2-aviso-error' : 'cl-aviso';
  return (
    <div className={[clase, className ?? ''].filter(Boolean).join(' ')} role={tipo === 'error' ? 'alert' : tipo === 'exito' ? 'status' : undefined} style={style}>
      <Icono nombre={icono ?? (tipo === 'exito' ? 'check-circulo' : tipo === 'error' ? 'error-circulo' : 'info')} />
      <div>{children}</div>
    </div>
  );
}

/** Aviso breve (éxito) que desaparece solo a los 3 segundos: «Código copiado», «Guardamos el cambio.». */
export function useAvisoBreve() {
  const [texto, setTexto] = useState<string | null>(null);
  const reloj = useRef<number | undefined>(undefined);
  const mostrar = useCallback((t: string) => {
    window.clearTimeout(reloj.current);
    setTexto(t);
    reloj.current = window.setTimeout(() => setTexto(null), 3000);
  }, []);
  useEffect(() => () => window.clearTimeout(reloj.current), []);
  const aviso = (
    <div className="cw-f2-toast" role="status" aria-live="polite">
      {texto && (
        <p className="cl-toast">
          <Icono nombre="check-circulo" />
          {texto}
        </p>
      )}
    </div>
  );
  return { mostrar, aviso };
}

/** Cuenta regresiva en vivo (cada segundo solo en las últimas 24 horas). No se anuncia cada segundo. */
export function useCuenta(fechaSorteo: string | undefined): Cuenta | null {
  const [ahora, setAhora] = useState<Date | null>(null);
  useEffect(() => {
    const t0 = window.setTimeout(() => setAhora(new Date()), 0);
    const t = window.setInterval(() => setAhora(new Date()), 1000);
    return () => {
      window.clearTimeout(t0);
      window.clearInterval(t);
    };
  }, []);
  if (!fechaSorteo || !ahora) return null;
  return cuentaDelSorteo(fechaSorteo, ahora);
}

/** La hora actual del navegador (null en el servidor, para no descuadrar la hidratación). */
export function useAhora(): Date | null {
  const [ahora, setAhora] = useState<Date | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setAhora(new Date()), 0);
    return () => window.clearTimeout(t);
  }, []);
  return ahora;
}

/** Pantallas con sesión: sin sesión se va a /ingresar?volver=<ruta>. Devuelve true cuando ya hay sesión. */
export function useRequiereSesion(): boolean {
  const { comprador, cargando } = useSesion();
  const router = useRouter();
  const ruta = usePathname();
  useEffect(() => {
    if (!cargando && !comprador) {
      const volver = `${ruta}${window.location.search}`;
      router.replace(`/ingresar?volver=${encodeURIComponent(volver)}`);
    }
  }, [cargando, comprador, router, ruta]);
  return Boolean(comprador);
}

/** Ícono de cámara con línea diagonal (cámara negada). */
export function CamaraNegada() {
  return (
    <span className="cl-icono-caja cw-f2-camara-negada" aria-hidden="true">
      <Icono nombre="camara" />
    </span>
  );
}

/** Consulta de medios (p. ej. `(max-width: 1279px)`); en el servidor, falso. */
export function useMedia(consulta: string): boolean {
  return useSyncExternalStore(
    (avisar) => {
      if (!window.matchMedia) return () => undefined;
      const m = window.matchMedia(consulta);
      m.addEventListener('change', avisar);
      return () => m.removeEventListener('change', avisar);
    },
    // Sin matchMedia (jsdom en las pruebas) se toma el celular.
    () => (window.matchMedia ? window.matchMedia(consulta).matches : false),
    () => false,
  );
}

/** Navegación completa (recarga la página): para salir de una pantalla con sesión justo al cerrarla (C16). */
export function navegarCompleto(ruta: string): void {
  window.location.replace(ruta);
}
