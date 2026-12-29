'use client';

/**
 * Piezas 2026 que se repiten en el flujo 2: boletos, resultado, sorteo, premio, verificador y cuenta. Estilos en
 * `src/estilos/boletos.css`. Lo que sirve a toda la web está en `@/locales/kit`.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Icono } from '@/locales';
import { AvisoFlotante, Dialogo } from '@/locales/kit';
import { ErrorDatos } from '@clover/datos-compradores';
import { useRepositorio } from '@/datos/proveedor';

const unir = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/** tuyo: en juego · ganador · no: ya se jugó · elegido: el que se está viendo · libre: otro tuyo. */
export type TonoFicha = 'tuyo' | 'ganador' | 'no' | 'elegido' | 'libre';

/** Un número en su ficha de esquina recta. Con `href` abre ese boleto. */
export function Ficha({ numero, tono = 'tuyo', href, actual, className }: { numero: string; tono?: TonoFicha; href?: string; actual?: boolean; className?: string }) {
  const clase = unir('cw-ficha', `cw-ficha--${tono}`, className);
  return href ? (
    <Link className={clase} href={href} aria-label={`Abrir el boleto ${numero}`} aria-current={actual ? 'page' : undefined}>
      {numero}
    </Link>
  ) : (
    <span className={clase}>{numero}</span>
  );
}

/** Cifras del premio mayor en casillas; las que cuentan van en Trébol. */
export function Casillas({ valor, cuentan, grande }: { valor: string; cuentan: number; grande?: boolean }) {
  const desde = valor.length - cuentan;
  return (
    <span className={unir('cw-casillas', grande && 'cw-casillas--grande')} role="img" aria-label={`${valor}, cuentan las últimas ${cuentan}`}>
      {[...valor].map((c, i) => (
        <span key={i} aria-hidden="true" className={i >= desde ? 'is-cuenta' : undefined}>
          {c}
        </span>
      ))}
    </span>
  );
}

export type DatoFila = readonly [ReactNode, ReactNode] | '' | null | false | undefined;

/** Datos en filas: el nombre a la izquierda y el valor a la derecha. */
export function Filas({ datos, className }: { datos: readonly DatoFila[]; className?: string }) {
  return (
    <dl className={unir('cw-filas', className)}>
      {datos.map(
        (d, i) =>
          d && (
            <div key={i}>
              <dt>{d[0]}</dt>
              <dd>{d[1]}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

/** Datos en columnas: el nombre pequeño encima del valor. */
export function Datos({ datos, columnas = 4 }: { datos: readonly DatoFila[]; columnas?: 2 | 3 | 4 }) {
  return (
    <dl className={`cw-datos cw-datos--${columnas}`}>
      {datos.map(
        (d, i) =>
          d && (
            <div key={i}>
              <dt>{d[0]}</dt>
              <dd>{d[1]}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

export interface PasoHistoria {
  titulo: ReactNode;
  texto?: ReactNode;
  estado: 'hecho' | 'actual' | 'pendiente';
}

/** Lo que ya pasó y lo que falta, de arriba abajo. */
export function Historia({ pasos, etiqueta }: { pasos: readonly PasoHistoria[]; etiqueta?: string }) {
  return (
    <ol className="cw-historia" aria-label={etiqueta}>
      {pasos.map((p, i) => (
        <li key={i} className={`is-${p.estado}`} aria-current={p.estado === 'actual' ? 'step' : undefined}>
          <span className="cw-historia__punto">{p.estado === 'hecho' && <Icono nombre="check" tam={16} />}</span>
          <div>
            <p className="cw-historia__titulo">
              {p.titulo}
              <span className="cl-oculto">{p.estado === 'hecho' ? ', hecho' : p.estado === 'actual' ? ', en curso' : ', pendiente'}</span>
            </p>
            {p.texto && <div className="cw-historia__texto">{p.texto}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Cuadro de ícono de esquina recta (menta por defecto). */
export function Cuadro({ icono, tono = 'menta', children, className }: { icono?: NombreIcono; tono?: 'menta' | 'trebol' | 'negro' | 'gris' | 'ambar' | 'blanco'; children?: ReactNode; className?: string }) {
  return (
    <span className={unir('cw-cuadro', `cw-cuadro--${tono}`, className)} aria-hidden={children ? undefined : true}>
      {icono ? <Icono nombre={icono} /> : children}
    </span>
  );
}

/** Aviso en franja: ámbar para lo que tiene plazo o falló, menta para lo que salió bien, gris para lo demás. */
export function Franja({ icono, tono = 'gris', children, className, accion }: { icono: NombreIcono; tono?: 'ambar' | 'menta' | 'gris' | 'blanco'; children: ReactNode; className?: string; accion?: ReactNode }) {
  return (
    <div className={unir('cw-franja', `cw-franja--${tono}`, className)} role={tono === 'ambar' ? 'alert' : tono === 'menta' ? 'status' : undefined}>
      <Icono nombre={icono} tam={20} />
      <div>{children}</div>
      {accion}
    </div>
  );
}

/** Aviso corto abajo al centro («Copiamos el código»). */
export function useAviso() {
  const [actual, setActual] = useState<{ texto: string; icono: NombreIcono } | null>(null);
  const mostrar = useCallback((texto: string, icono: NombreIcono = 'check') => setActual({ texto, icono }), []);
  const cerrar = useCallback(() => setActual(null), []);
  return { mostrar, aviso: actual && <AvisoFlotante texto={actual.texto} icono={actual.icono} alCerrar={cerrar} /> };
}

/** Copia al portapapeles y dice si se pudo. */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

/** Prende o apaga el aviso del sorteo de una rifa. */
export function useRecordar(rifaId: string, inicial = false) {
  const repo = useRepositorio();
  const [activo, setActivo] = useState<boolean | null>(null);
  const [avisaEn, setAvisaEn] = useState<string | undefined>();
  const [ocupado, setOcupado] = useState(false);
  const encendido = activo ?? inicial;
  /** Devuelve cómo quedó, o el mensaje si falló. */
  const alternar = async (): Promise<boolean | string> => {
    setOcupado(true);
    try {
      const r = await repo.recordarSorteo(rifaId, !encendido);
      setActivo(r.activo);
      setAvisaEn(r.avisaEn);
      return r.activo;
    } catch (e) {
      return e instanceof ErrorDatos && (e.codigo === 'no_implementado' || e.codigo === 'paso_no_disponible') ? e.message : 'No pudimos guardar el aviso. Intenta de nuevo.';
    } finally {
      setOcupado(false);
    }
  };
  return { encendido, ocupado, alternar, avisaEn };
}

const enlaceWeb = (ruta: string) => (typeof window === 'undefined' ? ruta : `${window.location.origin}${ruta}`);

/**
 * Compartir algo con su enlace: copiarlo, o por WhatsApp, correo, Facebook o un chat de Clover. `useCompartir` abre
 * antes el menú del teléfono, si lo hay.
 */
export function DialogoCompartirEnlace({
  abierto,
  alCerrar,
  titulo,
  nombre,
  apoyo,
  numero,
  ruta,
  texto,
}: {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  nombre: string;
  apoyo: string;
  numero?: string;
  ruta: string;
  texto: string;
}) {
  const [copiado, setCopiado] = useState<'si' | 'no' | null>(null);
  const router = useRouter();
  const enlace = enlaceWeb(ruta);
  const e = encodeURIComponent;
  const cerrar = () => {
    setCopiado(null);
    alCerrar();
  };
  const copiar = async () => setCopiado((await copiarTexto(enlace)) ? 'si' : 'no');
  return (
    <Dialogo abierto={abierto} alCerrar={cerrar} titulo={titulo}>
      <div className="cw-compartir">
        <div className="cw-compartir__que">
          {numero && <Ficha numero={numero} tono="ganador" />}
          <div>
            <b>{nombre}</b>
            <span>{apoyo}</span>
          </div>
        </div>
        <h3>Enlace</h3>
        <div className="cw-compartir__enlace">
          <span>{enlace.replace(/^https?:\/\//, '')}</span>
          <button type="button" className="cl-btn cl-btn--compacto" onClick={() => void copiar()}>
            <Icono nombre={copiado === 'si' ? 'check' : 'copiar'} />
            {copiado === 'si' ? 'Copiado' : 'Copiar'}
          </button>
        </div>
        <p role="status" className="cw-compartir__aviso">
          {copiado === 'no' ? 'No pudimos copiarlo. Selecciónalo y cópialo a mano.' : copiado === 'si' ? <span className="cl-oculto">Enlace copiado</span> : ''}
        </p>
        <h3>También por</h3>
        <div className="cw-compartir__por">
          <a className="cl-btn cl-btn--secundario" href={`https://wa.me/?text=${e(`${texto} ${enlace}`)}`} target="_blank" rel="noopener noreferrer">
            WhatsApp
          </a>
          <a className="cl-btn cl-btn--secundario" href={`mailto:?subject=${e(nombre)}&body=${e(`${texto} ${enlace}`)}`}>
            Correo
          </a>
          <a className="cl-btn cl-btn--secundario" href={`https://www.facebook.com/sharer/sharer.php?u=${e(enlace)}`} target="_blank" rel="noopener noreferrer">
            Facebook
          </a>
          <button
            type="button"
            className="cl-btn cl-btn--secundario"
            onClick={() => {
              void copiarTexto(`${texto} ${enlace}`);
              router.push('/mensajes');
            }}
          >
            Un chat
          </button>
        </div>
      </div>
    </Dialogo>
  );
}

/** Abre el menú de compartir del teléfono; en computador, o si no existe, el diálogo con el enlace. */
export function useCompartirEnlace(d: { titulo: string; nombre: string; apoyo: string; numero?: string; ruta: string; texto: string }) {
  const [abierto, setAbierto] = useState(false);
  const compartir = async () => {
    if (typeof navigator.share === 'function' && window.matchMedia?.('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: d.nombre, text: d.texto, url: enlaceWeb(d.ruta) });
        return;
      } catch (error) {
        if ((error as { name?: string } | null)?.name === 'AbortError') return;
      }
    }
    setAbierto(true);
  };
  return { compartir, dialogo: <DialogoCompartirEnlace {...d} abierto={abierto} alCerrar={() => setAbierto(false)} /> };
}
