'use client';

/** Piezas propias de crear rifa y de la revisión: la vista previa del lateral, los enlaces, las notas y las filas. */
import Link from 'next/link';
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { formatearCantidad, formatearFecha, formatearPesos, textoLugar, type BorradorRifa } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { FotoPremio, Icono, SelloGarantias } from '@clover/ui-web';
import { dibujoCategoria } from '@/locales/kit';
import { MosaicoCombo } from './combo-piezas';
import { sinCortar } from './comun';
import { useAsistente } from './contexto';
import type { ArchivoLocal } from './ejemplo';
import { PortadaPremio } from '@/locales/kit/miniatura';

/** «Esta rifa no tiene todavía autorización de operador»: va en todo lo que explica el nivel Verificada. */
export const SIN_AUTORIZACION = 'Esta rifa no tiene todavía autorización de operador.';

/** El enlace subrayado de los tableros: «Cambiar», «Cómo se calcula». */
export function Enlace({ href, onClick, children, etiqueta, id }: { href?: string; onClick?: () => void; children: ReactNode; etiqueta?: string; id?: string }) {
  const comunes = { className: 'rw-c-enlace', ...(etiqueta ? { 'aria-label': etiqueta } : {}), ...(id ? { id } : {}) };
  return href ? (
    <Link href={href} {...comunes}>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} {...comunes}>
      {children}
    </button>
  );
}

/** Ícono y frase: el cupo, el cierre, las notas. */
export function Nota({ icono = 'info', children, tono = 'normal' }: { icono?: NombreIcono; children: ReactNode; tono?: 'normal' | 'gris' }) {
  return (
    <p className={`rw-c-nota${tono === 'gris' ? ' rw-c-nota--gris' : ''}`}>
      <Icono nombre={icono} tamano={20} />
      <span>{typeof children === 'string' ? sinCortar(children) : children}</span>
    </p>
  );
}

/** Error suelto, con la misma forma del de los campos. */
export function ErrorTexto({ id, children }: { id?: string; children?: string | null | undefined }) {
  if (!children) return null;
  return (
    <p className="cl-campo__error" role="alert" {...(id ? { id } : {})}>
      <Icono nombre="alerta" tamano={16} />
      <span>{sinCortar(children)}</span>
    </p>
  );
}

/** Tarjeta de una fila: caja con ícono, título, detalle y lo que va a la derecha. */
export function TarjetaFila({ icono, titulo, detalle, derecha, onClick, className, etiqueta }: { icono: NombreIcono; titulo: ReactNode; detalle?: ReactNode; derecha?: ReactNode; onClick?: () => void; className?: string; etiqueta?: string }) {
  const dentro = (
    <>
      <span className="cl-icono-caja">
        <Icono nombre={icono} />
      </span>
      <span className="rw-c-fila__texto">
        <b>{titulo}</b>
        {detalle ? <small>{detalle}</small> : null}
      </span>
      {derecha}
    </>
  );
  const clase = `rw-c-tarjeta rw-c-fila${className ? ` ${className}` : ''}`;
  return onClick ? (
    <button type="button" className={clase} onClick={onClick} {...(etiqueta ? { 'aria-label': etiqueta } : {})}>
      {dentro}
    </button>
  ) : (
    <div className={clase}>{dentro}</div>
  );
}

/** Radio de los diálogos de elegir (categoría, lotería, medio de pago). */
export interface OpcionLista {
  clave: string;
  titulo: string;
  detalle?: string | undefined;
  figura?: ReactNode;
}

export function ListaOpciones({ etiqueta, opciones, elegida, alElegir }: { etiqueta: string; opciones: readonly OpcionLista[]; elegida: string | null; alElegir: (clave: string) => void }) {
  return (
    <div className="rw-c-opciones" role="radiogroup" aria-label={etiqueta}>
      {opciones.map((o) => (
        <label key={o.clave} className="rw-c-opciones__fila">
          {o.figura}
          <span className="rw-c-fila__texto">
            <b>{o.titulo}</b>
            {o.detalle ? <small>{sinCortar(o.detalle)}</small> : null}
          </span>
          <input type="radio" className="rw-radio" name={etiqueta} checked={o.clave === elegida} onChange={() => alElegir(o.clave)} onClick={() => o.clave === elegida && alElegir(o.clave)} />
        </label>
      ))}
    </div>
  );
}

/** La foto de portada: la que se acaba de subir o, sin vista previa, el dibujo de la categoría. */
export function FotoBorrador({ foto, categoria, nombre, className, areaPatron }: { foto?: ArchivoLocal | undefined; categoria?: string | undefined; nombre?: string | undefined; className?: string; areaPatron?: { ancho: number; alto: number } }) {
  // Al volver a un borrador ya subido no hay vista previa local: se trae la guardada.
  if (!foto?.url && foto?.referencia) return <PortadaPremio premio={{ categoria, fotosRef: [foto.referencia] }} alt={nombre || 'Foto del premio'} tamanoIcono={32} {...(className ? { className } : {})} />;
  return <FotoPremio {...(foto?.url ? { imagen: foto.url, alt: nombre || 'Foto del premio' } : {})} categoria={dibujoCategoria(categoria) ?? 'premio'} tamanoIcono={32} {...(areaPatron ? { areaPatron } : {})} {...(className ? { className } : {})} />;
}

function Dato({ children }: { children: ReactNode }) {
  return children ? <span>{children}</span> : <span className="rw-c-previa__falta" aria-hidden="true" />;
}

/** «Así la verán quienes te compran»: la tarjeta de la rifa con lo que ya se escribió. Barras grises en lo que falta. */
export function VistaPrevia({ hasta, borrador }: { hasta: 'premio' | 'numeros' | 'donde' | 'sorteo'; borrador: BorradorRifa }) {
  const { locales, titular, reglas } = useAsistente();
  const b = borrador;
  const combo = b.combo?.premios.length ? b.combo.premios : null;
  const conFotos = locales.fotos.length > 0;
  const numeros = hasta !== 'premio';
  const minimo = numeros && b.precio && (b.compraMinima?.cantidad ?? 1) > 1 ? (b.compraMinima?.cantidad ?? 1) : null;
  return (
    <section className="rw-c-previa" aria-label="Así la verán quienes te compran">
      <h2>Así la verán quienes te compran</h2>
      <div className="rw-c-previa__tarjeta">
        {combo ? (
          <MosaicoCombo premios={combo} className="rw-c-previa__foto" />
        ) : conFotos ? (
          <FotoBorrador foto={locales.fotos[0]} categoria={b.premio.categoria} nombre={b.premio.nombre} className="rw-c-previa__foto" />
        ) : (
          <div className="rw-c-previa__foto rw-c-previa__foto--vacia" aria-hidden="true">
            <Icono nombre="camara" tamano={32} />
          </div>
        )}
        <div className="rw-c-previa__datos">
          <h3>{b.premio.nombre?.trim() || 'El nombre de tu premio'}</h3>
          <p>{combo && combo.length > 1 ? `${combo.length} premios para una sola persona` : titular.nombre}</p>
          <div className="rw-c-previa__pie">
            <div>
              <span className="rw-c-previa__precio">
                <Dato>{numeros && b.precio ? sinCortar(formatearPesos(b.precio)) : null}</Dato>
              </span>
              <small>por boleto</small>
              {minimo && b.precio ? <span className="rw-c-previa__desde">{sinCortar(`Desde ${minimo}: ${formatearPesos(minimo * b.precio)}`)}</span> : null}
            </div>
            <div className="rw-c-previa__lado">
              <Dato>{numeros && b.boletos ? `${formatearCantidad(b.boletos)} boletos` : null}</Dato>
              <Dato>{hasta === 'sorteo' && b.fechaSorteo ? `Sortea el ${formatearFecha(b.fechaSorteo)}` : null}</Dato>
              {numeros && b.lugar ? <span>{textoLugar(b.lugar)}</span> : null}
            </div>
          </div>
          <SelloGarantias nivel={reglas && !reglas.porcentajes.sinPagoPrevio ? 'cinco' : 'verificada'} />
        </div>
      </div>
    </section>
  );
}

/** La misma función de siempre por fuera, la última por dentro: el diálogo del kit devuelve el foco si `alCerrar` cambia. */
export function useFija<A extends unknown[], R>(fn: (...a: A) => R): (...a: A) => R {
  const ultima = useRef(fn);
  useEffect(() => {
    ultima.current = fn;
  });
  return useCallback((...a: A) => ultima.current(...a), []);
}

/** Etiqueta, control, error y ayuda. El control lleva `id`, y `aria-describedby` con `describe(id, …)`. */
export function CampoForm({ id, etiqueta, error, ayuda, children, className }: { id: string; etiqueta: string; error?: string | null | undefined; ayuda?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`cl-campo${error ? ' is-error' : ''}${className ? ` ${className}` : ''}`}>
      <label className="cl-campo__etiqueta" id={`${id}-et`} htmlFor={id}>
        {etiqueta}
      </label>
      {children}
      {error ? (
        <ErrorTexto id={`${id}-error`}>{error}</ErrorTexto>
      ) : ayuda ? (
        <p className="cl-campo__ayuda" id={`${id}-ayuda`}>
          {typeof ayuda === 'string' ? sinCortar(ayuda) : ayuda}
        </p>
      ) : null}
    </div>
  );
}

/** Los atributos de error y ayuda del control de un `CampoForm`. */
export function describe(id: string, error: string | null | undefined, conAyuda = false): { 'aria-invalid': boolean; 'aria-describedby'?: string } {
  return { 'aria-invalid': !!error, ...(error ? { 'aria-describedby': `${id}-error` } : conAyuda ? { 'aria-describedby': `${id}-ayuda` } : {}) };
}

/** Campo que se elige en un diálogo: categoría, lotería. */
export function BotonElegir({ id, valor, marcador, detalle, error, deshabilitado, alAbrir }: { id: string; valor?: string | null | undefined; marcador: string; detalle?: string | undefined; error?: string | null | undefined; deshabilitado?: boolean; alAbrir: () => void }) {
  return (
    <button type="button" id={id} className="cl-entrada rw-c-elegir" disabled={deshabilitado} aria-haspopup="dialog" aria-labelledby={`${id}-et ${id}-valor`} data-invalido={error ? '' : undefined} {...(error ? { 'aria-describedby': `${id}-error` } : {})} onClick={alAbrir}>
      <span id={`${id}-valor`} className={valor ? 'rw-c-fila__texto' : 'rw-c-elegir__marcador'}>
        {valor ? <b>{valor}</b> : marcador}
        {valor && detalle ? <small>{sinCortar(detalle)}</small> : null}
      </span>
      <Icono nombre="abajo" tamano={20} />
    </button>
  );
}
