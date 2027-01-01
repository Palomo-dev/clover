'use client';

/**
 * Las piezas de la app para Boletos, el premio, el verificador, los regalos y los respaldos en celular (menos de 768).
 * Las que ya existen para comprar (secciones, filas, datos y barra de abajo) salen de `locales/f1/celular-piezas`.
 * Sus estilos están en estilos/celular-boletos.css, con el prefijo «cb-».
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Aviso, BotonIcono, Dialogo, EstadoError, EstadoVacio, HojaInferior, Icono, useIdioma, type TonoAviso } from '@clover/ui-web';
import { useMedia } from '@/locales/f1/comun';
import { BarraCompra } from '@/locales/f1/celular-piezas';

export { Datos as DatosCelular, Fila, Grupo, Seccion } from '@/locales/f1/celular-piezas';

const unir = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/** Menos de 768 px. En el servidor y en las pruebas, falso: se pinta el escritorio. */
export const useCelular = () => useMedia('(max-width: 767px)');

/** Todo el contenido de la pantalla, en una columna con el aire de la app. */
export function Columna({ children, corta, className }: { children: ReactNode; /** 20 entre piezas, como en las pestañas. */ corta?: boolean; className?: string }) {
  return (
    <div className="cw-pagina cb-pagina">
      <div className={unir('cb-columna', corta && 'cb-columna--corta', className)}>{children}</div>
    </div>
  );
}

/** El título grande con lo que va a su derecha y su línea de detalle. */
export function TituloGrande({ children, detalle, derecha, nivel = 1 }: { children: ReactNode; detalle?: ReactNode; derecha?: ReactNode; nivel?: 1 | 2 }) {
  const { t } = useIdioma();
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <div className="cb-titulo">
      <div>
        <Titulo>{typeof children === 'string' ? t(children) : children}</Titulo>
        {derecha}
      </div>
      {detalle && <p>{typeof detalle === 'string' ? t(detalle) : detalle}</p>}
    </div>
  );
}

/** Número de un boleto en su ficha chica: 32 a la vista, 44 de área. */
export function FichaChica({ numero, tono = 'normal', href, alTocar, etiqueta, elegido, actual }: { numero: string; tono?: 'normal' | 'ganador' | 'apagado' | 'claro'; href?: string; alTocar?: () => void; etiqueta?: string; elegido?: boolean; actual?: boolean }) {
  const { t } = useIdioma();
  const clase = `cb-ficha cb-ficha--${tono}${actual ? ' is-pedido' : ''}`;
  if (href)
    return (
      <Link className={clase} href={href} aria-label={t(etiqueta ?? `Abrir el boleto ${numero}`)}>
        {numero}
      </Link>
    );
  return alTocar ? (
    <button type="button" className={clase} onClick={alTocar} aria-label={t(etiqueta ?? `Ver el boleto ${numero}`)} aria-pressed={elegido}>
      {numero}
    </button>
  ) : (
    <span className={clase}>{numero}</span>
  );
}

export interface PasoCelular {
  titulo: ReactNode;
  texto?: ReactNode;
  estado: 'hecho' | 'actual' | 'pendiente';
  /** Debajo del texto: la barra de ventas, un botón. */
  extra?: ReactNode;
}

/** La línea de pasos: punto lleno lo hecho, negro el que va y vacío lo que falta. */
export function PasosCelular({ pasos, etiqueta }: { pasos: readonly PasoCelular[]; etiqueta?: string }) {
  const { t } = useIdioma();
  const dicho = { hecho: ', hecho', actual: ', en curso', pendiente: ', pendiente' } as const;
  return (
    <ol className="cb-pasos" aria-label={etiqueta && t(etiqueta)}>
      {pasos.map((p, i) => (
        <li key={i} className={`is-${p.estado}`} aria-current={p.estado === 'actual' ? 'step' : undefined}>
          <span className="cb-pasos__punto">{p.estado === 'hecho' && <Icono nombre="check" tamano={16} />}</span>
          <div>
            <p className="cb-pasos__titulo">
              {typeof p.titulo === 'string' ? t(p.titulo) : p.titulo}
              <span className="cl-oculto">{t(dicho[p.estado])}</span>
            </p>
            {p.texto && <p className="cb-pasos__texto">{typeof p.texto === 'string' ? t(p.texto) : p.texto}</p>}
            {p.extra}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Aviso de la app: ícono y texto en su franja, y lo que se puede hacer debajo. */
export function AvisoCelular({ icono, tono, titulo, children, accion }: { icono?: NombreIcono; tono?: TonoAviso; titulo?: string; children?: ReactNode; accion?: ReactNode }) {
  const { t } = useIdioma();
  return (
    <Aviso {...(tono ? { tono } : {})} {...(icono ? { icono } : {})} {...(titulo ? { titulo: t(titulo) } : {})} {...(accion ? { accion } : {})}>
      {typeof children === 'string' ? t(children) : children}
    </Aviso>
  );
}

/** Vacío o error dentro de una pantalla que ya tiene su título. */
export function EstadoCelular({ icono, titulo, texto, acciones, error }: { icono?: NombreIcono; titulo: string; texto?: string; acciones?: ReactNode; error?: boolean }) {
  const { t } = useIdioma();
  const Pieza = error ? EstadoError : EstadoVacio;
  return <Pieza {...(icono ? { icono } : {})} titulo={t(titulo)} {...(texto ? { detalle: t(texto) } : {})} accion={acciones} nivelTitulo={2} className="cb-estado" />;
}

/** Pantalla de un solo mensaje: el cuadro de 72, el título grande y los botones a todo el ancho. */
export function MensajeCelular({ icono, tono = 'verde', titulo, texto, acciones, children, nivel }: { icono: NombreIcono | ReactNode; nivel?: 1 | 2; tono?: 'verde' | 'negro' | 'ambar' | 'gris' | 'pino'; titulo: string; texto?: ReactNode; acciones?: ReactNode; children?: ReactNode }) {
  return (
    <div className="cb-mensaje">
      <span className={`cb-caja72 cb-caja72--${tono}`} aria-hidden="true">
        {typeof icono === 'string' ? <Icono nombre={icono as NombreIcono} tamano={32} /> : icono}
      </span>
      <TituloGrande detalle={texto} nivel={nivel ?? 1}>{titulo}</TituloGrande>
      {children}
      {acciones && <div className="cb-botones">{acciones}</div>}
    </div>
  );
}

/** Letra pequeña con ícono, en blanco o en Menta. */
export function NotaCelular({ icono = 'verificado', menta, children }: { icono?: NombreIcono; menta?: boolean; children: ReactNode }) {
  const { t } = useIdioma();
  return (
    <p className={unir('cb-nota', menta && 'cb-nota--menta')}>
      <Icono nombre={icono} tamano={20} />
      <span>{typeof children === 'string' ? t(children) : children}</span>
    </p>
  );
}

/** Dato y valor en una tarjeta blanca, uno por fila. */
export function ListaDatos({ filas }: { filas: readonly (readonly [string, ReactNode])[] }) {
  const { t } = useIdioma();
  return (
    <dl className="cb-lista">
      {filas.map(([rotulo, valor]) => (
        <div key={rotulo}>
          <dt>{t(rotulo)}</dt>
          <dd>{typeof valor === 'string' ? t(valor) : valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface PasoAvance {
  titulo: string;
  texto?: string | undefined;
  estado: string;
  /** El que toca va en negro, el hecho en Trébol y el que espera en gris. */
  forma: 'disponible' | 'bloqueado' | 'hecho';
  /** Se puede tocar: lleva a hacerlo. */
  destacado?: boolean;
}

/** Los pasos numerados con su barra de avance. */
export function PasosAvance({ pasos, href }: { pasos: readonly PasoAvance[]; href?: string }) {
  const { t } = useIdioma();
  const hechos = pasos.filter((p) => p.forma === 'hecho').length;
  return (
    <div className="cb-pasosavance">
      <span className="cb-progreso" role="progressbar" aria-valuemin={0} aria-valuemax={pasos.length} aria-valuenow={hechos} aria-label={t(`${hechos} de ${pasos.length} pasos`)}>
        <i style={{ width: `${(hechos / pasos.length) * 100}%` }} />
      </span>
      <ol className="ca-grupo">
        {pasos.map((p, i) => {
          const abre = p.forma === 'disponible' && p.destacado && href;
          const dentro = (
            <>
              <span className={`cb-pasosavance__n is-${p.forma}`}>{p.forma === 'hecho' ? <Icono nombre="check" tamano={20} /> : i + 1}</span>
              <span className="cb-pasosavance__texto">
                <b>{t(p.titulo)}</b>
                {p.texto && <small>{t(p.texto)}</small>}
                {p.forma === 'hecho' ? <span className="cl-oculto">{t(', hecho')}</span> : <em className={p.destacado ? 'is-fuerte' : undefined}>{t(p.estado)}</em>}
              </span>
              {abre && <Icono nombre="adelante" tamano={20} />}
            </>
          );
          return <li key={p.titulo}>{abre ? <Link href={href}>{dentro}</Link> : <div>{dentro}</div>}</li>;
        })}
      </ol>
    </div>
  );
}

/** Enlaces sueltos, uno al lado del otro. */
export function EnlacesCelular({ children }: { children: ReactNode }) {
  return <div className="cb-enlaces">{children}</div>;
}

/** Enlace subrayado de la app. */
export function EnlaceCelular({ children, href, alTocar, etiqueta }: { children: ReactNode; href?: string; alTocar?: () => void; etiqueta?: string }) {
  const { t } = useIdioma();
  const texto = typeof children === 'string' ? t(children) : children;
  return href ? (
    <Link className="ca-enlace" href={href} aria-label={etiqueta && t(etiqueta)}>
      {texto}
    </Link>
  ) : (
    <button type="button" className="ca-enlace" onClick={alTocar} aria-label={etiqueta && t(etiqueta)}>
      {texto}
    </button>
  );
}

/** La barra de abajo con los botones de la pantalla, el principal primero. La página pasa `sinPestanas` a Marco. */
export function DockCelular({ children, etiqueta = 'Acciones', nota, apilado }: { children: ReactNode; etiqueta?: string; /** Los botones no caben lado a lado. */ apilado?: boolean; /** Una línea sobre los botones. */ nota?: ReactNode }) {
  return (
    <BarraCompra etiqueta={etiqueta} className={unir('cb-dock', apilado && 'cb-dock--apilado')} {...(nota ? { encima: <p className="cb-dock__nota">{nota}</p> } : {})}>
      {children}
    </BarraCompra>
  );
}

/** Hoja que sube desde abajo, con los botones a todo el ancho y la acción principal primero. */
export function HojaCelular({ abierta, alCerrar, titulo, children, acciones, className }: { abierta: boolean; alCerrar: () => void; titulo: string; children?: ReactNode; acciones?: ReactNode; className?: string }) {
  const { t } = useIdioma();
  return (
    <HojaInferior abierta={abierta} alCerrar={alCerrar} titulo={t(titulo)} extra={<BotonIcono icono="cerrar" etiqueta={t('Cerrar')} onClick={alCerrar} />} acciones={acciones} className={unir('cl-app cb-hoja', className)}>
      {children}
    </HojaInferior>
  );
}

/** Caja centrada para confirmar algo: pregunta, explicación y los botones apilados. */
export function CajaCelular({ abierta, alCerrar, titulo, texto, children, acciones }: { abierta: boolean; alCerrar: () => void; titulo: string; texto?: string; children?: ReactNode; acciones: ReactNode }) {
  const { t } = useIdioma();
  return (
    <Dialogo abierto={abierta} alCerrar={alCerrar} titulo={t(titulo)} {...(texto ? { descripcion: t(texto) } : {})} conCerrar={false} acciones={acciones} className="cl-app cb-dialogo">
      {children}
    </Dialogo>
  );
}
