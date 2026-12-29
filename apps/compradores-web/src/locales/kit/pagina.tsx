/**
 * Piezas de página. Todas van dentro de <Marco><Pagina>…</Pagina></Marco>.
 */
import type { ReactNode } from 'react';

const unir = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/**
 * Título de la página (el único h1), con su apoyo y las acciones a la derecha. En celular las acciones bajan.
 *
 *   <Encabezado titulo="Tus boletos" apoyo="3 activos" acciones={<Boton variante="secundario">Verificar</Boton>} />
 */
export function Encabezado({
  titulo,
  apoyo,
  acciones,
  soloEscritorio,
  className,
}: {
  titulo: ReactNode;
  apoyo?: ReactNode;
  acciones?: ReactNode;
  /** En celular el título ya va en la cabecera (`celular={{ titulo }}` de Marco): aquí se esconde y no se repite el h1. */
  soloEscritorio?: boolean;
  className?: string;
}) {
  return (
    <div className={unir('cw-encabezado', soloEscritorio && 'cw-solo-escritorio', className)}>
      <div className="cw-encabezado__texto">
        <h1>{titulo}</h1>
        {apoyo && <p>{apoyo}</p>}
      </div>
      {acciones && <div className="cw-encabezado__acciones">{acciones}</div>}
    </div>
  );
}

/**
 * Contenido y lateral que se queda fijo al bajar (desde 1024). En tableta y celular, el lateral baja al final,
 * o sube al principio con `lateralPrimero`.
 *
 *   <Columnas lateral={<TarjetaResumen />} ancho={380}>…</Columnas>
 */
export function Columnas({
  children,
  lateral,
  ancho = 380,
  lado = 'derecha',
  etiquetaLateral,
  lateralPrimero,
  className,
}: {
  children: ReactNode;
  lateral: ReactNode;
  /** 232 filtros, 320 a 424 resúmenes. */
  ancho?: 232 | 320 | 380 | 424;
  lado?: 'derecha' | 'izquierda';
  /** Nombre del lateral para lectores de pantalla: «Resumen de tu compra». */
  etiquetaLateral?: string;
  lateralPrimero?: boolean;
  className?: string;
}) {
  const aside = (
    <aside className="cw-columnas__lateral" aria-label={etiquetaLateral}>
      <div className="cw-columnas__fijo">{lateral}</div>
    </aside>
  );
  return (
    <div className={unir('cw-columnas', `cw-columnas--${ancho}`, lado === 'izquierda' && 'cw-columnas--izquierda', className)}>
      {(lado === 'izquierda' || lateralPrimero) && aside}
      <div className="cw-columnas__contenido">{children}</div>
      {lado === 'derecha' && !lateralPrimero && aside}
    </div>
  );
}

/**
 * Tarjeta blanca de esquina recta. Con varias `Seccion` adentro, una línea las separa.
 *
 *   <Tarjeta>
 *     <Seccion titulo="Datos del sorteo" accion={<a className="cl-enlace" href="…">Ver todo</a>}>…</Seccion>
 *     <Seccion titulo="Entrega">…</Seccion>
 *   </Tarjeta>
 */
export function Tarjeta({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={unir('cw-tarjeta', className)}>{children}</div>;
}

export function Seccion({ titulo, apoyo, accion, children, nivel = 2, id }: { titulo?: ReactNode; apoyo?: ReactNode; accion?: ReactNode; children?: ReactNode; nivel?: 2 | 3; id?: string }) {
  const Titulo = nivel === 2 ? 'h2' : 'h3';
  return (
    <section className="cw-seccion-t" id={id}>
      {(titulo || accion) && (
        <div className="cw-seccion-t__cabeza">
          <div>
            {titulo && <Titulo>{titulo}</Titulo>}
            {apoyo && <p>{apoyo}</p>}
          </div>
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}
