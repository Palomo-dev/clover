'use client';

/** Piezas del sorteo, la entrega y la liquidación (R15, TR2, R16 y R17): pasos, filas, cifras del premio, reloj y diálogos. */
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { formatearCantidad, formatearFecha, formatearHora, numeroBoleto, textoAyudaSorteo, type Rifa, type TamanoRifa } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, Icono } from '@clover/ui-web';
import { CabeceraRifa, Cargando, Dialogo, Esqueleto, EsqueletoRifa, EstadoErrorCarga, MiniaturaPremio, rutasDeRifa, type EtapaRifa, type PestanaRifa } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { MosaicoCombo } from '../f5/combo-piezas';

// ---------------------------------------------------------------- marco

/** Marco de las páginas de una rifa: su cabecera con pestañas y, en celular, el premio arriba. */
export function MarcoRifa({
  rifa,
  activa,
  etapa,
  vendidos,
  canal,
  tituloCelular,
  capas,
  children,
}: {
  rifa: Rifa;
  activa: PestanaRifa;
  etapa?: EtapaRifa;
  vendidos?: number;
  canal?: string;
  tituloCelular?: string;
  capas?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Marco
      activo="rifas"
      celular={{ titulo: tituloCelular ?? rifa.titulo, atras: rutasDeRifa(rifa).resumen, inicio: rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} className="rw-ec-mosaico" /> : <MiniaturaPremio premio={rifa.premio} className="rw-mini--40" /> }}
      capas={capas}
    >
      <h1 className="cl-solo-lector rw-solo-celular">{tituloCelular ?? rifa.titulo}</h1>
      <CabeceraRifa rifa={rifa} activa={activa} {...(etapa ? { etapa } : {})} {...(vendidos !== undefined ? { vendidos } : {})} {...(canal ? { canal } : {})} />
      {children}
    </Marco>
  );
}

/** Mientras cargan los datos de la rifa. */
export function CargandoRifa({ id, titulo, etiqueta }: { id: string; titulo: string; etiqueta: string }) {
  return (
    <Marco activo="rifas" celular={{ titulo, atras: rutasDeRifa({ id }).resumen }}>
      <Cargando etiqueta={etiqueta}>
        <EsqueletoRifa />
        <div className="rw-dos rw-dos--400">
          <span className="cl-esqueleto rw-esq-bloque" />
          <div className="rw-esq-pila">
            <Esqueleto forma="bloque" ancho="60%" alto={26} />
            <span className="cl-esqueleto rw-esq-lateral" />
          </div>
        </div>
      </Cargando>
    </Marco>
  );
}

export function ErrorRifa({ id, tituloCelular, titulo, alReintentar }: { id: string; tituloCelular: string; titulo: string; alReintentar: () => void }) {
  return (
    <Marco activo="rifas" celular={{ titulo: tituloCelular, atras: rutasDeRifa({ id }).resumen }}>
      <EstadoErrorCarga titulo={titulo} alReintentar={alReintentar} />
    </Marco>
  );
}

// ---------------------------------------------------------------- pasos

export type EstadoLinea = 'hecho' | 'actual' | 'observacion' | 'pendiente';
export interface PasoLinea {
  titulo: string;
  detalle?: string | undefined;
  estado: EstadoLinea;
}

const LEER: Record<EstadoLinea, string> = { hecho: 'Hecho', actual: 'En curso', observacion: 'Con problemas', pendiente: 'Pendiente' };

/** Línea de pasos en su tarjeta: lo hecho en Trébol, lo de ahora en negro con el punto, lo que falta en contorno. */
export function LineaPasos({ pasos, etiqueta, suelta }: { pasos: readonly PasoLinea[]; etiqueta?: string; suelta?: boolean }) {
  return (
    <ol className={`rw-linea${suelta ? ' rw-linea--suelta' : ''}`} aria-label={etiqueta}>
      {pasos.map((p) => (
        <li key={p.titulo} className={`is-${p.estado}`} {...(p.estado === 'actual' ? { 'aria-current': 'step' as const } : {})}>
          <i aria-hidden="true">{p.estado === 'hecho' ? <Icono nombre="check" tamano={16} /> : p.estado === 'observacion' ? <Icono nombre="alerta" tamano={16} /> : null}</i>
          <div>
            <b>
              <span className="cl-solo-lector">{LEER[p.estado]}: </span>
              {p.titulo}
            </b>
            {p.detalle ? <span>{p.detalle}</span> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------- filas y datos

/** Tarjeta de filas (`ElementoLista`) o de datos. */
export function Filas({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`rw-filas${className ? ` ${className}` : ''}`}>{children}</div>;
}

/** Una fila con su ícono: enlace con `href`, botón con `alPresionar`, o solo informa. */
export function Fila({
  icono,
  titulo,
  detalle,
  href,
  alPresionar,
  final,
}: {
  icono: NombreIcono;
  titulo: ReactNode;
  detalle?: string | undefined;
  href?: string;
  alPresionar?: () => void;
  final?: ReactNode;
}) {
  const dentro = (
    <>
      <span className="cl-icono-caja">
        <Icono nombre={icono} tamano={20} />
      </span>
      <span className="rw-renglon__texto">
        <b>{titulo}</b>
        {detalle ? <small>{detalle}</small> : null}
      </span>
      {final ?? (href || alPresionar ? <Icono nombre="adelante" tamano={20} /> : null)}
    </>
  );
  if (href) {
    return (
      <Link className="rw-renglon" href={href}>
        {dentro}
      </Link>
    );
  }
  return alPresionar ? (
    <button type="button" className="rw-renglon" onClick={alPresionar}>
      {dentro}
    </button>
  ) : (
    <div className="rw-renglon">{dentro}</div>
  );
}

export interface Dato {
  concepto: string;
  valor: ReactNode;
  apoyo?: string | undefined;
  fuerte?: boolean;
}

/** Concepto a la izquierda y valor a la derecha. */
export function Datos({ filas, className }: { filas: readonly Dato[]; className?: string }) {
  return (
    <dl className={`rw-datos${className ? ` ${className}` : ''}`}>
      {filas.map((f) => (
        <div key={f.concepto} className={f.fuerte ? 'is-fuerte' : undefined}>
          <dt>
            {f.concepto}
            {f.apoyo ? <small>{f.apoyo}</small> : null}
          </dt>
          <dd className={typeof f.valor === 'string' && f.valor.length < 18 ? 'is-corto' : undefined}>{f.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Los botones de la página: en fila con el contenido y, en celular, en la barra de abajo. */
export function Acciones({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`rw-fija${className ? ` ${className}` : ''}`}>{children}</div>;
}

// ---------------------------------------------------------------- el ganador y las cifras del premio mayor

/** El boleto ganador en grande. Va dentro de un `Bloque`. */
export function Ganador({ rotulo, numero, nombre, detalle }: { rotulo: string; numero: string; nombre: string; detalle?: ReactNode }) {
  return (
    <div className="rw-ganador">
      <span>{rotulo}</span>
      <b className={numero.length > 4 ? 'is-largo' : undefined}>{numero}</b>
      <h2>{nombre}</h2>
      {detalle ? <p>{detalle}</p> : null}
    </div>
  );
}

export interface PartesPremio {
  gris: string;
  cuentan: string;
  serie?: { completa: string; cuentan: string };
}

/** Separa el premio mayor en lo que no cuenta y lo que sí, según la regla del tamaño de la rifa. */
export function partirPremio(numero: string, serie: string | undefined, tamano: TamanoRifa): PartesPremio {
  const r = tamano.regla;
  const cuantas = r.tipo === 'ultimas-cifras' ? r.cifras : r.cifrasNumero;
  const corte = Math.max(0, numero.length - cuantas);
  return {
    gris: numero.slice(0, corte),
    cuentan: numero.slice(corte),
    ...(r.tipo === 'numero-y-serie' && serie ? { serie: { completa: serie, cuentan: serie.slice(Math.max(0, serie.length - r.cifrasSerie)) } } : {}),
  };
}

const deletrear = (s: string) => s.split('').join(', ');

/** Cada cifra en su casilla: en Trébol las que cuentan. Con serie, cómo se forma el número. */
export function CifrasPremio({ numero, partes }: { numero: string; partes: PartesPremio }) {
  if (partes.serie) {
    const varias = partes.serie.cuentan.length > 1;
    return (
      <div
        className="rw-forma"
        role="img"
        aria-label={`Serie ${partes.serie.completa}. Cuenta: ${deletrear(partes.serie.cuentan)}. Premio mayor ${numero}. Cuentan: ${deletrear(partes.cuentan)}.`}
      >
        <b className="rw-cifra-grupo rw-cifra-grupo--tinta">{partes.serie.cuentan}</b>
        <span>{varias ? `Últimas cifras de la serie ${partes.serie.completa}` : `Última cifra de la serie ${partes.serie.completa}`}</span>
        <Icono nombre="mas" tamano={16} />
        <b className="rw-cifra-grupo">{partes.cuentan}</b>
        <span>Premio mayor</span>
      </div>
    );
  }
  return (
    <div className="rw-cifras" role="img" aria-label={`Premio mayor ${numero}. Cuentan: ${deletrear(partes.cuentan)}.`}>
      {partes.gris.split('').map((c, i) => (
        <b key={`g${i}`} className="is-gris">
          {c}
        </b>
      ))}
      {partes.cuentan.split('').map((c, i) => (
        <b key={`c${i}`}>{c}</b>
      ))}
    </div>
  );
}

/** «Cuentan las 3 últimas cifras: 427.» */
export function textoCuentan(partes: PartesPremio): string {
  const n = partes.cuentan.length;
  return n === 1 ? `Cuenta la última cifra: ${partes.cuentan}.` : `Cuentan las ${n} últimas cifras: ${partes.cuentan}.`;
}

// ---------------------------------------------------------------- cómo se elige al ganador

const EJEMPLO = { numero: '5427', serie: '123' };

export function DialogoComo({
  abierto,
  alCerrar,
  rifa,
  tamano,
  resultado,
}: {
  abierto: boolean;
  alCerrar: () => void;
  rifa: Rifa;
  tamano: TamanoRifa;
  resultado?: { numero: string; serie?: string | undefined } | undefined;
}) {
  const azar = rifa.tipoSorteo === 'aleatorio';
  const r = resultado ?? EJEMPLO;
  const partes = partirPremio(r.numero, r.serie, tamano);
  const ganador = numeroBoleto(Number(`${partes.serie?.cuentan ?? ''}${partes.cuentan}`) % rifa.boletos, tamano.cifras);
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Cómo se elige al ganador"
      pie={
        <Boton onClick={alCerrar}>Entendido</Boton>
      }
    >
      {azar ? (
        <p>Clover pide un número al azar a un generador público, en vivo y a la vista de todos. Ese número es el boleto ganador: nadie lo puede escoger ni cambiar.</p>
      ) : (
        <>
          <p>{textoAyudaSorteo(tamano, rifa.loteria, formatearFecha(rifa.fechaSorteo))}</p>
          {resultado ? null : (
            <p className="rw-nota">
              Por ejemplo, si sale el {EJEMPLO.numero}
              {partes.serie ? ` con la serie ${EJEMPLO.serie}` : ''}:
            </p>
          )}
          <div className="rw-asi">
            <CifrasPremio numero={r.numero} partes={partes} />
            <p>
              <Icono nombre="adelante" tamano={20} />
              <b className="rw-cifra-grupo rw-cifra-grupo--tinta">{ganador}</b>
              <span>es el boleto ganador</span>
            </p>
          </div>
        </>
      )}
      <p className="rw-nota">{`Si cae en un boleto sin vender, no hay ganador en ese intento. ${azar ? 'Eliges una nueva fecha y Clover la aprueba.' : 'Se sortea de nuevo entre los boletos vendidos, con el siguiente sorteo de la misma lotería.'}`}</p>
    </Dialogo>
  );
}

// ---------------------------------------------------------------- reloj

/** Hora de la pantalla: la de la escena con los datos de ejemplo, o la del equipo. Avanza sola cada 30 segundos. */
export function useAhora(escena?: string): number {
  const [ahora, setAhora] = useState(() => (escena ? Date.parse(escena) : Date.now()));
  useEffect(() => {
    const t = setInterval(() => setAhora((v) => (escena ? v + 30_000 : Date.now())), 30_000);
    return () => clearInterval(t);
  }, [escena]);
  return ahora;
}

/** «13 h 19 min», «12 días», «45 min». Los minutos se cuentan hacia arriba. Vacío si ya no falta nada. */
export function textoFalta(segundos: number): string {
  if (segundos <= 0) return '';
  const dias = Math.floor(segundos / 86_400);
  if (dias >= 1) return `${formatearCantidad(dias)} ${dias === 1 ? 'día' : 'días'}`;
  const min = Math.ceil(segundos / 60);
  const h = Math.floor(min / 60);
  return h ? `${h} h ${min % 60} min` : `${min} min`;
}

/** Fecha de un instante en Colombia, «AAAA-MM-DD». */
export function diaDe(ms: number): string {
  return new Date(ms - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

/** «15/01/2027 · 23:40» de un instante. */
export function fechaYHora(instante: string): string {
  return `${formatearFecha(instante)} · ${formatearHora(instante)}`;
}

export function plural(n: number, uno: string, varios: string): string {
  return `${formatearCantidad(n)} ${n === 1 ? uno : varios}`;
}

/** Comparte con la hoja del sistema; si no hay, copia. Dice qué pasó para avisarlo. */
export async function compartirOCopiar(datos: { title: string; text: string; url: string }): Promise<'compartido' | 'copiado' | 'nada'> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(datos);
      return 'compartido';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'nada';
    }
  }
  try {
    await navigator.clipboard.writeText(datos.url);
    return 'copiado';
  } catch {
    return 'nada';
  }
}

/** El instante de ahora con la hora de Colombia: lo que se registra se lee igual que la hora de las fotos y las firmas. */
export function ahoraEnColombia(): string {
  return `${new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 19)}-05:00`;
}
